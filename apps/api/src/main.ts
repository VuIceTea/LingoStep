import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import { setupSwagger } from './config/swagger.config.js';
import { allowedWebOrigins } from './config/http-security.config.js';
import helmet from 'helmet';

import { NotificationLiveService } from './notifications/notification-live.service.js';

async function bootstrap() {
  const envFile = new URL('../.env', import.meta.url);
  if (existsSync(envFile)) {
    loadEnvFile(envFile);
  }

  const port = Number(process.env.PORT?.trim() || 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('PORT must be an integer between 0 and 65535.');
  }

  const app = await NestFactory.create(AppModule);
  const origins = allowedWebOrigins(process.env.WEB_ALLOWED_ORIGINS, process.env.NODE_ENV === 'production');
  app.use(helmet({ contentSecurityPolicy: process.env.SWAGGER_ENABLED === 'true' ? false : undefined }));
  app.enableCors({ origin: origins, methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] });
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  if (process.env.SWAGGER_ENABLED === 'true') {
    setupSwagger(app)
  }
  app.get(NotificationLiveService).attach(app.getHttpServer(), origins);
  app.enableShutdownHooks();
  await app.listen(port);
}

await bootstrap();
