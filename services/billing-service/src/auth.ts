import { Injectable, CanActivate, ExecutionContext, ForbiddenException, Inject, UnauthorizedException, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { config } from './config';

// Mesmo contrato do core-service: chaves publicadas pelo auth-service, nunca a privada.
const jwks = createRemoteJWKSet(new URL(config.authJwksUrl));

export type Role = 'ADMIN' | 'RH' | 'BENEFICIARIO';
export type AuthUser = { sub: string; tid: string; role: Role };

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

@Injectable()
export class JwtRolesGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{ headers: Record<string, string | undefined>; user?: AuthUser }>();
    const header = req.headers.authorization ?? '';
    if (!header.startsWith('Bearer ')) throw new UnauthorizedException('token ausente');

    let user: AuthUser;
    try {
      const { payload } = await jwtVerify(header.slice(7), jwks, {
        issuer: config.authIssuer,
        audience: config.authAudience,
        algorithms: ['RS256'],
      });
      user = { sub: String(payload.sub), tid: String(payload.tid), role: payload.role as Role };
    } catch {
      throw new UnauthorizedException('token inválido');
    }
    req.user = user;

    const required = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (required && !required.includes(user.role)) {
      throw new ForbiddenException('perfil sem permissão para esta operação');
    }
    return true;
  }
}
