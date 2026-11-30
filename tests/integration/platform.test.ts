import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { execSync } from 'node:child_process';
import { io, type Socket } from 'socket.io-client';
import { GetQueueAttributesCommand, GetQueueUrlCommand, SQSClient } from '@aws-sdk/client-sqs';
import { PrismaClient } from '../../services/billing-service/generated/client';
import { DB, dumpLogs, prepareDatabases, purgeQueues, ROOT, start, stopAll, URLS, waitFor } from './harness';

const WEBHOOK_SECRET = 'dev-webhook-secret';
const PASSWORD = '123456';
const sqs = new SQSClient({ endpoint: 'http://localhost:4566', region: 'us-east-1', credentials: { accessKeyId: 'test', secretAccessKey: 'test' } });

// Matrículas exclusivas de cada execução: evita colisão com dados de execuções anteriores.
const runBase = 100_000 + (Date.now() % 800_000);
const csvOk = (offset: number) =>
  ['matricula,nome,cargo', ...Array.from({ length: 10 }, (_, i) => `${runBase + offset + i},Colaborador ${offset + i},Analista`)].join('\n') + '\n';
const csvCorrompido = () => `matricula,nome,cargo\n${runBase + 900},Pessoa Real,Analista\n${runBase + 901},Registro CORROMPIDO,Analista\n`;

