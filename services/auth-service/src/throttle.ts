import { HttpException, HttpStatus } from '@nestjs/common';
import Redis from 'ioredis';
import { config } from './config';

// Contadores no Redis: sobrevivem a reinícios e valem para todas as instâncias do serviço.
const redis = new Redis(config.redisUrl);

const failKey = (tenantId: string, email: string) => `login:fail:${tenantId}:${email}`;
const ipKey = (ip: string) => `login:ip:${ip}`;

const tooMany = (message: string) => new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);

/** Bloqueia antes de checar a senha, para que tentativas bloqueadas não custem verificação. */
export async function assertLoginAllowed(ip: string, tenantId: string, email: string): Promise<void> {
  const ipCount = await redis.incr(ipKey(ip));
  if (ipCount === 1) await redis.expire(ipKey(ip), 60);
  if (ipCount > config.maxLoginsPerIpPerMinute) throw tooMany('muitas tentativas deste endereço; aguarde um minuto');

  const fails = Number(await redis.get(failKey(tenantId, email)));
  if (fails >= config.maxFailedLogins) {
    throw tooMany('conta temporariamente bloqueada por excesso de tentativas; aguarde e tente de novo');
  }
}

export async function registerFailedLogin(tenantId: string, email: string): Promise<void> {
  const count = await redis.incr(failKey(tenantId, email));
  if (count === 1) await redis.expire(failKey(tenantId, email), config.lockoutSeconds);
}

export async function clearFailedLogins(tenantId: string, email: string): Promise<void> {
  await redis.del(failKey(tenantId, email));
}
