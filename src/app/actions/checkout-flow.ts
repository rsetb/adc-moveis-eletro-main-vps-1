'use server'

import { db } from '@/lib/db';
import { createOrderAction } from './checkout';
import type { User } from '@/lib/types';
import { logActionAction } from '@/app/actions/audit';
import { notifyChange } from '@/lib/change-notifier';
import { revalidatePath } from 'next/cache';
import bcrypt from 'bcryptjs';
import { findCustomerByCpf } from '@/lib/customer-lookup';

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

async function computeCommission(items: any[], sellerId?: string) {
    if (!sellerId) return 0;
    const ids = items.map(i => String(i.id)).filter(id => !id.startsWith('CUSTOM-'));
    const products = await db.product.findMany({ where: { id: { in: ids } } });
    return items.reduce((sum, item) => {
        const product: any = products.find((p: any) => p.id === item.id);
        const hasValue = product && typeof product.commissionValue === 'number' && !Number.isNaN(product.commissionValue);
        const type = hasValue ? (product.commissionType || 'percentage') : 'percentage';
        const value = hasValue ? product.commissionValue : 5;
        const qty = Number(item.quantity) || 0;
        if (type === 'fixed') return sum + value * qty;
        return sum + (Number(item.price) || 0) * qty * (value / 100);
    }, 0);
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
    const items = (Array.isArray(raw.items) ? raw.items : []).slice(0, 100).map((i: any) => ({
        id: String(i?.id ?? ''),
        name: String(i?.name ?? '').slice(0, 300),
        price: Number(i?.price) || 0,
        quantity: Math.max(1, Math.floor(Number(i?.quantity) || 1)),
        imageUrl: typeof i?.imageUrl === 'string' && !i.imageUrl.startsWith('data:') ? i.imageUrl : '',
    }));
    if (items.length === 0) throw new Error('Carrinho vazio.');

    const paymentMethod = PAYMENT_METHODS.includes(raw.paymentMethod) ? raw.paymentMethod : 'Crediário';
    const { password: _pw, ...snapshot } = customerData;

    const orderData = {
        id: String(raw.id || '').slice(0, 40),
        date: new Date().toISOString(),
        customer: snapshot,
        items,
        total: Number(raw.total) || 0,
        subtotal: Number(raw.subtotal ?? raw.total) || 0,
        discount: 0,
        downPayment: 0,
        paymentMethod,
        installments: Number(raw.installments) || 0,
        installmentValue: Number(raw.installmentValue) || 0,
        installmentDetails: Array.isArray(raw.installmentDetails) ? raw.installmentDetails.slice(0, 60) : [],
        firstDueDate: raw.firstDueDate || null,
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

function assertRejectPermission(user: User | null) {
    if (!user) throw new Error('Permissão negada: usuário não autenticado.');
    const allowed = ['admin', 'gerente', 'vendedor', 'vendedor_externo'];
    if (!allowed.includes(user.role)) {
        throw new Error('Permissão negada.');
    }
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

        return { success: true, id: tempOrder.id };
    } catch (error: any) {
        if (error instanceof CustomerBlockedError) {
            return { success: false, blocked: true, error: error.message };
        }
        console.error('Error creating temporary order:', error);
        return { success: false, error: error.message };
    }
}

export async function confirmTemporaryOrderAction(tempId: string) {
    const session = await import('@/lib/session').then(m => m.getSession());
    if (!session) return { success: false, error: 'Permissão negada.' };
    const canConfirm = ['admin', 'gerente', 'vendedor', 'vendedor_externo'].includes(session.role);
    if (!canConfirm) return { success: false, error: 'Permissão negada.' };
    try {
        // Solicitação enviada antes do bloqueio: não vira pedido real. Checado antes
        // de apagar, para a solicitação continuar na fila (o vendedor pode rejeitar).
        const pending = await db.temporaryOrder.findUnique({ where: { id: tempId } });
        const pendingCpf = String((pending as any)?.data?.customerData?.cpf || '');
        if (pendingCpf) {
            const current = await findCustomerByCpf(pendingCpf);
            const c: any = current.success && current.source === 'active' ? current.data : null;
            if (c?.blocked) {
                return {
                    success: false,
                    error: `Cliente bloqueado${c.blockedReason ? ` (motivo: ${c.blockedReason})` : ''}. Desbloqueie o cadastro antes de confirmar ou rejeite a solicitação.`,
                };
            }
        }

        // Atomically read + delete the temp order in a single transaction to prevent
        // race condition where two concurrent "Confirmar" clicks create duplicate real orders.
        let tempData: any = null;
        await db.$transaction(async (tx) => {
            const found = await tx.temporaryOrder.findUnique({ where: { id: tempId } });
            if (!found) throw new Error('Pedido expirado ou não encontrado.');
            if ((found as any).deletedAt) throw new Error('Esta solicitação foi rejeitada e está na lixeira.');
            tempData = (found as any).data;
            await tx.temporaryOrder.delete({ where: { id: tempId } });
        });

        if (!tempData) return { success: false, error: 'Erro interno de processamento.' };

        const { orderData, customerData } = tempData;
        // Se o CPF foi cadastrado entre o pedido e a confirmação, não sobrescreve a senha existente.
        if (customerData?.password && customerData?.cpf) {
            const already = await findCustomerByCpf(String(customerData.cpf));
            if (already.success && already.source === 'active' && already.data) delete customerData.password;
        }
        const result = await createOrderAction(orderData, customerData);

        if (result.success) {
            revalidatePath('/admin/pedidos');
            revalidatePath('/admin/solicitacoes');
            revalidatePath('/admin/pedidos/pendentes');
            notifyChange('pendingOrders');
        }

        return result;

    } catch (error: any) {
        console.error('Error confirming temporary order:', error);
        return { success: false, error: error.message };
    }
}

export async function cancelTemporaryOrderAction(tempId: string, reason: string, user: User | null) {
    try {
        assertRejectPermission(user);
        const cleanedReason = String(reason || '').trim();
        if (cleanedReason.length < 3) throw new Error('Informe um motivo (mínimo 3 caracteres).');

        const existing = await db.temporaryOrder.findUnique({ where: { id: tempId } });
        if (!existing) throw new Error('Solicitação não encontrada ou expirada.');
        if ((existing as any).deletedAt) throw new Error('Solicitação já está na lixeira.');

        await db.temporaryOrder.update({
            where: { id: tempId },
            data: {
                deletedAt: new Date(),
                rejectedAt: new Date(),
                rejectedById: user!.id,
                rejectedByName: user!.name,
                rejectedByRole: user!.role,
                rejectReason: cleanedReason,
            }
        });

        await logActionAction(
            'Solicitação Rejeitada',
            `Solicitação ${tempId} enviada para a lixeira. Motivo: ${cleanedReason}`,
            user
        );

        notifyChange('pendingOrders');
        revalidatePath('/admin/pedidos');

        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
