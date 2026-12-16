const { execSync } = require('child_process');

function run(cmd, label) {
  try {
    console.log(`[startup] ${label}...`);
    execSync(cmd, { stdio: 'inherit' });
  } catch (e) {
    console.warn(`[startup] ${label} falhou, continuando...`);
  }
}

run('prisma db push --accept-data-loss --skip-generate', 'db push');
run('tsx scripts/seed-admin.ts', 'seed admin');
run('tsx scripts/cleanup-asaas.ts', 'limpar configuracao do Asaas');
run('tsx scripts/fix-delivery-fees.ts', 'taxas de entrega fora das parcelas e em Fretes');
execSync('next start', { stdio: 'inherit' });
