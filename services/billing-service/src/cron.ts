import './tracing';
// Processo de cron: fecha a competência atual gerando faturas para as adesões ativas.
// Idempotente: pode rodar várias vezes na mesma competência sem duplicar faturas.
import { config } from './config';
import { BillingService, currentPeriod } from './billing.service';
import { prisma } from './db';

const billing = new BillingService();

async function run(): Promise<void> {
  const period = currentPeriod();
  const count = await billing.closeMonth(period);
  console.log(`[cron] competência ${period}: ${count} adesão(ões) processada(s)`);
}

const once = process.argv.includes('--once');

if (once) {
  await run();
  await prisma.$disconnect();
} else {
  await run();
  setInterval(() => run().catch((err) => console.error('[cron] erro:', err)), config.cronIntervalMs);
  console.log(`[cron] rodando a cada ${config.cronIntervalMs} ms`);
}
