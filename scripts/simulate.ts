export {};
// Envia um CSV de beneficiários para a API, autenticado como RH no auth-service.
// Uso: npx tsx scripts/simulate.ts          → 10 válidos + 2 CORROMPIDO (cai na DLQ)
//      npx tsx scripts/simulate.ts --ok     → 10 válidos (fluxo feliz)
const api = process.env.API_URL ?? 'http://localhost:3001';
const authApi = process.env.AUTH_URL ?? 'http://localhost:4020';
const tenant = process.env.TENANT ?? 'empresa-a';
const email = process.env.SIM_EMAIL ?? `rh@${tenant}.com`;
const password = process.env.SIM_PASSWORD ?? '123456';
const happy = process.argv.includes('--ok');

const login = await fetch(`${authApi}/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ tenantId: tenant, email, password }),
});
if (!login.ok) {
  console.error(`login falhou (${login.status}); o auth-service está rodando e o seed foi executado?`);
  process.exit(1);
}
const { accessToken } = await login.json();

const rows = Array.from({ length: 10 }, (_, i) => `${1000 + i},Colaborador ${i + 1},Analista`);
if (!happy) rows.push('2001,Registro CORROMPIDO A,Analista', '2002,Registro CORROMPIDO B,Analista');
const csv = ['matricula,nome,cargo', ...rows].join('\n') + '\n';

const res = await fetch(`${api}/beneficiaries/import`, {
  method: 'POST',
  headers: { 'content-type': 'text/csv', authorization: `Bearer ${accessToken}` },
  body: csv,
});
const data = await res.json();
if (!res.ok) {
  console.error(`erro ${res.status}:`, data);
  process.exit(1);
}

console.log(`importação enviada (${happy ? 'fluxo feliz' : 'com registros corrompidos'}) como ${email}`);
console.log(`  importId: ${data.importId}`);
console.log(`  trace:    ${res.headers.get('x-trace-id')}`);
console.log(`  Jaeger:   http://localhost:16686/trace/${res.headers.get('x-trace-id')}`);
console.log(`  status:   ${api}/imports/${data.importId}  (requer Bearer token)`);
