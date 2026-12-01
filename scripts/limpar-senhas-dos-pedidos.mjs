// Remove o campo "password" que ficou gravado dentro do JSON `customer` dos pedidos
// (e dos pedidos temporários). Até esta correção, o checkout salvava a senha inicial
// do cliente em texto puro junto com o pedido.
//
// Uso (na pasta do projeto, com o DATABASE_URL de produção configurado):
//   node scripts/limpar-senhas-dos-pedidos.mjs            -> só mostra quantos seriam limpos
//   node scripts/limpar-senhas-dos-pedidos.mjs --aplicar  -> limpa de verdade
//
// Faça um backup do banco antes de rodar com --aplicar.

import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const APPLY = process.argv.includes('--aplicar');

function stripPassword(obj) {
  if (!obj || typeof obj !== 'object' || !('password' in obj)) return null;
  const { password: _pw, ...rest } = obj;
  return rest;
}

async function main() {
  let orders = 0;
  const allOrders = await db.order.findMany({ select: { id: true, customer: true } });
  for (const o of allOrders) {
    const customer = typeof o.customer === 'string' ? JSON.parse(o.customer) : o.customer;
    const cleaned = stripPassword(customer);
    if (!cleaned) continue;
    orders++;
    if (APPLY) await db.order.update({ where: { id: o.id }, data: { customer: cleaned } });
  }

  let temps = 0;
  const allTemps = await db.temporaryOrder.findMany({ select: { id: true, data: true } });
  for (const t of allTemps) {
    const data = typeof t.data === 'string' ? JSON.parse(t.data) : t.data;
    const snap = stripPassword(data?.orderData?.customer);
    if (!snap) continue;
    temps++;
    if (APPLY) {
      await db.temporaryOrder.update({
        where: { id: t.id },
        data: { data: { ...data, orderData: { ...data.orderData, customer: snap } } },
      });
    }
  }

  console.log(`${APPLY ? 'Limpos' : 'Seriam limpos'}: ${orders} pedido(s) e ${temps} pedido(s) temporário(s).`);
  if (!APPLY) console.log('Rode de novo com --aplicar para gravar.');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => db.$disconnect());
