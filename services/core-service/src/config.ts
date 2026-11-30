const isProd = process.env.NODE_ENV === 'production';

/** Em produção a variável é obrigatória; fora dela, usa o valor local de desenvolvimento. */
function setting(name: string, devDefault: string): string {
  const value = process.env[name];
  if (value) return value;
  if (isProd) throw new Error(`variável obrigatória em produção: ${name}`);
  return devDefault;
}

export const config = {
  port: Number(process.env.PORT ?? 3001),
  databaseUrl: setting('DATABASE_URL', 'postgres://admin:adminpassword@localhost:5432/db_core'),
  awsEndpoint: process.env.AWS_ENDPOINT ?? 'http://localhost:4566',
  awsRegion: 'us-east-1',
  bucket: 'beneficiaries-imports',
  queueName: 'beneficiaries-import',
  dlqName: 'beneficiaries-import-dlq',
  // Validação distribuída: o core confia apenas nas chaves publicadas pelo auth-service.
  authJwksUrl: process.env.AUTH_JWKS_URL ?? 'http://localhost:4020/.well-known/jwks.json',
  authIssuer: process.env.AUTH_ISSUER ?? 'saas-benefits-auth',
  authAudience: process.env.AUTH_AUDIENCE ?? 'saas-benefits-api',
  // Pub/Sub de eventos de progresso, lido pelo gateway-ws.
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  // Tentativas antes da DLQ; deve coincidir com o maxReceiveCount da fila.
  maxReceiveCount: 3,
  // Origens do portal aceitas por CORS (padrão: <tenant>.localhost:5173).
  portalOrigin: new RegExp(process.env.PORTAL_ORIGIN_PATTERN ?? '^http://([a-z0-9-]+\\.)?localhost:5173$'),
};
