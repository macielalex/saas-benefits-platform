import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';
import { config } from './config';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { JwtRolesGuard } from './auth';

@Module({
  controllers: [BillingController],
  providers: [BillingService, JwtRolesGuard, Reflector],
})
class AppModule {}

async function bootstrap() {
  // rawBody é necessário para validar a assinatura HMAC do webhook.
  const app = await NestFactory.create(AppModule, { rawBody: true });
  await app.listen(config.port);
  console.log(`billing-service em http://localhost:${config.port}`);
}

bootstrap();
