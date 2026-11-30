import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AccessClaims, AuthService } from './auth.service';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: AccessClaims['role'][]) => SetMetadata(ROLES_KEY, roles);

/** Valida o Bearer token, injeta as claims em req.user e aplica RBAC pelo decorator @Roles. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { user?: AccessClaims }>();
    const header = req.headers.authorization ?? '';
    if (!header.startsWith('Bearer ')) throw new UnauthorizedException('token ausente');

    const claims = await this.auth.verifyAccessToken(header.slice(7));
    req.user = claims;

    const required = this.reflector.getAllAndOverride<AccessClaims['role'][]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (required && !required.includes(claims.role)) {
      throw new ForbiddenException('perfil sem permissão para esta operação');
    }
    return true;
  }
}
