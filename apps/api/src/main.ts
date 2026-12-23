import 'reflect-metadata';
import { Logger, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import * as cookieParserNs from 'cookie-parser';
import * as helmetNs from 'helmet';
import { AppModule } from './app.module.js';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter.js';
import { ResponseEnvelopeInterceptor } from './common/interceptors/response-envelope.interceptor.js';
import { requestIdMiddleware } from './common/middleware/request-id.middleware.js';
import { parseCorsOrigins, type EnvConfig } from './config/env.schema.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true, rawBody: true });
  const configService = app.get<ConfigService<EnvConfig, true>>(ConfigService);

  const port = configService.get('API_PORT', { infer: true });
  const corsOrigins = parseCorsOrigins(configService.get('CORS_ORIGINS', { infer: true }));

  const helmet = ((helmetNs as unknown as { default?: () => unknown }).default ??
    helmetNs) as unknown as () => import('express').RequestHandler;
  const cookieParser = ((cookieParserNs as unknown as { default?: () => unknown }).default ??
    cookieParserNs) as unknown as () => import('express').RequestHandler;

  app.use(helmet());
  app.use(cookieParser());
  app.use(requestIdMiddleware);
  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });

  app.setGlobalPrefix('api');
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.enableShutdownHooks();

  await app.listen(port);
  Logger.log(`BuildMate API listening on http://localhost:${port}/api/v1`, 'Bootstrap');
}

void bootstrap();
