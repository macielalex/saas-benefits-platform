import './tracing';
import express from 'express';
import { randomUUID } from 'node:crypto';
import { context, propagation, trace, SpanStatusCode } from '@opentelemetry/api';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { SendMessageCommand } from '@aws-sdk/client-sqs';
import { config } from './config';
import { s3, sqs, queueUrl } from './aws';
import { pool } from './db';
import { requireAuth, type AuthUser } from './auth';

const tracer = trace.getTracer('core-service');
const app = express();

// CORS para o portal (<tenant>.localhost:5173), com Authorization no cabeçalho.
const portalOrigin = /^http:\/\/([a-z0-9-]+\.)?localhost:5173$/;
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && portalOrigin.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Expose-Headers', 'X-Trace-Id');
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

app.use(express.text({ type: ['text/csv', 'text/plain'], limit: '5mb' }));

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// Histórico recente de importações do tenant (RH/ADMIN).
app.get('/imports', requireAuth(['ADMIN', 'RH']), async (_req, res) => {
  const { tid: tenantId } = res.locals.user as AuthUser;
  const { rows } = await pool.query(
    `SELECT i.id, i.status, i.attempts, i.rejected, i.last_error, i.created_at, i.updated_at,
            (SELECT count(*)::int FROM beneficiaries b WHERE b.import_id = i.id) AS beneficiaries
       FROM imports i
      WHERE i.tenant_id = $1
      ORDER BY i.created_at DESC
      LIMIT 20`,
    [tenantId],
  );
  res.json(rows);
});

app.post('/beneficiaries/import', requireAuth(['ADMIN', 'RH']), async (req, res) => {
  const { tid: tenantId } = res.locals.user as AuthUser;
  const body = typeof req.body === 'string' ? req.body : '';
  if (!body.trim()) {
    res.status(400).json({ error: 'corpo CSV vazio' });
    return;
  }

  const importId = randomUUID();
  const s3Key = `raw/${tenantId}/${importId}.csv`;

  await tracer.startActiveSpan('import.request', async (span) => {
    try {
      span.setAttributes({ 'tenant.id': tenantId, 'import.id': importId });

      await pool.query(
        `INSERT INTO imports (id, tenant_id, s3_key, status) VALUES ($1, $2, $3, 'PROCESSING')`,
        [importId, tenantId, s3Key],
      );
      await s3.send(
        new PutObjectCommand({ Bucket: config.bucket, Key: s3Key, Body: body, ContentType: 'text/csv' }),
      );

      // Propaga o contexto de trace na mensagem para o worker continuar a mesma árvore.
      const carrier: Record<string, string> = {};
      propagation.inject(context.active(), carrier);

      await sqs.send(
        new SendMessageCommand({
          QueueUrl: await queueUrl(),
          MessageBody: JSON.stringify({ importId, tenantId, s3Key, trace: carrier }),
        }),
      );

      res
        .set('X-Trace-Id', span.spanContext().traceId)
        .status(202)
        .json({ importId, status: 'PROCESSING' });
    } catch (err) {
      span.recordException(err as Error);
      span.setStatus({ code: SpanStatusCode.ERROR, message: (err as Error).message });
      res.status(500).json({ error: 'falha ao enfileirar importação' });
    } finally {
      span.end();
    }
  });
});

// Filtra por tenant do token: uma empresa nunca lê importação de outra.
app.get('/imports/:id', requireAuth(['ADMIN', 'RH']), async (req, res) => {
  const { tid: tenantId } = res.locals.user as AuthUser;
  const { rows } = await pool.query(
    `SELECT i.*,
            (SELECT count(*)::int FROM beneficiaries b WHERE b.import_id = i.id) AS beneficiaries
       FROM imports i
      WHERE i.id = $1 AND i.tenant_id = $2`,
    [req.params.id, tenantId],
  );
  if (!rows[0]) {
    res.status(404).json({ error: 'importação não encontrada' });
    return;
  }
  res.json(rows[0]);
});

app.listen(config.port, () => {
  console.log(`core-service http em http://localhost:${config.port}`);
});
