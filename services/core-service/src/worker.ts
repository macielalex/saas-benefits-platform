import './tracing';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { DeleteMessageCommand, ReceiveMessageCommand, type Message } from '@aws-sdk/client-sqs';
import { context, propagation, trace, SpanStatusCode } from '@opentelemetry/api';
import { config } from './config';
import { s3, sqs, queueUrl } from './aws';
import { pool } from './db';
import { parseCsv } from './csv';
import { publishImportEvent } from './events';

const tracer = trace.getTracer('core-service-worker');

type ImportMessage = {
  importId: string;
  tenantId: string;
  s3Key: string;
  trace: Record<string, string>;
};

async function processImport(msg: ImportMessage): Promise<void> {
  const obj = await s3.send(new GetObjectCommand({ Bucket: config.bucket, Key: msg.s3Key }));
  const text = await obj.Body!.transformToString();
  const { valid, rejected } = parseCsv(text);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const r of valid) {
      // Idempotente: reprocessar não duplica. import_id mantém a importação de origem do beneficiário,
      // e a contagem da importação fica em imports.imported, então reimportar não reatribui nada.
      await client.query(
        `INSERT INTO beneficiaries (tenant_id, matricula, nome, cargo, import_id)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (tenant_id, matricula)
         DO UPDATE SET nome = EXCLUDED.nome, cargo = EXCLUDED.cargo`,
        [msg.tenantId, r.matricula, r.nome, r.cargo, msg.importId],
      );
    }
    await client.query(
      `UPDATE imports
          SET status = 'DONE', rejected = $2, imported = $3, last_error = NULL,
              attempts = attempts + 1, updated_at = now()
        WHERE id = $1`,
      [msg.importId, rejected, valid.length],
    );
    await client.query('COMMIT');
    const { rows } = await pool.query('SELECT attempts FROM imports WHERE id = $1', [msg.importId]);
    await publishImportEvent(msg.tenantId, {
      type: 'IMPORT_UPDATED',
      importId: msg.importId,
      status: 'DONE',
      attempts: rows[0]?.attempts ?? 0,
      rejected,
      at: new Date().toISOString(),
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function poll(): Promise<void> {
  const url = await queueUrl();
  console.log(`worker escutando ${url}`);

  while (true) {
    let messages: Message[] = [];
    try {
      ({ Messages: messages = [] } = await sqs.send(
        new ReceiveMessageCommand({
          QueueUrl: url,
          MaxNumberOfMessages: 5,
          WaitTimeSeconds: 10,
          VisibilityTimeout: 5,
          MessageSystemAttributeNames: ['ApproximateReceiveCount'],
        }),
      ));
    } catch (err) {
      console.error('falha ao consultar a fila, tentando de novo em 3s:', (err as Error).message);
      await new Promise((r) => setTimeout(r, 3000));
      continue;
    }

    for (const m of messages) {
      const msg = JSON.parse(m.Body!) as ImportMessage;
      const receiveCount = Number(m.Attributes?.ApproximateReceiveCount ?? 1);
      const parentCtx = propagation.extract(context.active(), msg.trace);

      await tracer.startActiveSpan(
        'import.process',
        { attributes: { 'tenant.id': msg.tenantId, 'import.id': msg.importId, 'sqs.receive_count': receiveCount } },
        parentCtx,
        async (span) => {
          try {
            await processImport(msg);
            await sqs.send(new DeleteMessageCommand({ QueueUrl: url, ReceiptHandle: m.ReceiptHandle! }));
            console.log(`importação ${msg.importId} concluída`);
          } catch (err) {
            // Sem DeleteMessage: a mensagem reaparece após o VisibilityTimeout e, ao atingir
            // maxReceiveCount, o SQS a move para a DLQ. Na última tentativa marcamos FAILED.
            const message = (err as Error).message;
            span.recordException(err as Error);
            span.setStatus({ code: SpanStatusCode.ERROR, message });
            const isLastAttempt = receiveCount >= config.maxReceiveCount;
            const status = isLastAttempt ? 'FAILED' : 'PROCESSING';
            const { rows } = await pool.query(
              `UPDATE imports SET attempts = attempts + 1, last_error = $2, status = $3, updated_at = now()
                WHERE id = $1 RETURNING attempts`,
              [msg.importId, message, status],
            );
            await publishImportEvent(msg.tenantId, {
              type: 'IMPORT_UPDATED',
              importId: msg.importId,
              status,
              attempts: rows[0]?.attempts ?? 0,
              error: message,
              at: new Date().toISOString(),
            });
            console.error(`falha na importação ${msg.importId} (tentativa ${receiveCount}): ${message}`);
          } finally {
            span.end();
          }
        },
      );
    }
  }
}

poll().catch((err) => {
  console.error(err);
  process.exit(1);
});
