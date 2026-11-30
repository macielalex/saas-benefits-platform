import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';
import { config } from './config';
import { kid, privateKeyPromise, publicKeyPromise } from './keys';
import { hashPassword, verifyPassword } from './password';
import { PrismaService } from './prisma.service';
import { assertLoginAllowed, clearFailedLogins, registerFailedLogin } from './throttle';

export type AccessClaims = {
  sub: string;
  tid: string;
  role: 'ADMIN' | 'RH' | 'BENEFICIARIO';
  email: string;
};

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

@Injectable()
export class AuthService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async login(tenantId: string, email: string, password: string, ip: string) {
    await assertLoginAllowed(ip, tenantId, email);
    const user = await this.prisma.user.findUnique({
      where: { tenantId_email: { tenantId, email } },
    });
    // Mensagem genérica e contagem igual para e-mail inexistente: não revela quem existe.
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      await registerFailedLogin(tenantId, email);
      throw new UnauthorizedException('credenciais inválidas');
    }
    await clearFailedLogins(tenantId, email);
    return this.issueSession(user);
  }

  /** Rotaciona o refresh token. Reuso de token já revogado invalida todas as sessões do usuário. */
  async refresh(rawRefreshToken: string) {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(rawRefreshToken) },
      include: { user: true },
    });
    if (!stored) throw new UnauthorizedException('refresh token inválido');

    if (stored.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('refresh token reutilizado; sessões encerradas');
    }
    if (stored.expiresAt < new Date()) throw new UnauthorizedException('refresh token expirado');

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });
    return this.issueSession(stored.user);
  }

  async logout(rawRefreshToken: string | undefined) {
    if (!rawRefreshToken) return;
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: sha256(rawRefreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async verifyAccessToken(token: string): Promise<AccessClaims> {
    try {
      const { payload } = await jwtVerify(token, await publicKeyPromise, {
        issuer: config.issuer,
        audience: config.audience,
        algorithms: ['RS256'],
      });
      return payload as unknown as AccessClaims;
    } catch {
      throw new UnauthorizedException('access token inválido');
    }
  }

  async listUsers(tenantId: string) {
    return this.prisma.user.findMany({
      where: { tenantId },
      select: { id: true, email: true, role: true, createdAt: true },
      orderBy: { email: 'asc' },
    });
  }

  async createUser(tenantId: string, email: string, password: string, role: AccessClaims['role']) {
    return this.prisma.user.create({
      data: { tenantId, email, role, passwordHash: await hashPassword(password) },
      select: { id: true, email: true, role: true, tenantId: true },
    });
  }

  private async issueSession(user: { id: string; tenantId: string; email: string; role: AccessClaims['role'] }) {
    const accessToken = await new SignJWT({ tid: user.tenantId, role: user.role, email: user.email })
      .setProtectedHeader({ alg: 'RS256', kid })
      .setSubject(user.id)
      .setIssuer(config.issuer)
      .setAudience(config.audience)
      .setIssuedAt()
      .setExpirationTime(config.accessTtl)
      .sign(await privateKeyPromise);

    const rawRefreshToken = randomBytes(32).toString('base64url');
    await this.prisma.refreshToken.create({
      data: {
        tokenHash: sha256(rawRefreshToken),
        userId: user.id,
        expiresAt: new Date(Date.now() + config.refreshTtlMs),
      },
    });

    return { accessToken, refreshToken: rawRefreshToken, expiresIn: config.accessTtl };
  }
}
