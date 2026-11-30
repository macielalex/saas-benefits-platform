export {};
// Envia um CSV de beneficiários para a API.
// Uso: npx tsx scripts/simulate.ts          → 10 válidos + 2 CORROMPIDO (cai na DLQ)
//      npx tsx scripts/simulate.ts --ok     → 10 válidos (fluxo feliz)
const api = process.env.API_URL ?? 'http://localhost:3001';
const tenant = process.env.TENANT ?? 'empresa-a';
const happy = process.argv.includes('--ok');

const rows = Array.from({ length: 10 }, (_, i) => `${1000 + i},Colaborador ${i + 1},Analista`);
if (!happy) rows.push('2001,Registro CORROMPIDO A,Analista', '2002,Registro CORROMPIDO B,Analista');
const csv = ['matricula,nome,cargo', ...rows].join('\n') + '\n';

const res = await fetch(`${api}/beneficiaries/import`, {
  method: 'POST',
  headers: { 'content-type': 'text/csv', 'x-tenant-id': tenant },
  body: csv,
});
const data = await res.json();
if (!res.ok) {
  console.error(`erro ${res.status}:`, data);
  process.exit(1);
}

console.log(`importação enviada (${happy ? 'fluxo feliz' : 'com registros corrompidos'})`);
console.log(`  importId: ${data.importId}`);
console.log(`  trace:    ${res.headers.get('x-trace-id')}`);
console.log(`  Jaeger:   http://localhost:16686/trace/${res.headers.get('x-trace-id')}`);
console.log(`  status:   ${api}/imports/${data.importId}`);
