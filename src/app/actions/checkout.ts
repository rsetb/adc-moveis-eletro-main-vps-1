'use server';

import { db } from '@/lib/db';
import type { CustomerInfo } from '@/lib/types';
import { findCustomerByCpf } from '@/lib/customer-lookup';
import { getCustomerSession } from '@/lib/customer-session';
import { requireStaff } from '@/lib/auth-guard';
import { allocateNextCustomerCode } from '@/lib/customer-code';
import { createOrderRecord } from '@/lib/order-create';
import { computeCommission } from '@/lib/commission';

/**
 * Consulta usada pelo checkout PÚBLICO.
 * - Visitante sem login: só sabe se o CPF já tem cadastro (nenhum dado pessoal volta).
 * - Cliente logado na Área do Cliente com o MESMO CPF: recebe os próprios dados para preencher o formulário.
 */
export async function lookupCheckoutCustomerAction(cpf: string): Promise<
    | { success: true; status: 'new' | 'exists' }
    | { success: true; status: 'self'; blocked: boolean; data: Partial<CustomerInfo> }
    | { success: false; error: string }
> {
    try {
        const digits = String(cpf || '').replace(/\D/g, '');
        if (digits.length !== 11) return { success: true, status: 'new' };

        const result = await findCustomerByCpf(digits);
        if (!result.success) return { success: false, error: 'Não foi possível consultar o CPF agora.' };
        if (!result.data || result.source !== 'active') return { success: true, status: 'new' };

        const session = await getCustomerSession();
        if (session && session.cpf === digits) {
            const c: any = result.data;
            return {
                success: true,
                status: 'self',
                blocked: !!c.blocked,
                data: {
                    name: c.name || '', cpf: c.cpf || digits, phone: c.phone || '', email: c.email || '',
                    zip: c.zip || '', address: c.address || '', number: c.number || '', complement: c.complement || '',
                    neighborhood: c.neighborhood || '', city: c.city || '', state: c.state || '',
                },
            };
        }
        return { success: true, status: 'exists' };
    } catch {
        return { success: false, error: 'Não foi possível consultar o CPF agora.' };
    }
}

export async function allocateNextCustomerCodeAction(): Promise<{ success: true; code: string }> {
    // Só a equipe aloca código manualmente; no checkout o servidor aloca ao confirmar o pedido.
    await requireStaff();
    const code = await allocateNextCustomerCode();
    return { success: true, code };
}

async function findBlockedCustomer(customerData: any) {
    const id = String(customerData?.id || '').trim();
    const byId: any = id ? await db.customer.findUnique({ where: { id } }) : null;
    if (byId) return byId.blocked ? byId : null;
    const cpf = String(customerData?.cpf || '').replace(/\D/g, '');
    if (cpf.length !== 11) return null;
    const byCpf = await findCustomerByCpf(cpf);
    const c: any = byCpf.success && byCpf.source === 'active' ? byCpf.data : null;
    return c?.blocked ? c : null;
}

export async function createOrderAction(orderData: any, customerData: any) {
    try {
        // Pedido definitivo só pela equipe (o cliente cria pedido TEMPORÁRIO, revisado pela loja).
        // Antes esta ação era importada no checkout público e podia ser chamada direto,
        // com preços e cliente escolhidos pelo navegador.
        const session = await requireStaff();

        // Cliente bloqueado não recebe pedido novo. A tela de Criar Pedido já
        // avisava, mas a regra só valia no navegador.
        const blocked = await findBlockedCustomer(customerData);
        if (blocked) {
            return {
                success: false,
                error: `Cliente bloqueado${blocked.blockedReason ? ` (motivo: ${blocked.blockedReason})` : ''}. Desbloqueie o cadastro antes de criar o pedido.`,
            };
        }

        // Comissão, "comissão paga" e autoria vêm do servidor, não do navegador; o campo
        // histórico `asaas` (integração removida) nunca é gravado a partir do
        // navegador: antes um vendedor podia criar o pedido já com a comissão que quisesse.
        const {
            commission: _c, commissionPaid: _cp, commissionDate: _cd, isCommissionManual: _cm,
            asaas: _a, createdById: _cbi, createdByName: _cbn, createdByRole: _cbr,
            ...rest
        } = orderData || {};
        const safeOrder = {
            ...rest,
            commission: await computeCommission(rest.items, rest.sellerId),
            commissionPaid: false,
            isCommissionManual: false,
            createdById: session.userId,
            createdByName: session.name,
            createdByRole: session.role,
        };
        return createOrderRecord(safeOrder, customerData, { actor: { id: session.userId, name: session.name } });
    } catch (error: any) {
        return { success: false, error: error?.message || 'Permissão negada.' };
    }
}
