'use server';

import { db } from '@/lib/db';
import type { User } from '@/lib/types';
import { requireSession } from '@/lib/auth-guard';

/*
 * Conversas de WhatsApp importadas (podem ter fotos e documentos do cliente).
 * Ver: quem atende o cliente. Importar (src/app/api/whatsapp/import) e apagar:
 * só admin e gerente. Antes qualquer perfil da equipe via e apagava.
 */
const CAN_VIEW = ['admin', 'gerente', 'vendedor', 'vendedor_cobranca'] as const;
const CAN_MANAGE = ['admin', 'gerente'] as const;

export async function getWhatsappSessionsAction(customerId: string) {
  try {
    await requireSession([...CAN_VIEW]);
    const sessions = await (db as any).whatsappSession.findMany({
      where: { customerId },
      orderBy: { importedAt: 'desc' },
      select: { id: true, title: true, importedAt: true, importedBy: true, messageCount: true },
    });
    return { success: true, data: sessions as any[] };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function getWhatsappMessagesAction(sessionId: string) {
  try {
    await requireSession([...CAN_VIEW]);
    const messages = await (db as any).whatsappMessage.findMany({
      where: { sessionId },
      orderBy: { timestamp: 'asc' },
    });
    return { success: true, data: messages as any[] };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function deleteWhatsappSessionAction(sessionId: string, _user?: User | null) {
  try {
    await requireSession([...CAN_MANAGE]);
    await (db as any).whatsappSession.delete({ where: { id: sessionId } });
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}
