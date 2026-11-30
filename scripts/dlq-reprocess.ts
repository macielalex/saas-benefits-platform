// Move as mensagens da DLQ de volta para a fila principal e reabre as importações (FAILED → PROCESSING).
// Use depois de corrigir a causa (ex.: enviar um CSV corrigido como nova importação).
import { DeleteMessageCommand, ReceiveMessageCommand, SendMessageCommand } from '@aws-sdk/client-sqs';
import { config } from '../services/core-service/src/config';
import { queueUrl, sqs } from '../services/core-service/src/aws';
import { pool } from '../services/core-service/src/db';

const dlq = await queueUrl(config.dlqName);
const main = await queueUrl(config.queueName);

let moved = 0;
while (true) {
  const { Messages = [] } = await sqs.send(
    new ReceiveMessageCommand({ QueueUrl: dlq, MaxNumberOfMessages: 10, WaitTimeSeconds: 1 }),
  );
  if (Messages.length === 0) break;

  for (const m of Messages) {
    const { importId } = JSON.parse(m.Body!) as { importId: string };
    await pool.query(`UPDATE imports SET status = 'PROCESSING', updated_at = now() WHERE id = $1`, [importId]);
    await sqs.send(new SendMessageCommand({ QueueUrl: main, MessageBody: m.Body! }));
    await sqs.send(new DeleteMessageCommand({ QueueUrl: dlq, ReceiptHandle: m.ReceiptHandle! }));
    moved++;
  }
}

await pool.end();
console.log(`${moved} mensagem(ns) reenviadas da DLQ para ${config.queueName}`);
