import { randomUUID } from 'node:crypto';
import { VersioningType, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter.js';
import { ResponseEnvelopeInterceptor } from '../src/common/interceptors/response-envelope.interceptor.js';
import { requestIdMiddleware } from '../src/common/middleware/request-id.middleware.js';
import { generateOpaqueToken, hashOpaqueToken, hashPassword } from '../src/common/security/crypto.utils.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { REFRESH_COOKIE_NAME } from '../src/modules/auth/auth.controller.js';

const hasDatabase = Boolean(process.env.DATABASE_URL);

function extractRefreshCookie(setCookieHeader: string[] | string | undefined): string | undefined {
  const cookies = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const match = cookies.find((c) => c.startsWith(`${REFRESH_COOKIE_NAME}=`));
  if (!match) return undefined;
  return match.split(';')[0]?.slice(`${REFRESH_COOKIE_NAME}=`.length);
}

describe.skipIf(!hasDatabase)('Auth, Sessions, RBAC & Security (PostgreSQL Integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const createdUserIds: string[] = [];
  const runId = randomUUID().slice(0, 8);

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET ??= 'integration-test-jwt-secret-at-least-32-chars-long';
    process.env.COOKIE_SECURE = 'false';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.use(requestIdMiddleware);
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { actorId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await app.close();
  });

  it('denies unauthenticated access to protected endpoints (deny-by-default)', async () => {
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
    await request(app.getHttpServer()).get('/api/v1/admin/roles').expect(401);
    await request(app.getHttpServer()).get('/api/v1/admin/audit-logs').expect(401);
  });

  it('rejects mass-assignment / role escalation during registration', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `escalate-${runId}@buildmate.test`,
        password: 'StrongPassword2026',
        fullName: 'Attacker User',
        role: 'SUPER_ADMIN',
      })
      .expect(400);

    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('executes register -> verify -> login -> refresh rotation -> reuse detection -> logout-all', async () => {
    const email = `buyer-${runId}@buildmate.test`;
    const password = 'StrongPassword2026';

    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email,
        password,
        fullName: 'Ramesh Shrestha',
        customerType: 'CONTRACTOR',
        companyName: 'Shrestha Builders',
      })
      .expect(201);

    const userId = regRes.body.data.userId as string;
    createdUserIds.push(userId);
    expect(regRes.body.data).not.toHaveProperty('passwordHash');
    expect(regRes.body.data).not.toHaveProperty('verificationToken');

    // Login blocked prior to email verification
    const unverifiedRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(403);
    expect(unverifiedRes.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    // Simulate clicking emailed link by issuing a fresh known token in DB
    const rawVerify = generateOpaqueToken();
    await prisma.verificationToken.create({
      data: {
        userId,
        purpose: 'EMAIL_VERIFY',
        tokenHash: hashOpaqueToken(rawVerify),
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });

    await request(app.getHttpServer())
      .post('/api/v1/auth/verify-email')
      .send({ token: rawVerify })
      .expect(200);

    // Token is single-use
    await request(app.getHttpServer())
      .post('/api/v1/auth/verify-email')
      .send({ token: rawVerify })
      .expect(400);

    // Login succeeds & sets HttpOnly cookie
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);

    const accessToken = loginRes.body.data.accessToken as string;
    const refresh1 = extractRefreshCookie(loginRes.headers['set-cookie']);
    expect(accessToken).toBeTruthy();
    expect(refresh1).toBeTruthy();

    // GET /auth/me returns contractor role & zero sensitive fields
    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(meRes.body.data.roles).toContain('CONTRACTOR');
    expect(meRes.body.data).not.toHaveProperty('passwordHash');

    // Reject mass assignment on profile update
    await request(app.getHttpServer())
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ status: 'SUSPENDED' })
      .expect(400);

    // Customer cannot access admin endpoints
    await request(app.getHttpServer())
      .get('/api/v1/admin/roles')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(403);

    // Refresh rotation: r1 -> r2
    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${refresh1}`)
      .expect(200);
    const refresh2 = extractRefreshCookie(refreshRes.headers['set-cookie']);
    expect(refresh2).toBeTruthy();
    expect(refresh2).not.toBe(refresh1);

    // Replay revoked r1 -> MUST detect reuse AND revoke entire session family (including r2!)
    const reuseRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${refresh1}`)
      .expect(401);
    expect(reuseRes.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${refresh2}`)
      .expect(401);

    const reuseAudit = await prisma.auditLog.findFirst({
      where: { actorId: userId, action: 'auth.refresh_token_reuse_detected' },
    });
    expect(reuseAudit).not.toBeNull();
  });

  it('locks account after repeated failed login attempts', async () => {
    const email = `lock-${runId}@buildmate.test`;
    const role = await prisma.role.findUniqueOrThrow({ where: { code: 'INDIVIDUAL_CUSTOMER' } });
    const user = await prisma.user.create({
      data: {
        email,
        fullName: 'Lock Test User',
        passwordHash: await hashPassword('CorrectPassword2026'),
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        userRoles: { create: { roleId: role.id } },
      },
    });
    createdUserIds.push(user.id);

    for (let i = 0; i < 4; i++) {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email, password: 'WrongPassword999' })
        .expect(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    }

    const fifth = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: 'WrongPassword999' })
      .expect(401);
    expect(fifth.body.error.code).toBe('ACCOUNT_TEMPORARILY_LOCKED');

    // Even correct password is blocked while locked
    const locked = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: 'CorrectPassword2026' })
      .expect(403);
    expect(locked.body.error.code).toBe('ACCOUNT_TEMPORARILY_LOCKED');
  });

  it('prevents ADMIN from suspending a SUPER_ADMIN account', async () => {
    const superRole = await prisma.role.findUniqueOrThrow({ where: { code: 'SUPER_ADMIN' } });
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { code: 'ADMIN' } });

    const superUser = await prisma.user.create({
      data: {
        email: `super-${runId}@buildmate.test`,
        fullName: 'Super Admin Test',
        passwordHash: await hashPassword('SuperStrongPass2026'),
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        userRoles: { create: { roleId: superRole.id } },
      },
    });
    const adminUser = await prisma.user.create({
      data: {
        email: `admin-${runId}@buildmate.test`,
        fullName: 'Admin Test',
        passwordHash: await hashPassword('AdminStrongPass2026'),
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        userRoles: { create: { roleId: adminRole.id } },
      },
    });
    createdUserIds.push(superUser.id, adminUser.id);

    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: adminUser.email, password: 'AdminStrongPass2026' })
      .expect(200);
    const adminToken = adminLogin.body.data.accessToken as string;

    // ADMIN cannot access SUPER_ADMIN-only role management
    await request(app.getHttpServer())
      .get('/api/v1/admin/roles')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(403);

    // ADMIN cannot suspend SUPER_ADMIN
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/admin/users/${superUser.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED', reason: 'Attempted unauthorized suspension' })
      .expect(403);
    expect(res.body.error.code).toBe('CANNOT_MODIFY_SUPER_ADMIN');
  });

  it('returns non-enumerating forgot-password response and revokes sessions on reset', async () => {
    const email = `reset-${runId}@buildmate.test`;
    const role = await prisma.role.findUniqueOrThrow({ where: { code: 'INDIVIDUAL_CUSTOMER' } });
    const user = await prisma.user.create({
      data: {
        email,
        fullName: 'Reset User',
        passwordHash: await hashPassword('OldPassword2026'),
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        userRoles: { create: { roleId: role.id } },
      },
    });
    createdUserIds.push(user.id);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: 'OldPassword2026' })
      .expect(200);
    const oldRefresh = extractRefreshCookie(loginRes.headers['set-cookie']);

    const known = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email })
      .expect(200);
    const unknown = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: `nobody-${runId}@buildmate.test` })
      .expect(200);
    expect(known.body.data.message).toBe(unknown.body.data.message);

    const rawReset = generateOpaqueToken();
    await prisma.verificationToken.create({
      data: {
        userId: user.id,
        purpose: 'PASSWORD_RESET',
        tokenHash: hashOpaqueToken(rawReset),
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });

    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({ token: rawReset, newPassword: 'NewStrongPassword2026' })
      .expect(200);

    // Previous refresh session must be revoked
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${oldRefresh}`)
      .expect(401);

    // New password works
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: 'NewStrongPassword2026' })
      .expect(200);
  });
});
