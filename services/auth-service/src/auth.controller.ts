import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { config } from './config';
import { AccessClaims, AuthService } from './auth.service';
import { jwks } from './keys';
import { Roles, RolesGuard } from './roles';

const cookieOptions = {
  httpOnly: true,
  // Portal (empresa-a.localhost) e API (localhost) são sites diferentes para o navegador:
  // SameSite=Strict impedia o envio do refresh token e a sessão não era restaurada ao recarregar.
  // None + Secure é aceito em localhost e permite a chamada entre origens com credenciais.
  sameSite: 'none' as const,
  secure: true,
  path: '/auth',
  maxAge: config.refreshTtlMs,
};

@Controller()
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Post('auth/login')
  @HttpCode(200)
  async login(
    @Body() body: { tenantId?: string; email?: string; password?: string },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!body?.tenantId || !body.email || !body.password) {
      throw new UnauthorizedException('informe tenantId, email e password');
    }
    const session = await this.auth.login(body.tenantId, body.email.toLowerCase(), body.password, req.ip ?? 'desconhecido');
    res.cookie(config.refreshCookie, session.refreshToken, cookieOptions);
    return { accessToken: session.accessToken, expiresIn: session.expiresIn };
  }

  @Post('auth/refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const raw = req.cookies?.[config.refreshCookie] as string | undefined;
    if (!raw) throw new UnauthorizedException('refresh token ausente');
    const session = await this.auth.refresh(raw);
    res.cookie(config.refreshCookie, session.refreshToken, cookieOptions);
    return { accessToken: session.accessToken, expiresIn: session.expiresIn };
  }

  @Post('auth/logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[config.refreshCookie] as string | undefined);
    res.clearCookie(config.refreshCookie, { path: '/auth' });
  }

  @Get('auth/me')
  @UseGuards(RolesGuard)
  me(@Req() req: Request & { user?: AccessClaims }) {
    return req.user;
  }

  // RBAC: só ADMIN e RH listam usuários do próprio tenant.
  @Get('auth/users')
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'RH')
  users(@Req() req: Request & { user?: AccessClaims }) {
    return this.auth.listUsers(req.user!.tid);
  }

  @Get('.well-known/jwks.json')
  publicKeys() {
    return jwks();
  }
}
