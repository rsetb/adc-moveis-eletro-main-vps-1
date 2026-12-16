import { PrismaClient } from '@prisma/client';
import { syncOrderFreight, feeCentsOf, installmentsUntouched, resplitInstallments } from '../src/lib/order-freight';

/**
 * A taxa de entrega passou a ficar FORA das parcelas e a ser controlada na
 * tela Fretes. Este ajuste roda a cada início e só mexe no que ainda falta:
 *  1. pedido com taxa e sem lançamento em Fretes: cria o lançamento
 *     (já como pago se o pedido estava marcado "Frete pago");
 *  2. parcelas que foram calculadas COM a taxa: redivide sem a taxa, mantendo
 *     vencimentos, mas só se nenhuma parcela tem pagamento.
 */
const db = new PrismaClient();
const ACTOR = { id: 'sistema', name: 'Sistema' };

async function main() {
  const orders = await db.order.findMany({
    where: { deliveryFee: { gt: 0 }, status: { notIn: ['Cancelado', 'Excluído'] } },
  });
  let freights = 0, resplit = 0, skipped = 0;

  for (const order of orders as any[]) {
    await db.$transaction(async (tx) => {
      const existing = await tx.freightPayment.findFirst({ where: { orderNumber: order.id } });
      if (!existing) {
        await syncOrderFreight(tx, order, ACTOR);
        if (order.deliveryFeePaid) {
          const created = await tx.freightPayment.findFirst({ where: { orderNumber: order.id } });
          if (created) {
            await tx.freightPayment.update({
              where: { id: created.id },
              data: { receivedCents: created.amountCents, paidAt: new Date(), paidById: ACTOR.id, paidByName: ACTOR.name },
            });
          }
        }
        freights++;
      }

      const insts = Array.isArray(order.installmentDetails) ? order.installmentDetails : [];
      const feeCents = feeCentsOf(order);
      if (order.paymentMethod === 'Crediário' && insts.length > 0) {
        const sumCents = insts.reduce((s: number, i: any) => s + Math.round(Number(i?.amount || 0) * 100), 0);
        const financedWithFee = Math.round((Number(order.total || 0) - Number(order.downPayment || 0)) * 100);
        if (Math.abs(sumCents - financedWithFee) <= 1) {
          if (installmentsUntouched(insts)) {
            const fixed = resplitInstallments(insts, financedWithFee - feeCents);
            await tx.order.update({
              where: { id: order.id },
              data: { installmentDetails: fixed as any, installmentValue: fixed[0]?.amount || 0 },
            });
            resplit++;
          } else {
            skipped++;
          }
        }
      }
    });
  }

  if (freights || resplit || skipped) {
    console.log(`[taxas de entrega] ${freights} lançamento(s) criado(s) em Fretes; ${resplit} pedido(s) com parcelas refeitas sem a taxa; ${skipped} pedido(s) com parcelas já pagas não foram alterados (confira à mão).`);
  }
}

main()
  .catch(console.error)
  .finally(() => db.$disconnect());
