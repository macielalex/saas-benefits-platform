export const config = {
  port: Number(process.env.AUTH_PORT ?? 3002),
  issuer: process.env.AUTH_ISSUER ?? 'saas-benefits-auth',
  audience: process.env.AUTH_AUDIENCE ?? 'saas-benefits-api',
  accessTtl: '15m',
  refreshTtlMs: 7 * 24 * 60 * 60 * 1000,
  refreshCookie: 'refresh_token',
  keysDir: process.env.AUTH_KEYS_DIR ?? 'services/auth-service/.keys',
};
