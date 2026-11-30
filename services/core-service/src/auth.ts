import type { NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { config } from './config';

// JWKS é buscado uma vez e cacheado pelo jose; a rotação de chave no auth-service é transparente.
const jwks = createRemoteJWKSet(new URL(config.authJwksUrl));

export type Role = 'ADMIN' | 'RH' | 'BENEFICIARIO';
export type AuthUser = { sub: string; tid: string; role: Role };

/**
 * Valida o access token (RS256, via JWKS) e aplica RBAC.
 * O tenant vem da claim `tid` do token, nunca de header enviado pelo cliente.
 */
export function requireAuth(roles?: Role[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization ?? '';
    if (!header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'token ausente' });
      return;
    }

    let user: AuthUser;
    try {
      const { payload } = await jwtVerify(header.slice(7), jwks, {
        issuer: config.authIssuer,
        audience: config.authAudience,
        algorithms: ['RS256'],
      });
      user = { sub: String(payload.sub), tid: String(payload.tid), role: payload.role as Role };
    } catch {
      res.status(401).json({ error: 'token inválido' });
      return;
    }

    if (roles && !roles.includes(user.role)) {
      res.status(403).json({ error: 'perfil sem permissão para esta operação' });
      return;
    }

    res.locals.user = user;
    next();
  };
}
