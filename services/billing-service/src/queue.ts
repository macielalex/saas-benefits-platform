import { GetQueueUrlCommand, SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import { config } from './config';

const credentials = { accessKeyId: 'test', secretAccessKey: 'test' };
export const sqs = new SQSClient({ endpoint: config.awsEndpoint, region: config.awsRegion, credentials });

const urls = new Map<string, string>();
export async function queueUrl(name: string = config.queueName): Promise<string> {
  const cached = urls.get(name);
  if (cached) return cached;
  const { QueueUrl } = await sqs.send(new GetQueueUrlCommand({ QueueName: name }));
  if (!QueueUrl) throw new Error(`fila ${name} não encontrada`);
  urls.set(name, QueueUrl);
  return QueueUrl;
}

export type BillingEvent =
  | { type: 'subscription.created'; subscriptionId: string; tenantId: string; period: string };

export async function publish(event: BillingEvent): Promise<void> {
  await sqs.send(new SendMessageCommand({ QueueUrl: await queueUrl(), MessageBody: JSON.stringify(event) }));
}
