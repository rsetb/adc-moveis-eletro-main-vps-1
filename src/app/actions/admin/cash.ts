'use server';

import { db } from '@/lib/db';
import type { User, CashRegister, CashMovementType, CashPaymentMethod } from '@/lib/types';
import { revalidatePath } from 'next/cache';
import { requireSection, requireStaff } from '@/lib/auth-guard';

export async function getActiveCashRegisterAction(): Promise<{ success: boolean; data?: CashRegister | null; error?: string }> {
    try {
        await requireStaff();
        const register = await db.cashRegister.findFirst({
            where: { status: 'ABERTO' },
            orderBy: { openedAt: 'desc' },
            include: { movements: { orderBy: { createdAt: 'asc' } } },
        });
        return { success: true, data: register ? (register as unknown as CashRegister) : null };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function getCashRegisterHistoryAction(limit = 30): Promise<{ success: boolean; data?: CashRegister[]; error?: string }> {
    try {
        await requireStaff();
        const registers = await (db.cashRegister as any).findMany({
            orderBy: { openedAt: 'desc' },
            take: Math.min(Math.max(Math.trunc(Number(limit) || 30), 1), 200),
            include: { movements: { orderBy: { createdAt: 'asc' } } },
        });
        return { success: true, data: registers as unknown as CashRegister[] };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/*
 * Abrir, fechar e lançar sangria/suprimento: só quem tem acesso à tela Caixa
 * (Configurações → Permissões). Antes qualquer pessoa da equipe podia, e os
 * valores não eram conferidos (aceitava negativo ou texto).
 */

const MAX_AMOUNT = 10_000_000;
const MANUAL_MOVEMENT_TYPES: CashMovementType[] = ['SANGRIA', 'SUPRIMENTO'];
const PAYMENT_METHODS: CashPaymentMethod[] = ['DINHEIRO', 'PIX', 'CARTAO', 'BOLETO', 'OUTRO'];

function money(value: unknown, { allowZero }: { allowZero: boolean }): number {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0) || n > MAX_AMOUNT) {
        throw new Error('Valor inválido.');
    }
    return Math.round(n * 100) / 100;
}

const isWriteConflict = (error: any) =>
    error?.code === 'P2034' || /could not serialize|deadlock|write conflict/i.test(String(error?.message || ''));

export async function openCashRegisterAction(
    openingAmount: number,
    _user?: User,
): Promise<{ success: boolean; data?: CashRegister; error?: string }> {
    try {
        const session = await requireSection('caixa');
        const amount = money(openingAmount, { allowZero: true });

        // Conferência e criação na mesma transação serializável: dois cliques ou
        // duas pessoas ao mesmo tempo não abrem mais dois caixas.
        const register = await db.$transaction(async (tx: any) => {
            const existing = await tx.cashRegister.findFirst({ where: { status: 'ABERTO' } });
            if (existing) throw new Error('Já existe um caixa aberto.');

            const cr = await tx.cashRegister.create({
                data: {
                    openedById: session.userId,
                    openedByName: session.name,
                    openingAmount: amount,
                    status: 'ABERTO',
                },
            });
            await tx.cashMovement.create({
                data: {
                    cashRegisterId: cr.id,
                    type: 'ABERTURA',
                    paymentMethod: 'DINHEIRO',
                    amount,
                    reason: 'Abertura de caixa',
                    createdById: session.userId,
                    createdByName: session.name,
                },
            });
            return cr;
        }, { isolationLevel: 'Serializable' });

        revalidatePath('/admin/caixa');
        return { success: true, data: register as unknown as CashRegister };
    } catch (error: any) {
        if (isWriteConflict(error)) return { success: false, error: 'Outra pessoa abriu o caixa agora. Atualize a página.' };
        return { success: false, error: error.message };
    }
}

export async function closeCashRegisterAction(
    cashRegisterId: string,
    closingAmount: number,
    _user?: User,
): Promise<{ success: boolean; error?: string }> {
    try {
        await requireSection('caixa');
        const amount = money(closingAmount, { allowZero: true });

        // O esperado é calculado na mesma transação do fechamento: um recebimento
        // lançado no meio do fechamento não fica de fora da conta.
        await db.$transaction(async (tx: any) => {
            const register = await tx.cashRegister.findUnique({
                where: { id: cashRegisterId },
                include: { movements: true },
            });
            if (!register) throw new Error('Caixa não encontrado.');
            if (register.status !== 'ABERTO') throw new Error('Caixa já está fechado.');

            const movements: any[] = register.movements ?? [];
            const expectedCents = movements.reduce((sum: number, m: any) => {
                const cents = Math.round(Number(m.amount) * 100) || 0;
                if (['ABERTURA', 'RECEBIMENTO', 'ENTRADA_PEDIDO', 'QUITACAO', 'SUPRIMENTO'].includes(m.type)) return sum + cents;
                if (['SANGRIA', 'ESTORNO'].includes(m.type)) return sum - cents;
                return sum;
            }, 0);
            const expectedAmount = expectedCents / 100;

            const res = await tx.cashRegister.updateMany({
                where: { id: cashRegisterId, status: 'ABERTO' },
                data: {
                    status: 'FECHADO',
                    closingAmount: amount,
                    expectedAmount,
                    difference: Math.round((amount - expectedAmount) * 100) / 100,
                    closedAt: new Date(),
                },
            });
            if (res.count !== 1) throw new Error('Caixa já está fechado.');
        }, { isolationLevel: 'Serializable' });

        revalidatePath('/admin/caixa');
        return { success: true };
    } catch (error: any) {
        if (isWriteConflict(error)) return { success: false, error: 'O caixa recebeu um lançamento agora. Tente fechar de novo.' };
        return { success: false, error: error.message };
    }
}

export async function addCashMovementAction(
    cashRegisterId: string,
    type: CashMovementType,
    paymentMethod: CashPaymentMethod,
    amount: number,
    _user?: User,
    options?: { reason?: string; referenceType?: string; referenceId?: string },
): Promise<{ success: boolean; error?: string }> {
    try {
        const session = await requireSection('caixa');
        // Lançamento manual é só sangria ou suprimento; recebimentos, estornos e
        // entradas de pedido são gerados pelo sistema junto com o pagamento.
        if (!MANUAL_MOVEMENT_TYPES.includes(type)) throw new Error('Tipo de lançamento inválido.');
        if (!PAYMENT_METHODS.includes(paymentMethod)) throw new Error('Forma de pagamento inválida.');
        const value = money(amount, { allowZero: false });

        await db.$transaction(async (tx: any) => {
            const register = await tx.cashRegister.findUnique({ where: { id: cashRegisterId } });
            if (!register) throw new Error('Caixa não encontrado.');
            if (register.status !== 'ABERTO') throw new Error('Caixa fechado.');

            await tx.cashMovement.create({
                data: {
                    cashRegisterId,
                    type,
                    paymentMethod,
                    amount: value,
                    reason: options?.reason ? String(options.reason).slice(0, 300) : null,
                    referenceType: options?.referenceType ? String(options.referenceType).slice(0, 50) : null,
                    referenceId: options?.referenceId ? String(options.referenceId).slice(0, 100) : null,
                    createdById: session.userId,
                    createdByName: session.name,
                },
            });
        }, { isolationLevel: 'Serializable' });

        revalidatePath('/admin/caixa');
        return { success: true };
    } catch (error: any) {
        if (isWriteConflict(error)) return { success: false, error: 'O caixa mudou agora. Tente de novo.' };
        return { success: false, error: error.message };
    }
}
