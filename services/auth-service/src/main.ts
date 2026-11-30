import './tracing';
import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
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
  // Portal em <tenant>.localhost:5173 chama a API com cookie de refresh (credentials).
  app.enableCors({
    origin: (origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) =>
      cb(null, !origin || config.portalOrigin.test(origin)),
    credentials: true,
  });
  app.use(helmet());
  app.use(cookieParser());
  await app.listen(config.port);
  console.log(`auth-service em http://localhost:${config.port}`);
}

bootstrap();