async function login(tenantId: string, email: string) {
  const res = await fetch(`${URLS.auth}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tenantId, email, password: PASSWORD }),
  });
  const cookie = res.headers.getSetCookie().find((c) => c.startsWith('refresh_token=')) ?? '';
  const body = res.ok ? await res.json() : null;
  return { status: res.status, token: body?.accessToken as string | undefined, refreshCookie: cookie.split(';')[0] };
}

async function getJson(url: string, token: string) {
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  return { status: res.status, body: await res.json().catch(() => null) };
}

async function importCsv(token: string, csv: string) {
  const res = await fetch(`${URLS.core}/beneficiaries/import`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'text/csv' },
    body: csv,
  });
  return { status: res.status, body: (await res.json()) as { importId: string } };
}

async function dlqDepth(): Promise<number> {
  const { QueueUrl } = await sqs.send(new GetQueueUrlCommand({ QueueName: 'beneficiaries-import-dlq' }));
  const { Attributes = {} } = await sqs.send(new GetQueueAttributesCommand({ QueueUrl, AttributeNames: ['ApproximateNumberOfMessages'] }));
  return Number(Attributes.ApproximateNumberOfMessages ?? 0);
}

describe('plataforma: fluxos integrados', { concurrency: false }, () => {
  let rhA = '';
  let rhB = '';
  let benef = '';
  let planId = '';

  before(async () => {
    prepareDatabases();
    await purgeQueues();
    start('auth', 'services/auth-service/src/main.ts', { AUTH_PORT: '4120', AUTH_DATABASE_URL: DB.auth });
    start('core-http', 'services/core-service/src/http.ts', { PORT: '4110' });
    start('core-worker', 'services/core-service/src/worker.ts');
    start('billing-http', 'services/billing-service/src/main.ts', { BILLING_PORT: '4130', BILLING_DATABASE_URL: DB.billing });
    start('billing-worker', 'services/billing-service/src/worker.ts', { BILLING_DATABASE_URL: DB.billing });
    start('gateway', 'services/gateway-ws/src/main.ts', { GATEWAY_PORT: '4140' });

    await waitFor(async () => (await fetch(`${URLS.auth}/.well-known/jwks.json`)).ok, 'auth-service');
    await waitFor(async () => (await fetch(`${URLS.core}/health`)).ok, 'core-service');
    await waitFor(async () => (await fetch(`${URLS.billing}/invoices`)).status === 401, 'billing-service');
    await waitFor(async () => (await fetch(`${URLS.gateway}/socket.io/?EIO=4&transport=polling`)).ok, 'gateway-ws');

    rhA = (await login('empresa-a', 'rh@empresa-a.com')).token!;
    rhB = (await login('empresa-b', 'rh@empresa-b.com')).token!;
    const prisma = new PrismaClient({ datasourceUrl: DB.billing });
    const plan = await prisma.plan.findFirstOrThrow({ where: { tenantId: 'empresa-a', name: 'Vale-refeição' } });
    planId = plan.id;
    await prisma.$disconnect();
    benef = String(runBase);
  });

  after(async () => {
    await stopAll();
  });

  describe('autenticação', () => {
    it('login válido devolve access token e cookie HttpOnly de refresh', async () => {
      const res = await fetch(`${URLS.auth}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tenantId: 'empresa-a', email: 'rh@empresa-a.com', password: PASSWORD }),
      });
      assert.equal(res.status, 200);
      const cookie = res.headers.getSetCookie().find((c) => c.startsWith('refresh_token=')) ?? '';
      assert.match(cookie, /HttpOnly/);
      assert.match(cookie, /Secure/);
      assert.match(cookie, /SameSite=Strict/);
      assert.ok((await res.json()).accessToken);
    });

    it('senha errada é rejeitada com 401', async () => {
      const res = await fetch(`${URLS.auth}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tenantId: 'empresa-a', email: 'rh@empresa-a.com', password: 'errada' }),
      });
      assert.equal(res.status, 401);
    });

    it('excesso de falhas bloqueia o par tenant+e-mail (429), mesmo para e-mail inexistente', async () => {
      // E-mail exclusivo desta execução: não afeta os usuários usados nos demais cenários.
      const email = `alvo${runBase}@empresa-a.com`;
      const attempt = () =>
        fetch(`${URLS.auth}/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ tenantId: 'empresa-a', email, password: 'errada' }),
        });
      for (let i = 0; i < 5; i++) assert.equal((await attempt()).status, 401);
      assert.equal((await attempt()).status, 429);
    });

    it('RBAC: colaborador não lista usuários; RH lista', async () => {
      const colab = (await login('empresa-a', 'colaborador@empresa-a.com')).token!;
      assert.equal((await getJson(`${URLS.auth}/auth/users`, colab)).status, 403);
      assert.equal((await getJson(`${URLS.auth}/auth/users`, rhA)).status, 200);
    });

    it('refresh rotaciona o cookie; reuso do cookie antigo derruba a sessão', async () => {
      const first = await login('empresa-a', 'rh@empresa-a.com');
      const rotate = await fetch(`${URLS.auth}/auth/refresh`, { method: 'POST', headers: { cookie: first.refreshCookie } });
      assert.equal(rotate.status, 200);
      const newCookie = rotate.headers.getSetCookie().find((c) => c.startsWith('refresh_token='))!.split(';')[0];
      assert.notEqual(newCookie, first.refreshCookie);

      const reuse = await fetch(`${URLS.auth}/auth/refresh`, { method: 'POST', headers: { cookie: first.refreshCookie } });
      assert.equal(reuse.status, 401, 'reuso do token antigo deve ser negado');

      const afterReuse = await fetch(`${URLS.auth}/auth/refresh`, { method: 'POST', headers: { cookie: newCookie } });
      assert.equal(afterReuse.status, 401, 'o token novo também deve ter sido revogado');
    });
  });

  describe('importação e isolamento entre tenants', () => {
    it('sem token: importação é 401; colaborador: 403', async () => {
      const semToken = await fetch(`${URLS.core}/beneficiaries/import`, { method: 'POST', headers: { 'content-type': 'text/csv' }, body: csvOk(0) });
      assert.equal(semToken.status, 401);
      const colab = (await login('empresa-a', 'colaborador@empresa-a.com')).token!;
      assert.equal((await importCsv(colab, csvOk(0))).status, 403);
    });

    it('importação válida termina DONE com 10 beneficiários gravados', async () => {
      const { status, body } = await importCsv(rhA, csvOk(10));
      assert.equal(status, 202);
      const imp = await waitFor(async () => {
        const r = await getJson(`${URLS.core}/imports/${body.importId}`, rhA);
        return r.body?.status === 'DONE' && r.body;
      }, 'importação DONE');
      assert.equal(imp.beneficiaries, 10);
      assert.equal(imp.attempts, 1);
    });

    it('outra empresa não lê a importação (404) nem a vê na listagem', async () => {
      const { body } = await importCsv(rhA, csvOk(20));
      await waitFor(async () => (await getJson(`${URLS.core}/imports/${body.importId}`, rhA)).body?.status === 'DONE', 'import A');
      assert.equal((await getJson(`${URLS.core}/imports/${body.importId}`, rhB)).status, 404);
      const listB = await getJson(`${URLS.core}/imports`, rhB);
      assert.ok(!listB.body.some((i: { id: string }) => i.id === body.importId));
    });
  });

  describe('tempo real (gateway-ws)', () => {
    it('RH recebe import:updated da própria empresa; outra empresa não recebe', async () => {
      const received: { tenant: string; event: { importId: string; status: string } }[] = [];
      const sockA: Socket = io(URLS.gateway, { auth: { token: rhA }, transports: ['websocket'] });
      const sockB: Socket = io(URLS.gateway, { auth: { token: rhB }, transports: ['websocket'] });
      sockA.on('import:updated', (event) => received.push({ tenant: 'A', event }));
      sockB.on('import:updated', (event) => received.push({ tenant: 'B', event }));
      await waitFor(async () => sockA.connected && sockB.connected, 'sockets conectados');

      const { body } = await importCsv(rhA, csvOk(30));
      await waitFor(async () => received.some((r) => r.event.importId === body.importId && r.event.status === 'DONE'), 'evento DONE', 30_000);
      sockA.close();
      sockB.close();

      assert.ok(received.every((r) => !(r.tenant === 'B' && r.event.importId === body.importId)), 'empresa B recebeu evento da empresa A');
    });

    it('conexão sem token é recusada', async () => {
      const sock = io(URLS.gateway, { transports: ['websocket'], reconnection: false });
      const outcome = await new Promise<string>((resolve) => {
        sock.on('error', (e: { message: string }) => resolve(`erro:${e.message}`));
        sock.on('connected', () => resolve('conectou'));
        setTimeout(() => resolve('timeout'), 5000);
      });
      sock.close();
      assert.equal(outcome, 'erro:token inválido');
    });
  });

  describe('falhas e DLQ', () => {
    it('registro corrompido vira FAILED após 3 tentativas e cai na DLQ', async () => {
      const depthBefore = await dlqDepth();
      const { body } = await importCsv(rhA, csvCorrompido());
      const failed = await waitFor(async () => {
        const r = await getJson(`${URLS.core}/imports/${body.importId}`, rhA);
        return r.body?.status === 'FAILED' && r.body;
      }, 'importação FAILED', 60_000);
      assert.equal(failed.attempts, 3);
      assert.match(failed.last_error, /posição 2/);
      await waitFor(async () => (await dlqDepth()) > depthBefore, 'mensagem na DLQ', 40_000);
    });

    it('reprocessar a DLQ reabre a importação e a falha se repete', async () => {
      // Medir antes: a mensagem da execução anterior já pode estar na DLQ, então só o aumento prova que esta chegou.
      const depthBefore = await dlqDepth();
      const { body } = await importCsv(rhA, csvCorrompido());
      await waitFor(async () => (await getJson(`${URLS.core}/imports/${body.importId}`, rhA)).body?.status === 'FAILED', 'primeira falha', 60_000);
      await waitFor(async () => (await dlqDepth()) > depthBefore, 'mensagem desta importação na DLQ', 40_000);
      execSync(`${ROOT}/node_modules/.bin/tsx scripts/dlq-reprocess.ts`, {
        cwd: ROOT,
        env: { ...process.env, AWS_ENDPOINT: 'http://localhost:4566', REDIS_URL: 'redis://localhost:6379' },
        stdio: 'ignore',
      });
      const again = await waitFor(async () => {
        const r = await getJson(`${URLS.core}/imports/${body.importId}`, rhA);
        return r.body && r.body.attempts > 3 && r.body.status === 'FAILED' && r.body;
      }, 'nova falha após reprocessamento', 150_000);
      assert.ok(again.attempts > 3);
    });
  });

  describe('billing', () => {
    let subscriptionId = '';
    let invoiceId = '';

    it('adesão gera fatura de forma assíncrona (worker)', async () => {
      const res = await fetch(`${URLS.billing}/subscriptions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${rhA}`, 'content-type': 'application/json' },
        body: JSON.stringify({ beneficiaryId: benef, planId }),
      });
      assert.equal(res.status, 201);
      subscriptionId = (await res.json()).id;
      const inv = await waitFor(async () => {
        const r = await getJson(`${URLS.billing}/invoices`, rhA);
        return r.body?.find((i: { subscriptionId: string }) => i.subscriptionId === subscriptionId);
      }, 'fatura gerada');
      // Adesão feita hoje: pró-rata do mês, contando o dia de início.
      const now = new Date();
      const days = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
      assert.equal(inv.amountCents, Math.round((45000 * (days - now.getUTCDate() + 1)) / days));
      assert.equal(inv.status, 'OPEN');
      invoiceId = inv.id;
    });

    it('webhook com assinatura inválida é recusado', async () => {
      const body = JSON.stringify({ eventId: `evt-${runBase}-bad`, invoiceId, status: 'PAID' });
      const res = await fetch(`${URLS.billing}/webhooks/payments`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-signature': '00' },
        body,
      });
      assert.equal(res.status, 401);
    });

    it('webhook válido marca PAID; o mesmo evento não é aplicado de novo', async () => {
      const body = JSON.stringify({ eventId: `evt-${runBase}-ok`, invoiceId, status: 'PAID' });
      const sig = createHmac('sha256', WEBHOOK_SECRET).update(body).digest('hex');
      const send = () => fetch(`${URLS.billing}/webhooks/payments`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-signature': sig }, body });
      const firstRes = await send();
      assert.equal(firstRes.status, 200);
      const first = await firstRes.json();
      assert.equal(first.duplicate, false);
      const second = await (await send()).json();
      assert.equal(second.duplicate, true);
      const inv = (await getJson(`${URLS.billing}/invoices`, rhA)).body.find((i: { id: string }) => i.id === invoiceId);
      assert.equal(inv.status, 'PAID');
    });

    it('cron rodando duas vezes não duplica faturas', async () => {
      const env = { ...process.env, BILLING_DATABASE_URL: DB.billing };
      execSync(`${ROOT}/node_modules/.bin/tsx services/billing-service/src/cron.ts --once`, { cwd: ROOT, env, stdio: 'ignore' });
      execSync(`${ROOT}/node_modules/.bin/tsx services/billing-service/src/cron.ts --once`, { cwd: ROOT, env, stdio: 'ignore' });
      const invoices = (await getJson(`${URLS.billing}/invoices`, rhA)).body.filter((i: { subscriptionId: string }) => i.subscriptionId === subscriptionId);
      assert.equal(invoices.length, 1);
    });

    it('cancelamento encerra a cobrança; repetir é idempotente; outra empresa recebe 404', async () => {
      const created = await fetch(`${URLS.billing}/subscriptions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${rhA}`, 'content-type': 'application/json' },
        body: JSON.stringify({ beneficiaryId: String(runBase + 1), planId }),
      });
      const subId = (await created.json()).id;
      await waitFor(async () => (await getJson(`${URLS.billing}/invoices`, rhA)).body?.some((i: { subscriptionId: string }) => i.subscriptionId === subId), 'fatura da adesão a cancelar');

      const cancel = () => fetch(`${URLS.billing}/subscriptions/${subId}/cancel`, { method: 'POST', headers: { authorization: `Bearer ${rhA}` } });
      const first = await cancel();
      assert.equal(first.status, 200);
      const firstBody = await first.json();
      assert.equal(firstBody.status, 'CANCELLED');
      const again = await cancel();
      assert.equal(again.status, 200);
      assert.equal((await again.json()).cancelledAt, firstBody.cancelledAt);

      const other = await fetch(`${URLS.billing}/subscriptions/${subId}/cancel`, { method: 'POST', headers: { authorization: `Bearer ${rhB}` } });
      assert.equal(other.status, 404);

      // Cancelada não entra no fechamento: a contagem de faturas da adesão continua 1.
      const env = { ...process.env, BILLING_DATABASE_URL: DB.billing };
      execSync(`${ROOT}/node_modules/.bin/tsx services/billing-service/src/cron.ts --once`, { cwd: ROOT, env, stdio: 'ignore' });
      const invoices = (await getJson(`${URLS.billing}/invoices`, rhA)).body.filter((i: { subscriptionId: string }) => i.subscriptionId === subId);
      assert.equal(invoices.length, 1);
    });

    it('outra empresa não usa o plano nem vê as faturas', async () => {
      const res = await fetch(`${URLS.billing}/subscriptions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${rhB}`, 'content-type': 'application/json' },
        body: JSON.stringify({ beneficiaryId: '1', planId }),
      });
      assert.equal(res.status, 404);
      assert.equal((await getJson(`${URLS.billing}/invoices`, rhB)).body.length, 0);
    });
  });
});

// Diagnóstico: se algum teste falhar, o log dos processos fica disponível no terminal.
process.on('exit', () => {
  if (process.exitCode && process.exitCode !== 0) console.error(dumpLogs());
});
