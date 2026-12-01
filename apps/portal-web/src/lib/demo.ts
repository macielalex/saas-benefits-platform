// Modo demonstração: o portal roda sem os serviços. As chamadas para as APIs (localhost:4010, 4020,
// 4030 e 4040) são respondidas aqui, no navegador, com o mesmo formato da API real.
// Ativado com VITE_DEMO=true no build. Dados fictícios.
import { neutral } from '../design/tokens';

export const DEMO = import.meta.env.VITE_DEMO === 'true';

type Row = {
  id: string;
  status: 'PROCESSING' | 'DONE' | 'FAILED';
  attempts: number;
  rejected: number;
  imported: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
};

const SESSION_KEY = 'demo-logged-in';
const isoAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const imports: Row[] = [
  { id: '9c1f2a10-0000-4000-8000-000000000001', status: 'DONE', attempts: 1, rejected: 0, imported: 25, last_error: null, created_at: isoAgo(95), updated_at: isoAgo(95) },
  { id: '4b7e0d22-0000-4000-8000-000000000002', status: 'DONE', attempts: 1, rejected: 3, imported: 17, last_error: null, created_at: isoAgo(70), updated_at: isoAgo(70) },
  { id: 'd02a9f33-0000-4000-8000-000000000003', status: 'FAILED', attempts: 3, rejected: 0, imported: 0, last_error: 'registro corrompido na posição 9', created_at: isoAgo(40), updated_at: isoAgo(38) },
];

const invoices = [
  { id: 'inv-1', period: '2026-09', amountCents: 45000, status: 'PAID', paidAt: isoAgo(60 * 24 * 40) },
  { id: 'inv-2', period: '2026-10', amountCents: 45000, status: 'PAID', paidAt: isoAgo(60 * 24 * 10) },
  { id: 'inv-3', period: '2026-11', amountCents: 45000, status: 'OPEN', paidAt: null },
  { id: 'inv-4', period: '2026-11', amountCents: 32000, status: 'OPEN', paidAt: null },
];

