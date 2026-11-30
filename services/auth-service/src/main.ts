import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { config } from './config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PrismaService } from './prisma.service';
import { RolesGuard } from './roles';

@Module({
  controllers: [AuthController],
  providers: [PrismaService, AuthService, RolesGuard],
})
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(cookieParser());
  await app.listen(config.port);
  console.log(`auth-service em http://localhost:${config.port}`);
}

bootstrap();
