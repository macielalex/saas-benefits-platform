import { PrismaClient } from '../generated/client/index.js';
import { config } from './config';

// Instância única por processo (HTTP, worker e cron usam o mesmo pool).
export const prisma = new PrismaClient({ datasourceUrl: config.databaseUrl });
