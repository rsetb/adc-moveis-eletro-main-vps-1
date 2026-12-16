import type { Prisma } from '@prisma/client';
import { received } from './freight-payment';

/*
 * A taxa de entrega do pedido NÃO entra nas parcelas: é cobrada à parte e
 * controlada na tela Fretes. Cada pedido com taxa tem um lançamento em Fretes
 * (ligado pelo "Nº do pedido"); é lá que se dá baixa quando o cliente paga, e
 * a baixa marca o pedido como "Frete pago".
 */

type Tx = Prisma.TransactionClient;

type OrderLike = {
    id: string;
    deliveryFee?: number | null;
    date?: string | Date | null;
    customer?: any;
};

export function feeCentsOf(order: { deliveryFee?: number | null }): number {
    return Math.max(0, Math.round(Number(order.deliveryFee || 0) * 100));
}

function deliveryDateOf(order: OrderLike): Date {
    const d = order.date ? new Date(order.date) : new Date();
    const valid = Number.isNaN(d.getTime()) ? new Date() : d;
    return new Date(`${valid.toISOString().slice(0, 10)}T00:00:00Z`);
}

function text(value: unknown, max: number): string {
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/**
 * Cria, atualiza ou remove o lançamento em Fretes conforme a taxa do pedido.
 * Roda na mesma transação que grava o pedido. Frete que já tem pagamento não
 * muda de valor nem é removido (dá erro, para não sumir com dinheiro recebido).
 */
export async function syncOrderFreight(tx: Tx, order: OrderLike, actor: { id: string; name: string }) {
    const amountCents = feeCentsOf(order);
    const existing = await tx.freightPayment.findFirst({ where: { orderNumber: order.id } });

    if (amountCents <= 0) {
        if (!existing) return;
        if (received(existing) > 0) {
            throw new Error('O frete deste pedido já tem pagamento em Fretes. Desfaça o pagamento lá antes de remover a taxa.');
        }
        await tx.freightPaymentEvent.deleteMany({ where: { freightId: existing.id } });
        await tx.freightPayment.delete({ where: { id: existing.id } });
        return;
    }

    if (existing) {
        if (existing.amountCents === amountCents) return;
        if (received(existing) > 0) {
            throw new Error('O frete deste pedido já tem pagamento em Fretes. Desfaça o pagamento lá antes de mudar a taxa.');
        }
        await tx.freightPayment.update({ where: { id: existing.id }, data: { amountCents } });
        await tx.freightPaymentEvent.create({
            data: { freightId: existing.id, actorId: actor.id, actorName: actor.name, action: 'EDITADO', details: { amountCents, origem: 'pedido' } },
        });
        return;
    }

    const c = order.customer || {};
    const street = [text(c.address, 200), text(c.number, 20)].filter(Boolean).join(', ');
    const details = {
        deliveryDate: deliveryDateOf(order).toISOString().slice(0, 10),
        customerName: text(c.name, 160) || 'Cliente',
        orderNumber: order.id,
        driverName: '',
        zipCode: text(c.zip, 20) || undefined,
        address: street || undefined,
        complement: text(c.complement, 100) || undefined,
        neighborhood: text(c.neighborhood, 160) || 'Não informado',
        amountCents,
        notes: 'Taxa de entrega do pedido (lançada automaticamente).',
    };
    await tx.freightPayment.create({
        data: {
            ...details,
            deliveryDate: deliveryDateOf(order),
            createdById: actor.id,
            createdByName: actor.name,
            events: { create: { actorId: actor.id, actorName: actor.name, action: 'CRIADO', details } },
        },
    });
}

/**
 * Divide um valor em parcelas iguais (centavos que sobram vão nas primeiras),
 * mantendo número, vencimento e id de cada parcela. Usado para tirar a taxa de
 * entrega de parcelas que foram calculadas com ela.
 */
export function resplitInstallments(installments: any[], totalCents: number): any[] {
    const n = installments.length;
    if (n === 0) return installments;
    const base = Math.floor(totalCents / n);
    let remainder = totalCents % n;
    return installments.map((inst) => {
        let cents = base;
        if (remainder > 0) { cents++; remainder--; }
        return { ...inst, amount: cents / 100 };
    });
}

/** Parcelas sem nenhum pagamento (só essas podem ser redivididas com segurança). */
export function installmentsUntouched(installments: any[]): boolean {
    return installments.every((i) => i?.status !== 'Pago' && !(Number(i?.paidAmount) > 0) && !(Array.isArray(i?.payments) && i.payments.length > 0));
}
