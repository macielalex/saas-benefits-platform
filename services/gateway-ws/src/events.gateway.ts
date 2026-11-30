import { Inject, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { OnGatewayConnection, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import Redis from 'ioredis';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { config } from './config';

// Chaves públicas do auth-service: o gateway não guarda segredo nenhum.
const jwks = createRemoteJWKSet(new URL(config.authJwksUrl));

/**
 * Cada conexão entra em duas salas, derivadas do token:
 *  - tenant:<tid>  recebe os eventos da empresa
 *  - user:<sub>    para eventos direcionados a um usuário
 * Os eventos chegam por Redis Pub/Sub no canal tenant:<tid>:events.
 */
@WebSocketGateway({ cors: { origin: config.corsOrigin } })
export class EventsGateway implements OnGatewayConnection, OnModuleInit, OnModuleDestroy {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(EventsGateway.name);
  private subscriber?: Redis;

  constructor(@Inject('REDIS_URL') private readonly redisUrl: string) {}

  async handleConnection(client: Socket): Promise<void> {
    const token = client.handshake.auth?.token as string | undefined;
    try {
      const { payload } = await jwtVerify(token ?? '', jwks, {
        issuer: config.authIssuer,
        audience: config.authAudience,
        algorithms: ['RS256'],
      });
      await client.join(`tenant:${String(payload.tid)}`);
      await client.join(`user:${String(payload.sub)}`);
      client.emit('connected', { tenantId: payload.tid, role: payload.role });
    } catch {
      client.emit('error', { message: 'token inválido' });
      client.disconnect(true);
    }
  }

  onModuleInit(): void {
    this.subscriber = new Redis(this.redisUrl);
    this.subscriber.psubscribe('tenant:*:events').catch((err) => this.logger.error(err));
    this.subscriber.on('pmessage', (_pattern, channel, message) => {
      const tenantId = channel.split(':')[1];
      this.server.to(`tenant:${tenantId}`).emit('import:updated', JSON.parse(message));
    });
    this.logger.log('assinando tenant:*:events no Redis');
  }

  onModuleDestroy(): void {
    this.subscriber?.disconnect();
  }
}
