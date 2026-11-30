// Processo de monitoramento: avalia as regras a cada minuto e mantém a tabela de alertas.
// Um alerta fica ativo enquanto a condição persiste; quando ela some, o alerta é resolvido.
import { GetQueueAttributesCommand } from '@aws-sdk/client-sqs';
import { config } from './config';
import { queueUrl, sqs } from './aws';
import { pool } from './db';
import { evaluateDlq, evaluateTenant, type Finding, type TenantFacts } from './alert-rules';

const INTERVAL_MS = Number(process.env.MONITOR_INTERVAL_MS ?? 60_000);

async function factsFor(tenantId: string): Promise<TenantFacts> {
  const { rows } = await pool.query(
    `SELECT
       count(*) FILTER (WHERE status = 'FAILED' AND updated_at > now() - interval '15 minutes')::int AS failed,
       count(*) FILTER (WHERE status = 'PROCESSING' AND created_at < now() - interval '2 minutes')::int AS stuck
     FROM imports WHERE tenant_id = $1`,
    [tenantId],
  );
  const last = await pool.query(
    `SELECT imported, rejected FROM imports WHERE tenant_id = $1 AND status = 'DONE' ORDER BY created_at DESC LIMIT 1`,
    [tenantId],
  );
  return {
    tenantId,
    failedLast15min: rows[0].failed,
    stuckPastTwoMinutes: rows[0].stuck,
    lastImport: last.rows[0] ? { imported: last.rows[0].imported, rejected: last.rows[0].rejected } : null,
  };
}

async function dlqDepth(): Promise<number> {
  const url = await queueUrl(config.dlqName);
  const { Attributes = {} } = await sqs.send(
    new GetQueueAttributesCommand({ QueueUrl: url, AttributeNames: ['ApproximateNumberOfMessages'] }),
  );
  return Number(Attributes.ApproximateNumberOfMessages ?? 0);
}

/** Sincroniza alertas ativos com o que as regras encontraram agora, para um escopo (tenant ou global). */
async function sync(scope: string | null, findings: Finding[]): Promise<void> {
  const active = await pool.query(
    `SELECT id, rule FROM alerts WHERE resolved_at IS NULL AND tenant_id IS NOT DISTINCT FROM $1`,
    [scope],
  );
  const activeRules = new Set(active.rows.map((r) => r.rule));
  const foundRules = new Set(findings.map((f) => f.rule));

  for (const f of findings) {
    if (activeRules.has(f.rule)) continue;
    await pool.query(
      `INSERT INTO alerts (tenant_id, rule, severity, message) VALUES ($1, $2, $3, $4)`,
      [f.tenantId, f.rule, f.severity, f.message],
    );
    console.log(`[monitor] alerta aberto: ${f.rule} (${f.tenantId ?? 'global'}) ${f.message}`);
  }
  for (const row of active.rows) {
    if (foundRules.has(row.rule)) continue;
    await pool.query(`UPDATE alerts SET resolved_at = now() WHERE id = $1`, [row.id]);
    console.log(`[monitor] alerta resolvido: ${row.rule} (${scope ?? 'global'})`);
  }
}

async function tick(): Promise<void> {
  const { rows } = await pool.query(
    `SELECT DISTINCT tenant_id FROM imports WHERE created_at > now() - interval '1 day'`,
  );
  for (const { tenant_id } of rows) {
    await sync(tenant_id, evaluateTenant(await factsFor(tenant_id)));
  }
  await sync(null, evaluateDlq(await dlqDepth()));
}

async function loop(): Promise<void> {
  console.log(`[monitor] avaliando regras a cada ${INTERVAL_MS} ms`);
  while (true) {
    try {
      await tick();
    } catch (err) {
      console.error('[monitor] falha na avaliação:', (err as Error).message);
    }
    await new Promise((r) => setTimeout(r, INTERVAL_MS));
  }
}

loop();
