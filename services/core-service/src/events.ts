import Redis from 'ioredis';
import { config } from './config';

// Canal por tenant: o gateway-ws assina tenant:*:events e repassa aos clientes conectados.
const publisher = new Redis(config.redisUrl);

export type ImportEvent = {
  type: 'IMPORT_UPDATED';
  importId: string;
  status: 'PROCESSING' | 'DONE' | 'FAILED';
  attempts: number;
  rejected?: number;
  error?: string;
  at: string;
};

export async function publishImportEvent(tenantId: string, event: ImportEvent): Promise<void> {
  await publisher.publish(`tenant:${tenantId}:events`, JSON.stringify(event));
}
