
'use server';

import { db } from '@/lib/db';
import { findCustomerByCpf } from '@/lib/customer-lookup';
import type { User } from '@/lib/types';
import { logActionAction } from '@/app/actions/audit';
import { requireSession, requireStaff } from '@/lib/auth-guard';
import {
    REQUEST_ACCEPTED,
    REQUEST_DECIDER_ROLES,
    REQUEST_REJECTED,
    REQUEST_WATCHER_ROLES,
    rejectRequest,
} from '@/lib/request-decision';

export type RequestDecision = {
    id: string;
    timestamp: string;
    kind: 'accepted' | 'rejected';
    userId: string | null;
    userName: string | null;
    userRole: string | null;
    details: string;
};

/**
 * Aceites e recusas de solicitações do site nas últimas 24 horas, para o aviso
 * na tela do admin e do gerente. Só admin e gerente recebem.
 */
export async function getRecentRequestDecisionsAction(): Promise<{ success: boolean; data?: RequestDecision[]; error?: string }> {
    try {
        await requireSession(REQUEST_WATCHER_ROLES);
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const rows = await db.auditLog.findMany({
            where: { action: { in: [REQUEST_ACCEPTED, REQUEST_REJECTED] }, timestamp: { gte: since } },
            orderBy: { timestamp: 'desc' },
            take: 30,
        });
        return {
            success: true,
            data: rows.map((r) => ({
                id: r.id,
                timestamp: r.timestamp,
                kind: r.action === REQUEST_ACCEPTED ? 'accepted' : 'rejected',
                userId: r.userId,
                userName: r.userName,
                userRole: r.userRole,
                details: r.details ?? '',
            })),
        };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

async function getTrashRetentionDays(): Promise<number> {
    const result = await db.config.findUnique({ where: { key: 'storeSettings' } });
    const raw = (result?.value as any)?.solicitationsTrashRetentionDays;
    const parsed = typeof raw === 'number' ? raw : Number(raw);
    const safe = Number.isFinite(parsed) ? parsed : 30;
    return Math.min(Math.max(Math.trunc(safe), 1), 365);
}

async function assertTrashPermission(_user?: User | null) {
    return await requireStaff();
}

export async function getPendingOrdersCountAction(): Promise<number> {
    try {
        await requireSession(['admin', 'gerente', 'vendedor_cobranca', 'vendedor']);
        return await db.temporaryOrder.count({ where: { deletedAt: null } });
    } catch {
        return 0;
    }
}

export async function getPendingOrdersAction() {
    try {
        const session = await requireSession(['admin', 'gerente', 'vendedor_cobranca', 'vendedor']);

        // Clean up expired non-trashed orders after 7 days
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        await db.temporaryOrder.deleteMany({
            where: {
                createdAt: { lt: sevenDaysAgo },
                deletedAt: null
            }
        });

        // Recusadas: apagadas depois do prazo da lixeira (é o que diz a Política de
        // Privacidade). Antes só eram apagadas quando alguém abria a lixeira.
        const retentionDays = await getTrashRetentionDays();
        await db.temporaryOrder.deleteMany({
            where: { deletedAt: { lt: new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000) } }
        });

        const orders = await db.temporaryOrder.findMany({
            where: { deletedAt: null },
            orderBy: { createdAt: 'desc' }
        });

        // Enrich orders with customer rating if available
        const enrichedOrders = await Promise.all(orders.map(async (order: any) => {
            const customerData = order.data?.customerData;
            let enrichedCustomerData = { ...customerData };
            if (customerData?.cpf) {
                try {
                    const customerResult = await findCustomerByCpf(customerData.cpf);
                    if (customerResult.success && customerResult.data) {
                        if (customerResult.data.rating) enrichedCustomerData.rating = customerResult.data.rating;
                        if (customerResult.data.sellerId) enrichedCustomerData.sellerId = customerResult.data.sellerId;
                    }
                } catch (err) {
                    console.error(`Error fetching customer for pending order ${order.id}:`, err);
                }
            }
            const enrichedData = { ...order.data, customerData: enrichedCustomerData };

            return {
                id: order.id,
                createdAt: order.createdAt,
                customerName: enrichedData.customerData?.name || 'Cliente Desconhecido',
                total: enrichedData.orderData?.total || 0,
                itemsCount: enrichedData.orderData?.items?.length || 0,
                details: enrichedData,
                sellerId: enrichedData.customerData?.sellerId
            };
        }));

        // Vendedor Cobrança só vê solicitações de clientes atribuídos a ele.
        const visibleOrders = session.role === 'vendedor_cobranca'
            ? enrichedOrders.filter(o => o.sellerId === session.userId)
            : enrichedOrders;

        return {
            success: true,
            data: visibleOrders
        };
    } catch (error: any) {
        console.error('Error fetching pending orders:', error);
        return { success: false, error: error.message };
    }
}

export async function getTrashedPendingOrdersAction(_user?: User | null) {
    try {
        await assertTrashPermission(_user);

        const retentionDays = await getTrashRetentionDays();
        const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
        await db.temporaryOrder.deleteMany({
            where: {
                deletedAt: { lt: cutoff }
            }
        });

        const orders = await db.temporaryOrder.findMany({
            where: { deletedAt: { not: null } },
            orderBy: [{ deletedAt: 'desc' }, { createdAt: 'desc' }],
        });

        const enriched = await Promise.all(orders.map(async (order: any) => {
            const customerData = order.data?.customerData;
            if (customerData?.cpf) {
                try {
                    const customerResult = await findCustomerByCpf(customerData.cpf);
                    if (customerResult.success && customerResult.data) {
                        if (customerResult.data.rating) {
                            order.data.customerData.rating = customerResult.data.rating;
                        }
                        if (customerResult.data.sellerId) {
                            order.data.customerData.sellerId = customerResult.data.sellerId;
                        }
                    }
                } catch (err) {
                    console.error(`Error fetching customer for trashed pending order ${order.id}:`, err);
                }
            }

            return {
                id: order.id,
                createdAt: order.createdAt,
                deletedAt: order.deletedAt,
                rejectedAt: order.rejectedAt,
                rejectedById: order.rejectedById,
                rejectedByName: order.rejectedByName,
                rejectedByRole: order.rejectedByRole,
                rejectReason: order.rejectReason,
                customerName: order.data?.customerData?.name || 'Cliente Desconhecido',
                total: order.data?.orderData?.total || 0,
                itemsCount: order.data?.orderData?.items?.length || 0,
                details: order.data,
                sellerId: order.data?.customerData?.sellerId
            };
        }));

        return { success: true, data: enriched };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function rejectTemporaryOrderToTrashAction(tempId: string, reason: string, _user?: User | null) {
    try {
        const session = await requireSession(REQUEST_DECIDER_ROLES);
        // Mesma regra da outra tela de recusa (checkout-flow): lixeira, auditoria e aviso.
        await rejectRequest(session, tempId, reason);
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function restoreTemporaryOrderFromTrashAction(tempId: string, _user?: User | null) {
    try {
        const session = await assertTrashPermission(_user);

        const retentionDays = await getTrashRetentionDays();
        const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

        const existing = await db.temporaryOrder.findUnique({ where: { id: tempId } });
        if (!existing) throw new Error('Solicitação não encontrada.');
        const deletedAt = (existing as any).deletedAt as Date | null;
        if (!deletedAt) throw new Error('Solicitação não está na lixeira.');
        if (deletedAt < cutoff) throw new Error('Prazo para restauração expirou.');

        await db.temporaryOrder.update({
            where: { id: tempId },
            data: {
                deletedAt: null,
                rejectedAt: null,
                rejectedById: null,
                rejectedByName: null,
                rejectedByRole: null,
                rejectReason: null,
            }
        });

        await logActionAction(
            'Solicitação Restaurada',
            `Solicitação ${tempId} restaurada da lixeira.`,
            { id: session.userId, username: session.username, name: session.name, role: session.role }
        );

        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function permanentlyDeleteTemporaryOrderFromTrashAction(tempId: string, _user?: User | null) {
    try {
        const session = await assertTrashPermission(_user);

        const existing = await db.temporaryOrder.findUnique({ where: { id: tempId } });
        if (!existing) throw new Error('Solicitação não encontrada.');
        const deletedAt = (existing as any).deletedAt as Date | null;
        if (!deletedAt) throw new Error('A solicitação precisa estar na lixeira para ser excluída permanentemente.');

        await db.temporaryOrder.delete({ where: { id: tempId } });

        await logActionAction(
            'Solicitação Excluída Permanentemente',
            `Solicitação ${tempId} removida permanentemente do sistema.`,
            { id: session.userId, username: session.username, name: session.name, role: session.role }
        );

        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
