// Compila os processos de produção: um arquivo ESM por processo em dist/.
// Dependências npm ficam externas (vêm de node_modules); o código do próprio repositório é empacotado.
// O cliente Prisma do billing fica fora do bundle: o engine precisa dos arquivos ao lado do cliente.
import { build } from 'esbuild';
import { cpSync, rmSync } from 'node:fs';

const entries = {
  'core-http': 'services/core-service/src/http.ts',
  'core-worker': 'services/core-service/src/worker.ts',
  'auth': 'services/auth-service/src/main.ts',
  'billing-http': 'services/billing-service/src/main.ts',
  'billing-worker': 'services/billing-service/src/worker.ts',
  'billing-cron': 'services/billing-service/src/cron.ts',
  'gateway': 'services/gateway-ws/src/main.ts',
  'core-monitor': 'services/core-service/src/monitor.ts',
};

rmSync('dist', { recursive: true, force: true });

await build({
  entryPoints: Object.fromEntries(Object.entries(entries).map(([name, file]) => [name, file])),
  outdir: 'dist',
  outExtension: { '.js': '.mjs' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external',
  external: ['../generated/client/index.js'],
  tsconfig: 'tsconfig.json',
  logLevel: 'warning',
});

// O import externo '../generated/client' resolve para generated/ na raiz do pacote compilado.
rmSync('generated', { recursive: true, force: true });
cpSync('services/billing-service/generated', 'generated', { recursive: true });

console.log(`build ok: ${Object.keys(entries).length} processos em dist/`);
