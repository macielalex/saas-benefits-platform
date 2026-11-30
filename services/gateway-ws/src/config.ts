export const config = {
  port: Number(process.env.GATEWAY_PORT ?? 4040),
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  authJwksUrl: process.env.AUTH_JWKS_URL ?? 'http://localhost:4020/.well-known/jwks.json',
  authIssuer: process.env.AUTH_ISSUER ?? 'saas-benefits-auth',
  authAudience: process.env.AUTH_AUDIENCE ?? 'saas-benefits-api',
  // Origens permitidas no navegador; "*" só para demonstração local.
  corsOrigin: process.env.GATEWAY_CORS_ORIGIN ?? '*',
};
