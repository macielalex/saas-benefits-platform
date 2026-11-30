import './tracing';
import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { config } from './config';
import { EventsGateway } from './events.gateway';

@Module({
  providers: [EventsGateway, { provide: 'REDIS_URL', useValue: config.redisUrl }],
})
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useWebSocketAdapter(new IoAdapter(app));
  await app.listen(config.port);
  console.log(`gateway-ws em http://localhost:${config.port}`);
}

bootstrap();
