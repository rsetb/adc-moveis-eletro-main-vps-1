'use server';

import { db } from '@/lib/db';
import type { User, StockAudit, Avaria } from '@/lib/types';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireSection, requireStaff } from '@/lib/auth-guard';

/**
 * Só os campos do formulário de avaria. Quem registrou e quando vêm do
 * servidor e não podem ser trocados por quem edita.
 */
const avariaInputSchema = z.object({
    customerId: z.string().trim().min(1).max(40),
    customerName: z.string().trim().min(1).max(200),
    productId: z.string().trim().min(1).max(200),
    productName: z.string().trim().min(1).max(300),
    description: z.string().trim().min(1).max(5000),
});

function avariaInput(data: unknown) {
    const parsed = avariaInputSchema.safeParse(data);
    if (!parsed.success) throw new Error('Dados da avaria inválidos.');
    return parsed.data;
}

// --- Stock Audit ---

export async function saveStockAuditAction(audit: StockAudit, _user?: User | null) {
    try {
        const session = await requireSection('auditoria');
        await db.stockAudit.create({
            data: {
                id: audit.id, // e.g., "audit-2023-12"
                month: audit.month,
                year: audit.year,
                createdAt: new Date().toISOString(),
                auditedBy: session.userId,
                auditedByName: session.name,
                products: audit.products as any
            }
        });
        revalidatePath('/admin/auditoria');
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function getStockAuditsAction() {
    try {
        await requireStaff();
        const audits = await db.stockAudit.findMany({
            orderBy: { createdAt: 'desc' },
            take: 24 // Last 2 years
        });
        return { success: true, data: audits as unknown as StockAudit[] };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

// --- Avarias ---

export async function addAvariaAction(avaria: any, _user?: User | null) {
    try {
        const session = await requireSection('avarias');
        const created = await db.avaria.create({
            data: {
                ...avariaInput(avaria),
                createdAt: new Date().toISOString(),
                createdBy: session.userId,
                createdByName: session.name
            }
        });
        revalidatePath('/admin/avarias');
        return { success: true, data: created as unknown as Avaria };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function updateAvariaAction(id: string, data: any, _user?: User | null) {
    try {
        await requireSection('avarias');
        await db.avaria.update({
            where: { id: String(id) },
            data: avariaInput(data)
        });
        revalidatePath('/admin/avarias');
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function deleteAvariaAction(id: string, _user?: User | null) {
    try {
        await requireSection('avarias');
        await db.avaria.delete({
            where: { id: String(id) }
        });
        revalidatePath('/admin/avarias');
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function getAvariasAction() {
    try {
        await requireStaff();
        const avarias = await db.avaria.findMany({
            orderBy: { createdAt: 'desc' }
        });
        return { success: true, data: avarias as unknown as Avaria[] };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
