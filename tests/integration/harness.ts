// Sobe os serviços reais como processos separados, em portas dedicadas aos testes (41x0),
// e prepara os bancos. Requer a infra do docker-compose rodando (Postgres, Redis, LocalStack).
import { execSync, spawn, type ChildProcess } from 'node:child_process';
import { resolve } from 'node:path';
import { GetQueueUrlCommand, PurgeQueueCommand, SQSClient } from '@aws-sdk/client-sqs';

export const ROOT = resolve(import.meta.dirname, '../..');
const TSX = resolve(ROOT, 'node_modules/.bin/tsx');
const HOOK = resolve(ROOT, 'node_modules/@opentelemetry/instrumentation/hook.mjs');

export const URLS = {
  auth: 'http://localhost:4120',
  core: 'http://localhost:4110',
  billing: 'http://localhost:4130',
  gateway: 'http://localhost:4140',
};

export const DB = {
  auth: 'postgres://admin:adminpassword@localhost:5432/db_auth',
  core: 'postgres://admin:adminpassword@localhost:5432/db_core',
  billing: 'postgres://admin:adminpassword@localhost:5432/db_billing',
};

const shared = {
  AWS_ENDPOINT: 'http://localhost:4566',
  REDIS_URL: 'redis://localhost:6379',
  AUTH_JWKS_URL: `${URLS.auth}/.well-known/jwks.json`,
  OTEL_EXPORTER_OTLP_ENDPOINT: 'http://localhost:4318',
};

const children: { name: string; proc: ChildProcess; output: string[] }[] = [];

export function prepareDatabases(): void {
  const env = { ...process.env, DATABASE_URL: DB.core, AUTH_DATABASE_URL: DB.auth, BILLING_DATABASE_URL: DB.billing };
  execSync(`${TSX} scripts/migrate.ts`, { cwd: ROOT, env, stdio: 'ignore' });
  execSync('npx prisma migrate deploy --schema services/auth-service/prisma/schema.prisma', { cwd: ROOT, env, stdio: 'ignore' });
  execSync('npx prisma migrate deploy --schema services/billing-service/prisma/schema.prisma', { cwd: ROOT, env, stdio: 'ignore' });
  execSync(`${TSX} scripts/seed-auth.ts`, { cwd: ROOT, env, stdio: 'ignore' });
  execSync(`${TSX} scripts/seed-billing.ts`, { cwd: ROOT, env, stdio: 'ignore' });
}

export function start(name: string, script: string, env: Record<string, string> = {}): void {
  // Mesmo modo dos scripts de desenvolvimento: hook de instrumentação antes do tsx.
  const proc = spawn(process.execPath, ['--import', 'tsx', '--import', HOOK, resolve(ROOT, script)], {
    cwd: ROOT,
    env: { ...process.env, ...shared, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const output: string[] = [];
  proc.stdout.on('data', (d) => output.push(String(d)));
  proc.stderr.on('data', (d) => output.push(String(d)));
  children.push({ name, proc, output });
}

export async function stopAll(): Promise<void> {
  for (const c of children) c.proc.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 1000));
  children.length = 0;
}

/** Saída recente de cada processo, para diagnosticar falhas. */
export function dumpLogs(): string {
  return children.map((c) => `--- ${c.name}\n${c.output.join('').slice(-1500)}`).join('\n');
}

export async function waitFor<T>(
  fn: () => Promise<T | false | null | undefined>,
  label: string,
  timeoutMs = 40_000,
): Promise<T> {
  const end = Date.now() + timeoutMs;
  let lastError: unknown;
  while (Date.now() < end) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (err) {
      lastError = err;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`tempo esgotado aguardando: ${label}${lastError ? ` (último erro: ${(lastError as Error).message})` : ''}`);
}

/**
 * Esvazia as filas de importação antes da suíte. Os testes são donos das filas de teste:
 * mensagens de execuções anteriores não podem afetar os cenários de DLQ.
 */
export async function purgeQueues(): Promise<void> {
  const sqs = new SQSClient({ endpoint: 'http://localhost:4566', region: 'us-east-1', credentials: { accessKeyId: 'test', secretAccessKey: 'test' } });
  for (const name of ['beneficiaries-import', 'beneficiaries-import-dlq', 'billing-events', 'billing-events-dlq']) {
    const { QueueUrl } = await sqs.send(new GetQueueUrlCommand({ QueueName: name }));
    await sqs.send(new PurgeQueueCommand({ QueueUrl })).catch(() => undefined);
  }
  sqs.destroy();
}
