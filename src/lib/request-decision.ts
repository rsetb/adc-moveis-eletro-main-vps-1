import { db } from '@/lib/db';
import { findCustomerByCpf } from '@/lib/customer-lookup';
import { notifyChange } from '@/lib/change-notifier';
import type { UserRole } from '@/lib/types';

/*
 * Aceitar / recusar solicitações do site — USO EXCLUSIVO NO SERVIDOR.
 * Cada decisão vira um registro na auditoria e um aviso na tela do admin e do
 * gerente (ver RequestDecisionAlerts + getRecentRequestDecisionsAction).
 */

export const REQUEST_ACCEPTED = 'Solicitação Aceita';
export const REQUEST_REJECTED = 'Solicitação Rejeitada';

/** Quem pode aceitar ou recusar uma solicitação do site. */
export const REQUEST_DECIDER_ROLES: UserRole[] = ['admin', 'gerente', 'vendedor', 'vendedor_externo', 'vendedor_cobranca'];

/** Quem recebe o aviso das decisões. */
export const REQUEST_WATCHER_ROLES: UserRole[] = ['admin', 'gerente'];

type Actor = { userId: string; name: string; role: string };

/**
 * O vendedor de cobrança só enxerga as solicitações de clientes da carteira dele
 * (getPendingOrdersAction); a mesma regra vale para aceitar e recusar.
 */
export async function assertCanDecideRequest(actor: Actor, customerData: any) {
    if (actor.role !== 'vendedor_cobranca') return;
    let sellerId: string | null = null;
    if (customerData?.cpf) {
        const found = await findCustomerByCpf(String(customerData.cpf));
        if (found.success && found.data) sellerId = (found.data as any).sellerId ?? null;
    }
    if (!sellerId || sellerId !== actor.userId) {
        throw new Error('Permissão negada: esta solicitação não é de um cliente da sua carteira.');
    }
}

const brl = (v: unknown) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v) || 0);

export async function recordRequestDecision(
    actor: Actor,
    kind: 'accepted' | 'rejected',
    info: { tempId: string; customerName?: string; total?: unknown; orderId?: string; reason?: string },
) {
    const who = String(info.customerName || 'cliente sem nome').slice(0, 120);
    const details = kind === 'accepted'
        ? `Solicitação ${info.tempId} de ${who} (${brl(info.total)}) aceita. Pedido gerado: ${info.orderId ?? '-'}.`
        : `Solicitação ${info.tempId} de ${who} (${brl(info.total)}) recusada e enviada para a lixeira. Motivo: ${info.reason ?? '-'}`;

    try {
        await db.auditLog.create({
            data: {
                timestamp: new Date().toISOString(),
                userId: actor.userId,
                userName: actor.name,
                userRole: actor.role,
                action: kind === 'accepted' ? REQUEST_ACCEPTED : REQUEST_REJECTED,
                details: details.slice(0, 2000),
            },
        });
    } catch (error) {
        // A decisão já foi gravada; o aviso não pode desfazê-la.
        console.error('[recordRequestDecision] Falha ao registrar a decisão:', error);
    }
    notifyChange('requestDecisions');
}

/** Recusa: vai para a lixeira com motivo e autor, e avisa admin/gerente. */
export async function rejectRequest(actor: Actor, tempId: string, reason: string) {
    const cleanedReason = String(reason || '').trim().slice(0, 500);
    if (cleanedReason.length < 3) throw new Error('Informe um motivo (mínimo 3 caracteres).');

    const existing = await db.temporaryOrder.findUnique({ where: { id: tempId } });
    if (!existing) throw new Error('Solicitação não encontrada ou expirada.');
    if ((existing as any).deletedAt) throw new Error('Solicitação já está na lixeira.');

    const data: any = (existing as any).data || {};
    await assertCanDecideRequest(actor, data.customerData);

    // Condicional: se outra pessoa aceitou ou recusou no mesmo instante, não há duas decisões.
    const res = await db.temporaryOrder.updateMany({
        where: { id: tempId, deletedAt: null },
        data: {
            deletedAt: new Date(),
            rejectedAt: new Date(),
            rejectedById: actor.userId,
            rejectedByName: actor.name,
            rejectedByRole: actor.role,
            rejectReason: cleanedReason,
        } as any,
    });
    if (res.count !== 1) throw new Error('Esta solicitação já foi aceita ou recusada por outra pessoa.');

    await recordRequestDecision(actor, 'rejected', {
        tempId,
        customerName: data.customerData?.name,
        total: data.orderData?.total,
        reason: cleanedReason,
    });
    notifyChange('pendingOrders');
}
