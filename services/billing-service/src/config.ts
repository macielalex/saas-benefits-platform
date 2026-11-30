const isProd = process.env.NODE_ENV === 'production';

/** Em produção a variável é obrigatória; fora dela, usa o valor local de desenvolvimento. */
function setting(name: string, devDefault: string): string {
  const value = process.env[name];
  if (value) return value;
  if (isProd) throw new Error(`variável obrigatória em produção: ${name}`);
  return devDefault;
}

export const config = {
  port: Number(process.env.BILLING_PORT ?? 4030),
  databaseUrl: setting('BILLING_DATABASE_URL', 'postgres://admin:adminpassword@localhost:5432/db_billing'),
  awsEndpoint: process.env.AWS_ENDPOINT ?? 'http://localhost:4566',
  awsRegion: 'us-east-1',
  queueName: 'billing-events',
  dlqName: 'billing-events-dlq',
  authJwksUrl: process.env.AUTH_JWKS_URL ?? 'http://localhost:4020/.well-known/jwks.json',
  authIssuer: process.env.AUTH_ISSUER ?? 'saas-benefits-auth',
  authAudience: process.env.AUTH_AUDIENCE ?? 'saas-benefits-api',
  // Segredo compartilhado com o provedor de pagamento para validar a assinatura do webhook.
  webhookSecret: setting('PAYMENT_WEBHOOK_SECRET', 'dev-webhook-secret'),
  cronIntervalMs: Number(process.env.BILLING_CRON_INTERVAL_MS ?? 60 * 60 * 1000),
  portalOrigin: new RegExp(process.env.PORTAL_ORIGIN_PATTERN ?? '^http://([a-z0-9-]+\\.)?localhost:5173$'),
};
