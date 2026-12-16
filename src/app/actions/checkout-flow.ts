'use server'

import { db } from '@/lib/db';
import { createOrderRecord } from '@/lib/order-create';
import { requireSession } from '@/lib/auth-guard';
import type { User } from '@/lib/types';
import { notifyChange } from '@/lib/change-notifier';
import { revalidatePath } from 'next/cache';
import bcrypt from 'bcryptjs';
import { addMonths } from 'date-fns';
import { randomInt } from 'node:crypto';
import { findCustomerByCpf } from '@/lib/customer-lookup';
import { computeCommission } from '@/lib/commission';
import { deliveryFeeCents, findDeliveryZone } from '@/lib/delivery-fee';
import { feeCentsOf, installmentsUntouched, resplitInstallments } from '@/lib/order-freight';
import { REQUEST_DECIDER_ROLES, assertCanDecideRequest, recordRequestDecision, rejectRequest } from '@/lib/request-decision';

/*
 * Entrada PÚBLICA do checkout. Tudo que vem do navegador é tratado como não confiável:
 * só os campos esperados são aceitos (antes dava para mandar blocked, rating, senha,
 * vendedor, comissão etc. direto para o cadastro).
 */
const CUSTOMER_FIELDS = ['name', 'cpf', 'phone', 'email', 'zip', 'address', 'number', 'complement', 'neighborhood', 'city', 'state'] as const;
const PAYMENT_METHODS = ['Crediário', 'Pix', 'Dinheiro', 'Cartão Crédito', 'Cartão Débito'];

function pickCustomer(raw: any) {
    const out: Record<string, string> = {};
    for (const key of CUSTOMER_FIELDS) {
        const v = raw?.[key];
        if (typeof v === 'string' && v.trim() !== '') out[key] = v.trim().slice(0, 200);
    }
    if (out.cpf) out.cpf = out.cpf.replace(/\D/g, '').slice(0, 11);
    return out;
}

const BLOCKED_MESSAGE = 'Identificamos uma pendência em seu cadastro. Entre em contato com a loja pelo WhatsApp.';

class CustomerBlockedError extends Error {
    constructor() {
        super(BLOCKED_MESSAGE);
        this.name = 'CustomerBlockedError';
    }
}

/**
 * Preço, total e parcelas do pedido online vêm do CATÁLOGO, nunca do navegador
 * (antes dava para mandar uma TV a R$ 1,00 e o valor virava o pedido real).
 * Do carrinho só se aproveitam o id do produto e a quantidade. Mesma regra do
 * checkout: preço atual do produto e, no Crediário, o menor nº máximo de
 * parcelas entre os itens, com vencimentos mensais a partir de hoje.
 */
async function priceOrderFromCatalog(rawItems: unknown, paymentMethod: string, feeCents = 0) {
    const requested = (Array.isArray(rawItems) ? rawItems : []).slice(0, 100).map((i: any) => ({
        id: String(i?.id ?? ''),
        quantity: Math.min(999, Math.max(1, Math.floor(Number(i?.quantity) || 1))),
    }));
    if (requested.length === 0) throw new Error('Carrinho vazio.');
    if (requested.some(r => !r.id || r.id.startsWith('CUSTOM-'))) throw new Error('Produto inválido no carrinho.');

    const products: any[] = await db.product.findMany({ where: { id: { in: requested.map(r => r.id) } } });
    const items = requested.map(r => {
        const p = products.find(prod => prod.id === r.id);
        // Oculto continua vendável (a página do produto abre por link direto); excluído não.
        if (!p || p.deletedAt || !(Number(p.price) > 0)) {
            throw new Error('Um produto do carrinho não está mais disponível. Remova-o e tente novamente.');
        }
        const firstImage = Array.isArray(p.imageUrls) && typeof p.imageUrls[0] === 'string' ? p.imageUrls[0] : (p.imageUrl || '');
        return {
            id: p.id as string,
            name: String(p.name || '').slice(0, 300),
            price: Number(p.price),
            quantity: r.quantity,
            imageUrl: firstImage.startsWith('data:') ? '' : firstImage,
            maxInstallments: Math.max(1, Math.floor(Number(p.maxInstallments) || 1)),
        };
    });

    const subtotalCents = items.reduce((sum, i) => sum + Math.round(i.price * 100) * i.quantity, 0);
    // Taxa de entrega somada ao TOTAL, mas fora das parcelas: é cobrada à parte e
    // controlada na tela Fretes.
    const totalCents = subtotalCents + feeCents;
    const now = new Date();

    let installments = 0;
    let installmentDetails: any[] = [];
    if (paymentMethod === 'Crediário') {
        installments = Math.min(...items.map(i => i.maxInstallments));
        const base = Math.floor(subtotalCents / installments);
        let remainder = subtotalCents % installments;
        installmentDetails = Array.from({ length: installments }, (_, idx) => {
            let cents = base;
            if (remainder > 0) { cents++; remainder--; }
            return {
                id: `inst-online-${now.getTime()}-${idx + 1}`,
                installmentNumber: idx + 1,
                amount: cents / 100,
                dueDate: addMonths(now, idx + 1).toISOString(),
                status: 'Pendente',
                paidAmount: 0,
                payments: [],
            };
        });
    }

    return {
        items: items.map(({ maxInstallments: _max, ...item }) => item),
        subtotal: subtotalCents / 100,
        deliveryFee: feeCents / 100,
        total: totalCents / 100,
        installments,
        installmentValue: installmentDetails[0]?.amount || 0,
        installmentDetails,
        firstDueDate: addMonths(now, 1).toISOString(),
    };
}

