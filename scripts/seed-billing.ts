// Planos de demonstração no db_billing (idempotente).
// Seeds são só para desenvolvimento: recusam rodar em produção.
if (process.env.NODE_ENV === 'production') {
  console.error('seed não roda com NODE_ENV=production');
  process.exit(1);
}
import { prisma } from '../services/billing-service/src/db';

const plans = [
  { tenantId: 'empresa-a', name: 'Vale-refeição', amountCents: 45000 },
  { tenantId: 'empresa-a', name: 'Plano de saúde', amountCents: 32000 },
];

for (const p of plans) {
  const existing = await prisma.plan.findFirst({ where: { tenantId: p.tenantId, name: p.name } });
  if (existing) {
    console.log(`plano já existe: ${p.name} (${existing.id})`);
    continue;
  }
  const created = await prisma.plan.create({ data: p });
  console.log(`plano criado: ${p.name} (${created.id})`);
}

await prisma.$disconnect();
