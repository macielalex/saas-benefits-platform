export const config = {
  port: Number(process.env.BILLING_PORT ?? 4030),
  databaseUrl: process.env.BILLING_DATABASE_URL ?? 'postgres://admin:adminpassword@localhost:5432/db_billing',
  awsEndpoint: process.env.AWS_ENDPOINT ?? 'http://localhost:4566',
  awsRegion: 'us-east-1',
  queueName: 'billing-events',
  dlqName: 'billing-events-dlq',
  authJwksUrl: process.env.AUTH_JWKS_URL ?? 'http://localhost:4020/.well-known/jwks.json',
  authIssuer: process.env.AUTH_ISSUER ?? 'saas-benefits-auth',
  authAudience: process.env.AUTH_AUDIENCE ?? 'saas-benefits-api',
  // Segredo compartilhado com o provedor de pagamento para validar a assinatura do webhook.
  webhookSecret: process.env.PAYMENT_WEBHOOK_SECRET ?? 'dev-webhook-secret',
  cronIntervalMs: Number(process.env.BILLING_CRON_INTERVAL_MS ?? 60 * 60 * 1000),
  portalOrigin: new RegExp(process.env.PORTAL_ORIGIN_PATTERN ?? '^http://([a-z0-9-]+\\.)?localhost:5173$'),
};
