const isProd = process.env.NODE_ENV === 'production';

/** Em produção a variável é obrigatória; fora dela, usa o valor local de desenvolvimento. */
function setting(name: string, devDefault: string): string {
  const value = process.env[name];
  if (value) return value;
  if (isProd) throw new Error(`variável obrigatória em produção: ${name}`);
  return devDefault;
}

export const config = {
  port: Number(process.env.AUTH_PORT ?? 3002),
  databaseUrl: setting('AUTH_DATABASE_URL', 'postgres://admin:adminpassword@localhost:5432/db_auth'),
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  issuer: process.env.AUTH_ISSUER ?? 'saas-benefits-auth',
  audience: process.env.AUTH_AUDIENCE ?? 'saas-benefits-api',
  accessTtl: '15m',
  refreshTtlMs: 7 * 24 * 60 * 60 * 1000,
  refreshCookie: 'refresh_token',
  keysDir: process.env.AUTH_KEYS_DIR ?? 'services/auth-service/.keys',
  isProd,
  // Proteção contra força bruta.
  maxFailedLogins: 5,
  lockoutSeconds: 15 * 60,
  maxLoginsPerIpPerMinute: 50,
  portalOrigin: new RegExp(process.env.PORTAL_ORIGIN_PATTERN ?? '^http://([a-z0-9-]+\\.)?localhost:5173$'),
};