function newOnlineOrderId() {
    // Mesmo formato que o checkout usava (PED- + 9 dígitos), com mais aleatoriedade.
    return `PED-${Date.now().toString().slice(-6)}${randomInt(100, 1000)}`;
}

async function sanitizePublicOrder(payload: { orderData: any; customerData: any }) {
    const customer = pickCustomer(payload?.customerData);
    if (!customer.cpf || customer.cpf.length !== 11) throw new Error('CPF inválido.');
    if (!customer.name || !customer.phone) throw new Error('Nome e telefone são obrigatórios.');

    const lookup = await findCustomerByCpf(customer.cpf);
    const existing: any = lookup.success && lookup.source === 'active' ? lookup.data : null;

    // Cliente bloqueado não envia pedido. A mensagem é genérica (não diz o motivo
    // nem expõe dados do cadastro); o cliente é orientado a falar com a loja.
    if (existing?.blocked) throw new CustomerBlockedError();

    // Cliente novo: senha inicial = 6 primeiros dígitos do CPF (é o que o checkout informa ao cliente),
    // agora gravada com hash. Antes ia em texto puro e era "078.82" (com ponto), diferente do aviso.
    // Cliente existente: a senha dele não é tocada.
    const customerData: any = { ...customer, id: existing?.id || `CUST-${Date.now()}-${Math.floor(Math.random() * 100000)}` };
    if (!existing) {
        customerData.password = await bcrypt.hash(customer.cpf.substring(0, 6), 10);
    }
    // Vendedor responsável vem do cadastro (servidor), não do navegador.
    const sellerId = (existing as any)?.sellerId || '';
    const sellerName = (existing as any)?.sellerName || 'Não atribuído';
    if (existing) {
        customerData.code = (existing as any).code || undefined;
        customerData.sellerId = sellerId || undefined;
        customerData.sellerName = (existing as any)?.sellerName || undefined;
    }

    const raw = payload?.orderData || {};
    const paymentMethod = PAYMENT_METHODS.includes(raw.paymentMethod) ? raw.paymentMethod : 'Crediário';
    // Taxa de entrega pelo bairro do cliente e pelas taxas cadastradas na loja
    // (nunca pelo valor que o navegador mandar).
    const settingsRow = await db.config.findUnique({ where: { key: 'storeSettings' } });
    const zones = (settingsRow?.value as any)?.deliveryZones;
    const zone = findDeliveryZone(Array.isArray(zones) ? zones : [], customer.neighborhood || '');
    const priced = await priceOrderFromCatalog(raw.items, paymentMethod, deliveryFeeCents(zone));
    const { items } = priced;
    const { password: _pw, ...snapshot } = customerData;

    const orderData = {
        // Código gerado aqui: vindo do navegador podia chegar vazio ou repetido,
        // e a confirmação falhava sempre (a solicitação ficava presa na fila).
        id: newOnlineOrderId(),
        date: new Date().toISOString(),
        customer: snapshot,
        items,
        total: priced.total,
        subtotal: priced.subtotal,
        deliveryFee: priced.deliveryFee,
        deliveryFeePaid: false,
        discount: 0,
        downPayment: 0,
        paymentMethod,
        installments: priced.installments,
        installmentValue: priced.installmentValue,
        installmentDetails: priced.installmentDetails,
        firstDueDate: priced.firstDueDate,
        status: 'Processando',
        observations: typeof raw.observations === 'string' ? raw.observations.slice(0, 1000) : '',
        sellerId,
        sellerName,
        commission: await computeCommission(items, sellerId),
        commissionPaid: false,
        createdByName: customer.name,
        createdByRole: 'cliente',
        source: 'Online',
    };

    return { orderData, customerData };
}

