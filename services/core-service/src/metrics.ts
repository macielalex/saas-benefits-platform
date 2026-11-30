import { pool } from './db';

export type Summary = {
  total24h: number;
  done24h: number;
  failed24h: number;
  stuck: number;
  imported24h: number;
  rejected24h: number;
  rejectionRate: number;
  avgSeconds: number;
};

/** Números do tenant nas últimas 24 horas. Sempre filtrados por tenant. */
export async function summaryFor(tenantId: string): Promise<Summary> {
  const { rows } = await pool.query(
    `SELECT
       count(*) FILTER (WHERE created_at > now() - interval '24 hours')::int AS total24h,
       count(*) FILTER (WHERE status = 'DONE' AND created_at > now() - interval '24 hours')::int AS done24h,
       count(*) FILTER (WHERE status = 'FAILED' AND created_at > now() - interval '24 hours')::int AS failed24h,
       count(*) FILTER (WHERE status = 'PROCESSING' AND created_at < now() - interval '2 minutes')::int AS stuck,
       coalesce(sum(imported) FILTER (WHERE status = 'DONE' AND created_at > now() - interval '24 hours'), 0)::int AS imported24h,
       coalesce(sum(rejected) FILTER (WHERE status = 'DONE' AND created_at > now() - interval '24 hours'), 0)::int AS rejected24h,
       coalesce(avg(EXTRACT(EPOCH FROM (updated_at - created_at))) FILTER (WHERE status = 'DONE' AND created_at > now() - interval '24 hours'), 0)::float AS avg_seconds
     FROM imports WHERE tenant_id = $1`,
    [tenantId],
  );
  const r = rows[0];
  const denominator = r.imported24h + r.rejected24h;
  return {
    total24h: r.total24h,
    done24h: r.done24h,
    failed24h: r.failed24h,
    stuck: r.stuck,
    imported24h: r.imported24h,
    rejected24h: r.rejected24h,
    rejectionRate: denominator > 0 ? r.rejected24h / denominator : 0,
    avgSeconds: Math.round(r.avg_seconds),
  };
}

export async function activeAlertsFor(tenantId: string) {
  const { rows } = await pool.query(
    `SELECT id, tenant_id, rule, severity, message, created_at FROM alerts
      WHERE resolved_at IS NULL AND (tenant_id = $1 OR tenant_id IS NULL)
      ORDER BY created_at DESC LIMIT 50`,
    [tenantId],
  );
  return rows;
}

/** Últimas importações com falha do tenant, com o motivo técnico de cada uma. */
export async function failedImportsFor(tenantId: string) {
  const { rows } = await pool.query(
    `SELECT id, attempts, last_error, created_at, updated_at FROM imports
      WHERE tenant_id = $1 AND status = 'FAILED'
      ORDER BY updated_at DESC LIMIT 10`,
    [tenantId],
  );
  return rows;
}
