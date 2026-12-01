'use server';

import { db } from '@/lib/db';
import type { Order } from '@/lib/types';
import { canViewOrder } from '@/lib/order-access';
import { stripOrderSecrets } from '@/lib/customer-session';

export async function getOrderByIdAction(orderId: string) {
    try {
        const result = await db.order.findUnique({
            where: { id: orderId }
        });
        if (result) {
            const customer: any = typeof (result as any).customer === 'string' ? JSON.parse((result as any).customer) : (result as any).customer;
            if (!(await canViewOrder(customer?.cpf))) {
                return { success: false, error: 'Acesso negado. Entre na Área do Cliente para ver este pedido.' };
            }
            return { success: true, data: stripOrderSecrets(result as any) as unknown as Order };
        }
        return { success: true, data: null };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
