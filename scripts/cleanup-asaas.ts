import { PrismaClient } from '@prisma/client';

/**
 * A integração com o Asaas foi removida. Apaga a configuração antiga, que
 * guardava a chave de API. Roda a cada início e não faz nada se já foi apagada.
 * Os dados históricos de pagamento dos pedidos (coluna `asaas`) ficam.
 */
const db = new PrismaClient();

async function main() {
  const { count } = await db.config.deleteMany({ where: { key: 'asaasSettings' } });
  if (count > 0) console.log('Configuração antiga do Asaas apagada.');
}

main()
  .catch(console.error)
  .finally(() => db.$disconnect());
