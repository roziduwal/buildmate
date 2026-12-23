import { VersioningType, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter.js';
import { ResponseEnvelopeInterceptor } from '../src/common/interceptors/response-envelope.interceptor.js';
import { requestIdMiddleware } from '../src/common/middleware/request-id.middleware.js';

describe('HealthController (API smoke)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??= 'test-only-jwt-secret-key-minimum-32-characters-long';
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(requestIdMiddleware);
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health/live returns enveloped ok status and echoes request ID', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .set('x-request-id', 'test-req-123')
      .expect(200);

    expect(res.headers['x-request-id']).toBe('test-req-123');
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.service).toBe('buildmate-api');
    expect(res.body.meta.requestId).toBe('test-req-123');
  });

  it('returns standardized error envelope for unknown route', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/does-not-exist').expect(404);

    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(typeof res.body.error.requestId).toBe('string');
  });
});