export async function createTemporaryOrderAction(payload: { orderData: any; customerData: any }) {
    try {
        // Clean up expired non-trashed orders after 7 days
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        await db.temporaryOrder.deleteMany({
            where: {
                createdAt: { lt: sevenDaysAgo },
                deletedAt: null
            }
        });

        const clean = await sanitizePublicOrder(payload);

        const tempOrder = await db.temporaryOrder.create({
            data: {
                data: clean as any
            }
        });

        revalidatePath('/admin/pedidos/pendentes');
        notifyChange('pendingOrders');

        // Valores calculados no servidor: a tela de sucesso, o Pix e o WhatsApp usam estes.
        const o = clean.orderData;
        return {
            success: true,
            id: tempOrder.id,
            order: {
                id: o.id,
                items: o.items,
                total: o.total,
                subtotal: o.subtotal,
                deliveryFee: o.deliveryFee,
                installments: o.installments,
                installmentValue: o.installmentValue,
                installmentDetails: o.installmentDetails,
            },
        };
    } catch (error: any) {
        if (error instanceof CustomerBlockedError) {
            return { success: false, blocked: true, error: error.message };
        }
        console.error('Error creating temporary order:', error);
        return { success: false, error: error.message };
    }
}

export async function confirmTemporaryOrderAction(tempId: string) {
    try {
        // Inclui o vendedor de cobrança (só para clientes da carteira dele).
        const staff = await requireSession(REQUEST_DECIDER_ROLES);

        const found = await db.temporaryOrder.findUnique({ where: { id: tempId } });
        if (!found) throw new Error('Pedido expirado ou não encontrado.');
        if ((found as any).deletedAt) throw new Error('Esta solicitação foi rejeitada e está na lixeira.');
        const tempData: any = (found as any).data;
        if (!tempData?.orderData) return { success: false, error: 'Erro interno de processamento.' };

        const { orderData, customerData } = tempData;
        await assertCanDecideRequest(staff, customerData);

        if (customerData?.cpf) {
            const current = await findCustomerByCpf(String(customerData.cpf));
            const c: any = current.success && current.source === 'active' ? current.data : null;
            // Solicitação enviada antes do bloqueio: não vira pedido real e continua
            // na fila (o vendedor pode rejeitar).
            if (c?.blocked) {
                return {
                    success: false,
                    error: `Cliente bloqueado${c.blockedReason ? ` (motivo: ${c.blockedReason})` : ''}. Desbloqueie o cadastro antes de confirmar ou rejeite a solicitação.`,
                };
            }
            // Se o CPF foi cadastrado entre o pedido e a confirmação, não sobrescreve a senha existente.
            if (c && customerData.password) delete customerData.password;
        }

        // Solicitações feitas quando a taxa entrava nas parcelas: tira a taxa das
        // parcelas (ela é cobrada à parte, em Fretes). Só se nenhuma parcela foi paga.
        const feeCents = feeCentsOf(orderData);
        const insts = Array.isArray(orderData?.installmentDetails) ? orderData.installmentDetails : [];
        if (feeCents > 0 && insts.length > 0 && installmentsUntouched(insts)) {
            const sumCents = insts.reduce((s: number, i: any) => s + Math.round(Number(i?.amount || 0) * 100), 0);
            const financedCents = Math.round((Number(orderData.total || 0) - Number(orderData.downPayment || 0)) * 100);
            if (Math.abs(sumCents - financedCents) <= 1) {
                orderData.installmentDetails = resplitInstallments(insts, financedCents - feeCents);
                orderData.installmentValue = orderData.installmentDetails[0]?.amount || 0;
            }
        }

        // A solicitação só é apagada junto com a criação do pedido, na mesma transação:
        // se der erro (ex.: estoque insuficiente) ela continua na fila, e dois cliques
        // simultâneos em "Confirmar" não geram pedido duplicado.
        const result = await createOrderRecord(orderData, customerData, {
            claimTemporaryOrderId: tempId,
            actor: { id: staff.userId, name: staff.name },
        });

        if (result.success) {
            revalidatePath('/admin/pedidos');
            revalidatePath('/admin/solicitacoes');
            revalidatePath('/admin/pedidos/pendentes');
            notifyChange('pendingOrders');
            await recordRequestDecision(staff, 'accepted', {
                tempId,
                customerName: customerData?.name,
                total: orderData?.total,
                orderId: (result as any).orderId ?? orderData?.id,
            });
        }

        return result;

    } catch (error: any) {
        console.error('Error confirming temporary order:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Quem rejeita vem da sessão (cookie assinado). Antes valia o `user` enviado pelo
 * navegador, e esta ação é importada no checkout público: bastava mandar
 * { role: 'admin' } para rejeitar e assinar com qualquer nome.
 * `_user` fica só por compatibilidade com quem já chama assim.
 */
export async function cancelTemporaryOrderAction(tempId: string, reason: string, _user?: User | null) {
    try {
        // Inclui o vendedor de cobrança (só para clientes da carteira dele).
        const session = await requireSession(REQUEST_DECIDER_ROLES);
        await rejectRequest(session, tempId, reason);
        revalidatePath('/admin/pedidos');

        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
