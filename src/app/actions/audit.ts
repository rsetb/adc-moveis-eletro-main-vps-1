'use server';

import { db } from '@/lib/db';
import type { AuditLog, User } from '@/lib/types';
import { requireSession } from '@/lib/auth-guard';

export async function getAuditLogsAction() {
    try {
        // O AuditProvider fica no layout raiz e roda também na loja pública:
        // sem esta checagem, todo visitante recebia as últimas 100 ações da equipe.
        await requireSession();
        const logs = await db.auditLog.findMany({
            orderBy: { timestamp: 'desc' },
            take: 100
        });
        return { success: true, data: logs as unknown as AuditLog[] };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * Quem fez a ação vem da sessão (cookie assinado), não do navegador.
 * O parâmetro `_user` fica só por compatibilidade com quem já chama assim.
 */
export async function logActionAction(action: string, details: string, _user?: User | null) {
    let session;
    try {
        session = await requireSession();
    } catch {
        return { success: false, error: 'User not logged in' };
    }

    const newLog = {
        timestamp: new Date().toISOString(),
        userId: session.userId,
        userName: session.name,
        userRole: session.role,
        action: String(action || '').slice(0, 200),
        details: String(details || '').slice(0, 2000),
    };

    try {
        await db.auditLog.create({
            data: newLog
        });
        return { success: true };
    } catch (error: any) {
        console.error('Error logging action:', error);
        return { success: false, error: error.message };
    }
}
