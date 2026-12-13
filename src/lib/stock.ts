/*
 * Baixa e devolução de estoque de pedidos — USO EXCLUSIVO NO SERVIDOR, dentro de
 * uma transação.
 *
 * Antes o código lia o estoque, conferia e só depois descontava. Dois pedidos ao
 * mesmo tempo do último item passavam os dois e o estoque ficava negativo (na
 * criação do pedido era pior: gravava o valor absoluto e um desconto apagava o
 * outro). Agora o desconto é UM comando condicional (`stock >= quantidade`): o
 * banco trava a linha, então o segundo pedido espera, reavalia e é recusado.
 *
 * Toda baixa e toda devolução também ficam no histórico (stock_movements); antes
 * o pedido criado não registrava a saída, só o cancelamento registrava a volta.
 */

export type StockActor = { id?: string | null; name?: string | null } | null | undefined;

type StockContext = {
    orderId?: string;
    actor?: StockActor;
    /** Produto apagado do banco: 'skip' ignora (pedido antigo reativado), 'throw' recusa (pedido novo). */
    missing?: 'throw' | 'skip';
};

function isCatalogItem(id: unknown) {
    return typeof id === 'string' && id !== '' && !id.startsWith('CUSTOM-');
}

/** Desconta `quantity` do produto ou lança "Estoque insuficiente". */
export async function deductStock(tx: any, productId: string, quantity: number, ctx: StockContext = {}) {
    if (!isCatalogItem(productId)) return;
    const qty = Math.trunc(Number(quantity));
    if (!Number.isFinite(qty) || qty <= 0) return;

    const product = await tx.product.findUnique({ where: { id: productId }, select: { name: true } });
    if (!product) {
        if (ctx.missing === 'skip') {
            console.warn(`[deductStock] Produto ${productId} não encontrado; baixa ignorada.`);
            return;
        }
        throw new Error(`Produto ${productId} não encontrado.`);
    }

    const res = await tx.product.updateMany({
        where: { id: productId, stock: { gte: qty } },
        data: { stock: { decrement: qty } },
    });
    if (res.count !== 1) {
        const current = await tx.product.findUnique({ where: { id: productId }, select: { stock: true } });
        throw new Error(`Estoque insuficiente para ${product.name}. Atual: ${current?.stock ?? 0}, necessário: ${qty}.`);
    }

    await tx.stockMovement.create({
        data: {
            productId,
            productName: product.name,
            type: 'VENDA',
            quantity: qty,
            reason: `Venda - Pedido ${ctx.orderId ?? ''}`.trim(),
            referenceId: ctx.orderId ?? null,
            createdById: ctx.actor?.id ?? null,
            createdByName: ctx.actor?.name ?? null,
        },
    });
}

/** Devolve `quantity` ao estoque (cancelamento, exclusão ou item removido do pedido). */
export async function restoreStock(tx: any, productId: string, quantity: number, ctx: StockContext = {}) {
    if (!isCatalogItem(productId)) return;
    const qty = Math.trunc(Number(quantity));
    if (!Number.isFinite(qty) || qty <= 0) return;

    const product = await tx.product.findUnique({ where: { id: productId }, select: { name: true } });
    if (!product) {
        console.warn(`[restoreStock] Produto ${productId} não encontrado; devolução ignorada.`);
        return;
    }

    await tx.product.update({ where: { id: productId }, data: { stock: { increment: qty } } });

    await tx.stockMovement.create({
        data: {
            productId,
            productName: product.name,
            type: 'AJUSTE',
            quantity: qty,
            reason: `Estorno - Pedido ${ctx.orderId ?? ''}`.trim(),
            referenceId: ctx.orderId ?? null,
            createdById: ctx.actor?.id ?? null,
            createdByName: ctx.actor?.name ?? null,
        },
    });
}
