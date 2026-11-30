// Cria usuários de demonstração no db_auth. Senha fixa só para ambiente local.
// Seeds são só para desenvolvimento: recusam rodar em produção.
if (process.env.NODE_ENV === 'production') {
  console.error('seed não roda com NODE_ENV=production');
  process.exit(1);
}
import { PrismaClient, Role } from '@prisma/client';
import { hashPassword } from '../services/auth-service/src/password';

const prisma = new PrismaClient();
const password = '123456';

const users: { tenantId: string; email: string; role: Role }[] = [
  { tenantId: 'empresa-a', email: 'admin@empresa-a.com', role: Role.ADMIN },
  { tenantId: 'empresa-a', email: 'rh@empresa-a.com', role: Role.RH },
  { tenantId: 'empresa-a', email: 'colaborador@empresa-a.com', role: Role.BENEFICIARIO },
  { tenantId: 'empresa-b', email: 'rh@empresa-b.com', role: Role.RH },
];

for (const u of users) {
  await prisma.user.upsert({
    where: { tenantId_email: { tenantId: u.tenantId, email: u.email } },
    update: {},
    create: { ...u, passwordHash: await hashPassword(password) },
  });
  console.log(`usuário pronto: ${u.email} (${u.tenantId}, ${u.role})`);
}

await prisma.$disconnect();
