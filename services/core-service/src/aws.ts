import { S3Client } from '@aws-sdk/client-s3';
import { SQSClient, GetQueueUrlCommand } from '@aws-sdk/client-sqs';
import { config } from './config';

// Credenciais fictícias: o LocalStack aceita qualquer valor.
const credentials = { accessKeyId: 'test', secretAccessKey: 'test' };

export const s3 = new S3Client({
  endpoint: config.awsEndpoint,
  region: config.awsRegion,
  forcePathStyle: true,
  credentials,
});

export const sqs = new SQSClient({
  endpoint: config.awsEndpoint,
  region: config.awsRegion,
  credentials,
});

const urlCache = new Map<string, string>();

export async function queueUrl(name: string = config.queueName): Promise<string> {
  const cached = urlCache.get(name);
  if (cached) return cached;
  const { QueueUrl } = await sqs.send(new GetQueueUrlCommand({ QueueName: name }));
  if (!QueueUrl) throw new Error(`fila ${name} não encontrada`);
  urlCache.set(name, QueueUrl);
  return QueueUrl;
}
