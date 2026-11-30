import { GetQueueAttributesCommand } from '@aws-sdk/client-sqs';
import { config } from '../services/core-service/src/config';
import { queueUrl, sqs } from '../services/core-service/src/aws';
import { pool } from '../services/core-service/src/db';

async function depth(name: string) {
  const { Attributes = {} } = await sqs.send(
    new GetQueueAttributesCommand({
      QueueUrl: await queueUrl(name),
      AttributeNames: ['ApproximateNumberOfMessages', 'ApproximateNumberOfMessagesNotVisible'],
    }),
  );
  return {
    fila: name,
    disponiveis: Number(Attributes.ApproximateNumberOfMessages ?? 0),
    emProcessamento: Number(Attributes.ApproximateNumberOfMessagesNotVisible ?? 0),
  };
}

console.log('Filas:');
console.table([await depth(config.queueName), await depth(config.dlqName)]);

const { rows } = await pool.query(
  `SELECT id, tenant_id, status, attempts, rejected, last_error, updated_at
     FROM imports ORDER BY created_at DESC LIMIT 5`,
);
console.log('Últimas importações:');
console.table(rows);

await pool.end();