function b64url(value: unknown): string {
  return btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function fakeToken(): string {
  const exp = Math.floor(Date.now() / 1000) + 15 * 60;
  return `${b64url({ alg: 'RS256', typ: 'JWT' })}.${b64url({ tid: 'empresa-a', role: 'RH', email: 'rh@empresa-a.com', sub: 'demo', exp })}.demo`;
}

/** Conta linhas como o serviço real: válidas, rejeitadas ou erro de retry (registro CORROMPIDO). */
function analyze(csv: string): { valid: number; rejected: number; error: string | null } {
  const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const [header, ...body] = lines;
  if (header !== 'matricula,nome,cargo') return { valid: 0, rejected: 0, error: 'cabeçalho inválido' };
  let valid = 0;
  let rejected = 0;
  for (let i = 0; i < body.length; i++) {
    if (body[i].includes('CORROMPIDO')) return { valid, rejected, error: `registro corrompido na posição ${i + 1}` };
    const [matricula = '', nome = ''] = body[i].split(',').map((s) => s.trim());
    if (!/^\d{4,}$/.test(matricula) || !nome) rejected++;
    else valid++;
  }
  return { valid, rejected, error: null };
}

function summary() {
  const last24 = imports.filter((r) => Date.parse(r.created_at) > Date.now() - 24 * 3600_000);
  const done = last24.filter((r) => r.status === 'DONE');
  const failed = last24.filter((r) => r.status === 'FAILED');
  const imported = done.reduce((s, r) => s + r.imported, 0);
  const rejected = done.reduce((s, r) => s + r.rejected, 0);
  return {
    total24h: last24.length,
    done24h: done.length,
    failed24h: failed.length,
    stuck: imports.filter((r) => r.status === 'PROCESSING').length,
    imported24h: imported,
    rejected24h: rejected,
    rejectionRate: imported + rejected > 0 ? rejected / (imported + rejected) : 0,
    avgSeconds: done.length ? 2 : 0,
  };
}

function alerts() {
  const failed = imports.filter((r) => r.status === 'FAILED');
  const out = [];
  if (failed.length >= 2) out.push({ id: '1', tenant_id: 'empresa-a', rule: 'FAILED_IMPORTS', severity: 'alta', message: `${failed.length} importações falharam nos últimos 15 minutos. Veja as falhas recentes abaixo.`, created_at: isoAgo(5) });
  return out;
}

const json = (body: unknown, status = 200) =>
  new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function startImport(csv: string): string {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const row: Row = { id, status: 'PROCESSING', attempts: 0, rejected: 0, imported: 0, last_error: null, created_at: now, updated_at: now };
  imports.unshift(row);
  const result = analyze(csv);
  // Simula o processamento assíncrono: tentativas com erro levam 3 ciclos até falhar.
  const cycles = result.error ? 3 : 1;
  let done = 0;
  const timer = setInterval(() => {
    done++;
    row.attempts = done;
    row.updated_at = new Date().toISOString();
    if (!result.error) {
      row.status = 'DONE';
      row.imported = result.valid;
      row.rejected = result.rejected;
    } else if (done >= cycles) {
      row.status = 'FAILED';
      row.last_error = result.error;
    } else {
      row.last_error = result.error;
    }
    if (done >= cycles) clearInterval(timer);
  }, 1500);
  return id;
}

function handle(method: string, path: string, headers: Headers, body: BodyInit | null | undefined): Response | Promise<Response> {
  const authed = /^Bearer .+/.test(headers.get('authorization') ?? '');
  if (path.startsWith('/auth/login') && method === 'POST') {
    sessionStorage.setItem(SESSION_KEY, '1');
    return json({ accessToken: fakeToken(), expiresIn: '15m' });
  }
  if (path.startsWith('/auth/refresh') && method === 'POST') {
    if (sessionStorage.getItem(SESSION_KEY) !== '1') return json({ message: 'refresh token ausente' }, 401);
    return json({ accessToken: fakeToken(), expiresIn: '15m' });
  }
  if (path.startsWith('/auth/logout')) {
    sessionStorage.removeItem(SESSION_KEY);
    return new Response(null, { status: 204 });
  }
  if (path === '/.well-known/jwks.json') return json({ keys: [] });
  if (path === '/health') return json({ ok: true });
  if (path.startsWith('/socket.io/')) return new Response('0{}', { status: 200 });
  // Billing responde 401 sem token, como o serviço real (usado pela página de arquitetura).
  if (path === '/invoices' && !authed) return json({ error: 'token ausente' }, 401);
  if (!authed) return json({ error: 'token ausente' }, 401);

  if (path === '/imports' && method === 'GET') return json(imports.slice(0, 20));
  if (path === '/beneficiaries/import' && method === 'POST') {
    const id = startImport(typeof body === 'string' ? body : '');
    return json({ importId: id, status: 'PROCESSING' }, 202);
  }
  if (path.startsWith('/imports/') && method === 'GET') {
    const row = imports.find((r) => r.id === path.split('/')[2]);
    return row ? json(row) : json({ error: 'importação não encontrada' }, 404);
  }
  if (path === '/invoices' && method === 'GET') return json(invoices);
  if (path === '/monitor/summary') return json(summary());
  if (path === '/monitor/alerts') return json(alerts());
  if (path === '/monitor/failures') return json(imports.filter((r) => r.status === 'FAILED').slice(0, 10));
  return json({ error: 'não existe na demonstração' }, 404);
}

/** Intercepta as chamadas às APIs locais e responde no navegador. Chamado uma vez, antes da app. */
export function installDemoFetch(): void {
  const realFetch = window.fetch.bind(window);
  const api = /^http:\/\/localhost:(4010|4020|4030|4040)/;
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!api.test(url)) return realFetch(input, init);
    const path = url.replace(api, '').split('?')[0] || '/';
    const method = (init?.method ?? 'GET').toUpperCase();
    return Promise.resolve(handle(method, path, new Headers(init?.headers), init?.body));
  };
}

export const demoPalette = { ok: neutral.ok, warn: neutral.warn, err: neutral.err };
