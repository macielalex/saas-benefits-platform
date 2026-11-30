import './tracing';
import { DeleteMessageCommand, ReceiveMessageCommand, type Message } from '@aws-sdk/client-sqs';
import { config } from './config';
import { BillingService } from './billing.service';
import { BillingEvent, queueUrl, sqs } from './queue';

const billing = new BillingService();

async function handle(event: BillingEvent): Promise<void> {
  switch (event.type) {
    case 'subscription.created':
      await billing.issueInvoice(event.subscriptionId, event.period);
      return;
    default:
      throw new Error(`evento desconhecido: ${(event as { type: string }).type}`);
  }
}

// Sem DeleteMessage em caso de erro: a mensagem reaparece e, após maxReceiveCount, vai para a DLQ.
async function poll(): Promise<void> {
  const url = await queueUrl();
  console.log(`billing worker escutando ${url} (DLQ: ${config.dlqName})`);

  while (true) {
    let messages: Message[] = [];
    try {
      ({ Messages: messages = [] } = await sqs.send(
        new ReceiveMessageCommand({ QueueUrl: url, MaxNumberOfMessages: 5, WaitTimeSeconds: 10, VisibilityTimeout: 5 }),
      ));
    } catch (err) {
      console.error('falha ao consultar a fila, tentando de novo em 3s:', (err as Error).message);
      await new Promise((r) => setTimeout(r, 3000));
      continue;
    }

    for (const m of messages) {
      try {
        await handle(JSON.parse(m.Body!) as BillingEvent);
        await sqs.send(new DeleteMessageCommand({ QueueUrl: url, ReceiptHandle: m.ReceiptHandle! }));
        console.log(`evento processado: ${m.Body}`);
      } catch (err) {
        console.error(`falha no evento (${(err as Error).message}); voltará à fila`);
      }
    }
  }
}

poll().catch((err) => {
  console.error(err);
  process.exit(1);
});
