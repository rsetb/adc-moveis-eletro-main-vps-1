import { db } from '@/lib/db';

/*
 * Comissão inicial do pedido — USO EXCLUSIVO NO SERVIDOR.
 * Regra do cadastro do produto (percentual ou valor fixo por unidade); produto
 * sem regra usa 5%. Ao marcar o pedido como Entregue, updateOrderStatusAction
 * aplica a regra da loja (5% do total), exceto em comissão já paga ou manual.
 */

type CommissionProduct = { id: string; commissionType?: string | null; commissionValue?: number | null };

/** Cálculo puro (sem banco), em centavos para não acumular erro de arredondamento. */
export function commissionFromProducts(items: any[], products: CommissionProduct[], sellerId?: string | null): number {
    if (!sellerId) return 0;
    const cents = (Array.isArray(items) ? items : []).reduce((sum, item) => {
        const product = products.find(p => p.id === item?.id);
        const hasValue = !!product && typeof product.commissionValue === 'number' && !Number.isNaN(product.commissionValue);
        const type = hasValue ? (product!.commissionType || 'percentage') : 'percentage';
        const value = hasValue ? (product!.commissionValue as number) : 5;
        const qty = Number(item?.quantity) || 0;
        const amount = type === 'fixed'
            ? value * qty
            : (Number(item?.price) || 0) * qty * (value / 100);
        return sum + Math.round(amount * 100);
    }, 0);
    return Math.max(0, cents) / 100;
}

export async function computeCommission(items: any[], sellerId?: string | null, client: any = db): Promise<number> {
    if (!sellerId) return 0;
    const ids = (Array.isArray(items) ? items : [])
        .map(i => String(i?.id ?? ''))
        .filter(id => id && !id.startsWith('CUSTOM-'));
    const products = ids.length
        ? await client.product.findMany({ where: { id: { in: ids } }, select: { id: true, commissionType: true, commissionValue: true } })
        : [];
    return commissionFromProducts(items, products, sellerId);
}
