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

app.use(express.text({ type: ['text/csv', 'text/plain'], limit: '5mb' }));

app.get('/health', (_req, res) => {
  res.json({ ok: true });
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
