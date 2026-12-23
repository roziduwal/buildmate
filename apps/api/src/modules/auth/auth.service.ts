import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SignJWT } from 'jose';
import { ROLE_CODE, type RoleCode } from '@buildmate/shared-constants';
import type { AuthenticatedUserSummary, AuthTokenResponse } from '@buildmate/shared-types';
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResendVerificationInput,
  ResetPasswordInput,
  VerifyEmailInput,
} from '@buildmate/validation';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  verifyPassword,
} from '../../common/security/crypto.utils.js';
import { JWT_AUDIENCE, JWT_ISSUER } from '../../common/guards/jwt-auth.guard.js';
import type { EnvConfig } from '../../config/env.schema.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
}

const CUSTOMER_TYPE_TO_ROLE: Record<RegisterInput['customerType'], RoleCode> = {
  INDIVIDUAL: ROLE_CODE.INDIVIDUAL_CUSTOMER,
  BUSINESS: ROLE_CODE.BUSINESS_CUSTOMER,
  CONTRACTOR: ROLE_CODE.CONTRACTOR,
  PROFESSIONAL_BUYER: ROLE_CODE.PROFESSIONAL_BUYER,
};

export interface LoginResult {
  payload: AuthTokenResponse;
  refreshToken: string;
  refreshExpiresAt: Date;
}

@Injectable()
export class AuthService {
  private readonly secretKey: Uint8Array;
  private readonly accessTtlSeconds: number;
  private readonly refreshTtlDays: number;
  private readonly verifyTtlHours: number;
  private readonly resetTtlMinutes: number;
  private readonly maxFailedAttempts: number;
  private readonly lockoutMinutes: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly auditService: AuditService,
  ) {
    this.secretKey = new TextEncoder().encode(
      this.configService.get('JWT_ACCESS_SECRET', { infer: true }),
    );
    this.accessTtlSeconds = this.configService.get('JWT_ACCESS_TTL_SECONDS', { infer: true });
    this.refreshTtlDays = this.configService.get('REFRESH_TOKEN_TTL_DAYS', { infer: true });
    this.verifyTtlHours = this.configService.get('VERIFICATION_TOKEN_TTL_HOURS', { infer: true });
    this.resetTtlMinutes = this.configService.get('RESET_TOKEN_TTL_MINUTES', { infer: true });
    this.maxFailedAttempts = this.configService.get('AUTH_MAX_FAILED_ATTEMPTS', { infer: true });
    this.lockoutMinutes = this.configService.get('AUTH_LOCKOUT_MINUTES', { infer: true });
  }

  private async signAccessToken(userId: string): Promise<string> {
    return new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime(`${this.accessTtlSeconds}s`)
      .sign(this.secretKey);
  }

  private async buildUserSummary(userId: string): Promise<AuthenticatedUserSummary> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        userRoles: {
          include: {
            role: {
              include: {
                permissions: { include: { permission: true } },
              },
            },
          },
        },
        sellerMemberships: {
          where: { status: 'ACTIVE' },
          include: {
            role: true,
            seller: { include: { store: { select: { name: true } } } },
          },
        },
        supplierMemberships: {
          where: { status: 'ACTIVE' },
          include: {
            role: true,
            supplier: true,
          },
        },
      },
    });

    const roles = new Set<RoleCode>();
    const permissions = new Set<string>();
    for (const ur of user.userRoles) {
      roles.add(ur.role.code as RoleCode);
      for (const rp of ur.role.permissions) {
        permissions.add(rp.permission.code);
      }
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      status: user.status,
      emailVerifiedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
      roles: Array.from(roles),
      permissions: Array.from(permissions),
      preferredLocale: user.preferredLocale,
      preferredCurrency: user.preferredCurrency,
      sellerMemberships: user.sellerMemberships.map((m) => ({
        sellerId: m.sellerId,
        sellerCode: m.seller.sellerCode,
        storeName: m.seller.store?.name ?? null,
        roleCode: m.role.code as RoleCode,
        status: m.status,
        allBranches: m.allBranches,
      })),
      supplierMemberships: user.supplierMemberships.map((m) => ({
        supplierId: m.supplierId,
        supplierCode: m.supplier.supplierCode,
        roleCode: m.role.code as RoleCode,
        status: m.status,
      })),
    };
  }

  async register(input: RegisterInput, meta: RequestMeta): Promise<{ userId: string; message: string }> {
    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'An account with this email address already exists.',
      });
    }

    if (input.phone) {
      const existingPhone = await this.prisma.user.findUnique({ where: { phone: input.phone } });
      if (existingPhone) {
        throw new ConflictException({
          code: 'PHONE_ALREADY_EXISTS',
          message: 'An account with this phone number already exists.',
        });
      }
    }

    const roleCode = CUSTOMER_TYPE_TO_ROLE[input.customerType];
    const role = await this.prisma.role.findUniqueOrThrow({ where: { code: roleCode } });
    const passwordHash = await hashPassword(input.password);
    const rawVerifyToken = generateOpaqueToken();
    const tokenHash = hashOpaqueToken(rawVerifyToken);
    const expiresAt = new Date(Date.now() + this.verifyTtlHours * 60 * 60 * 1000);

    const createdUser = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          phone: input.phone ?? null,
          fullName: input.fullName,
          passwordHash,
          status: 'PENDING_VERIFICATION',
          preferredLocale: input.preferredLocale,
          preferredCurrency: input.preferredCurrency,
        },
      });

      await tx.userRole.create({
        data: { userId: user.id, roleId: role.id },
      });

      const profile = await tx.customerProfile.create({
        data: { userId: user.id, customerType: input.customerType },
      });

      if (input.companyName) {
        await tx.businessProfile.create({
          data: {
            customerProfileId: profile.id,
            companyName: input.companyName,
            panVatNumber: input.panVatNumber ?? null,
          },
        });
      }

      await tx.verificationToken.create({
        data: {
          userId: user.id,
          purpose: 'EMAIL_VERIFY',
          tokenHash,
          expiresAt,
        },
      });

      // Transactional outbox ensures reliable email delivery without leaking raw tokens in API responses.
      await tx.outboxEvent.create({
        data: {
          eventType: 'auth.email_verification_requested',
          aggregateType: 'User',
          aggregateId: user.id,
          payloadJson: {
            email: user.email,
            fullName: user.fullName,
            tokenHashPrefix: tokenHash.slice(0, 12),
            expiresAt: expiresAt.toISOString(),
          },
        },
      });

      await this.auditService.record(
        {
          actorId: user.id,
          actorRole: roleCode,
          action: 'auth.registered',
          entityType: 'User',
          entityId: user.id,
          afterJson: { email: user.email, customerType: input.customerType, roleCode },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
        },
        tx,
      );

      return user;
    });

    return {
      userId: createdUser.id,
      message: 'Account created. Please verify your email address before signing in.',
    };
  }

  async verifyEmail(input: VerifyEmailInput, meta: RequestMeta): Promise<{ verified: true }> {
    const tokenHash = hashOpaqueToken(input.token);
    const token = await this.prisma.verificationToken.findUnique({ where: { tokenHash } });

    if (!token || token.purpose !== 'EMAIL_VERIFY' || token.usedAt !== null) {
      throw new BadRequestException({
        code: 'INVALID_VERIFICATION_TOKEN',
        message: 'Verification link is invalid or has already been used.',
      });
    }

    if (token.expiresAt < new Date()) {
      throw new BadRequestException({
        code: 'VERIFICATION_TOKEN_EXPIRED',
        message: 'Verification link has expired. Please request a new one.',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      await tx.verificationToken.update({
        where: { id: token.id },
        data: { usedAt: now },
      });

      await tx.user.update({
        where: { id: token.userId },
        data: {
          emailVerifiedAt: now,
          status: 'ACTIVE',
        },
      });

      await this.auditService.record(
        {
          actorId: token.userId,
          action: 'auth.email_verified',
          entityType: 'User',
          entityId: token.userId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
        },
        tx,
      );
    });

    return { verified: true };
  }

  async resendVerification(
    input: ResendVerificationInput,
    meta: RequestMeta,
  ): Promise<{ message: string }> {
    const genericMessage =
      'If an unverified account exists for that email, a verification link has been queued.';

    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (!user || user.deletedAt || user.status !== 'PENDING_VERIFICATION') {
      return { message: genericMessage };
    }

    const rawToken = generateOpaqueToken();
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresAt = new Date(Date.now() + this.verifyTtlHours * 60 * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.verificationToken.updateMany({
        where: { userId: user.id, purpose: 'EMAIL_VERIFY', usedAt: null },
        data: { usedAt: new Date() },
      });
      await tx.verificationToken.create({
        data: { userId: user.id, purpose: 'EMAIL_VERIFY', tokenHash, expiresAt },
      });
      await tx.outboxEvent.create({
        data: {
          eventType: 'auth.email_verification_requested',
          aggregateType: 'User',
          aggregateId: user.id,
          payloadJson: {
            email: user.email,
            expiresAt: expiresAt.toISOString(),
          },
        },
      });
      await this.auditService.record(
        {
          actorId: user.id,
          action: 'auth.verification_resent',
          entityType: 'User',
          entityId: user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
        },
        tx,
      );
    });

    return { message: genericMessage };
  }

  async login(input: LoginInput, meta: RequestMeta): Promise<LoginResult> {
    const user = await this.prisma.user.findFirst({
      where: { email: input.email, deletedAt: null },
    });

    if (!user) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      throw new ForbiddenException({
        code: 'ACCOUNT_TEMPORARILY_LOCKED',
        message: 'Account is temporarily locked due to repeated failed login attempts.',
      });
    }

    const valid = await verifyPassword(user.passwordHash, input.password);
    if (!valid) {
      const nextCount = user.failedLoginCount + 1;
      const shouldLock = nextCount >= this.maxFailedAttempts;
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: shouldLock ? 0 : nextCount,
          lockedUntil: shouldLock ? new Date(now.getTime() + this.lockoutMinutes * 60 * 1000) : null,
        },
      });
      await this.auditService.record({
        actorId: user.id,
        action: shouldLock ? 'auth.login_locked' : 'auth.login_failed',
        entityType: 'User',
        entityId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });
      throw new UnauthorizedException({
        code: shouldLock ? 'ACCOUNT_TEMPORARILY_LOCKED' : 'INVALID_CREDENTIALS',
        message: shouldLock
          ? 'Too many failed attempts. Account temporarily locked.'
          : 'Invalid email or password.',
      });
    }

    if (user.status === 'PENDING_VERIFICATION') {
      throw new ForbiddenException({
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Please verify your email address before signing in.',
      });
    }

    if (user.status !== 'ACTIVE') {
      throw new ForbiddenException({
        code: 'ACCOUNT_INACTIVE',
        message: 'This account is not active. Please contact support.',
      });
    }

    const refreshToken = generateOpaqueToken(48);
    const refreshTokenHash = hashOpaqueToken(refreshToken);
    const familyId = randomUUID();
    const refreshExpiresAt = new Date(now.getTime() + this.refreshTtlDays * 24 * 60 * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now },
      });
      await tx.session.create({
        data: {
          userId: user.id,
          refreshTokenHash,
          familyId,
          deviceInfo: meta.userAgent?.slice(0, 255) ?? null,
          ipAddress: meta.ipAddress ?? null,
          expiresAt: refreshExpiresAt,
        },
      });
      await this.auditService.record(
        {
          actorId: user.id,
          action: 'auth.login_succeeded',
          entityType: 'Session',
          entityId: familyId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
        },
        tx,
      );
    });

    const [accessToken, userSummary] = await Promise.all([
      this.signAccessToken(user.id),
      this.buildUserSummary(user.id),
    ]);

    return {
      payload: {
        accessToken,
        expiresInSeconds: this.accessTtlSeconds,
        user: userSummary,
      },
      refreshToken,
      refreshExpiresAt,
    };
  }

  async refresh(rawRefreshToken: string | undefined, meta: RequestMeta): Promise<LoginResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_MISSING',
        message: 'Refresh token is required.',
      });
    }

    const tokenHash = hashOpaqueToken(rawRefreshToken);
    const existing = await this.prisma.session.findUnique({ where: { refreshTokenHash: tokenHash } });
    if (!existing) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token is invalid.',
      });
    }

    const now = new Date();
    // Refresh token reuse detection: if an already-revoked token is replayed, revoke the full family!
    if (existing.revokedAt !== null) {
      await this.prisma.session.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: now },
      });
      await this.auditService.record({
        actorId: existing.userId,
        action: 'auth.refresh_token_reuse_detected',
        entityType: 'Session',
        entityId: existing.familyId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_REUSED',
        message: 'Refresh token reuse detected. Please sign in again.',
      });
    }

    if (existing.expiresAt < now) {
      await this.prisma.session.update({
        where: { id: existing.id },
        data: { revokedAt: now },
      });
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_EXPIRED',
        message: 'Session has expired. Please sign in again.',
      });
    }

    const user = await this.prisma.user.findFirst({
      where: { id: existing.userId, deletedAt: null },
    });
    if (!user || user.status !== 'ACTIVE') {
      await this.prisma.session.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      throw new UnauthorizedException({
        code: 'ACCOUNT_INACTIVE',
        message: 'Account is not active.',
      });
    }

    const nextRefreshToken = generateOpaqueToken(48);
    const nextHash = hashOpaqueToken(nextRefreshToken);
    const nextExpiresAt = new Date(now.getTime() + this.refreshTtlDays * 24 * 60 * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.session.update({
        where: { id: existing.id },
        data: { revokedAt: now },
      });
      await tx.session.create({
        data: {
          userId: user.id,
          refreshTokenHash: nextHash,
          familyId: existing.familyId,
          deviceInfo: meta.userAgent?.slice(0, 255) ?? existing.deviceInfo,
          ipAddress: meta.ipAddress ?? existing.ipAddress,
          expiresAt: nextExpiresAt,
        },
      });
    });

    const [accessToken, userSummary] = await Promise.all([
      this.signAccessToken(user.id),
      this.buildUserSummary(user.id),
    ]);

    return {
      payload: {
        accessToken,
        expiresInSeconds: this.accessTtlSeconds,
        user: userSummary,
      },
      refreshToken: nextRefreshToken,
      refreshExpiresAt: nextExpiresAt,
    };
  }

  async logout(rawRefreshToken: string | undefined, meta: RequestMeta): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenHash = hashOpaqueToken(rawRefreshToken);
    const session = await this.prisma.session.findUnique({ where: { refreshTokenHash: tokenHash } });
    if (!session || session.revokedAt) return;

    await this.prisma.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    await this.auditService.record({
      actorId: session.userId,
      action: 'auth.logout',
      entityType: 'Session',
      entityId: session.familyId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });
  }

  async logoutAll(userId: string, meta: RequestMeta): Promise<{ revokedCount: number }> {
    const result = await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.auditService.record({
      actorId: userId,
      action: 'auth.logout_all',
      entityType: 'User',
      entityId: userId,
      afterJson: { revokedCount: result.count },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });
    return { revokedCount: result.count };
  }

  async forgotPassword(
    input: ForgotPasswordInput,
    meta: RequestMeta,
  ): Promise<{ message: string }> {
    const genericMessage =
      'If an account exists for that email address, a password reset link has been queued.';

    const user = await this.prisma.user.findFirst({
      where: { email: input.email, deletedAt: null },
    });
    if (!user) {
      return { message: genericMessage };
    }

    const rawToken = generateOpaqueToken();
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresAt = new Date(Date.now() + this.resetTtlMinutes * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.verificationToken.updateMany({
        where: { userId: user.id, purpose: 'PASSWORD_RESET', usedAt: null },
        data: { usedAt: new Date() },
      });
      await tx.verificationToken.create({
        data: { userId: user.id, purpose: 'PASSWORD_RESET', tokenHash, expiresAt },
      });
      await tx.outboxEvent.create({
        data: {
          eventType: 'auth.password_reset_requested',
          aggregateType: 'User',
          aggregateId: user.id,
          payloadJson: {
            email: user.email,
            expiresAt: expiresAt.toISOString(),
          },
        },
      });
      await this.auditService.record(
        {
          actorId: user.id,
          action: 'auth.password_reset_requested',
          entityType: 'User',
          entityId: user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
        },
        tx,
      );
    });

    return { message: genericMessage };
  }

  async resetPassword(input: ResetPasswordInput, meta: RequestMeta): Promise<{ reset: true }> {
    const tokenHash = hashOpaqueToken(input.token);
    const token = await this.prisma.verificationToken.findUnique({ where: { tokenHash } });

    if (!token || token.purpose !== 'PASSWORD_RESET' || token.usedAt !== null) {
      throw new BadRequestException({
        code: 'INVALID_RESET_TOKEN',
        message: 'Password reset link is invalid or has already been used.',
      });
    }

    if (token.expiresAt < new Date()) {
      throw new BadRequestException({
        code: 'RESET_TOKEN_EXPIRED',
        message: 'Password reset link has expired. Please request a new one.',
      });
    }

    const passwordHash = await hashPassword(input.newPassword);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.verificationToken.update({
        where: { id: token.id },
        data: { usedAt: now },
      });
      await tx.user.update({
        where: { id: token.userId },
        data: { passwordHash, failedLoginCount: 0, lockedUntil: null },
      });
      await tx.session.updateMany({
        where: { userId: token.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await this.auditService.record(
        {
          actorId: token.userId,
          action: 'auth.password_reset',
          entityType: 'User',
          entityId: token.userId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
        },
        tx,
      );
    });

    return { reset: true };
  }

  async changePassword(
    userId: string,
    input: ChangePasswordInput,
    meta: RequestMeta,
  ): Promise<{ changed: true }> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const matches = await verifyPassword(user.passwordHash, input.currentPassword);
    if (!matches) {
      throw new BadRequestException({
        code: 'CURRENT_PASSWORD_INVALID',
        message: 'Current password is incorrect.',
      });
    }

    const passwordHash = await hashPassword(input.newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash },
      });
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.auditService.record(
        {
          actorId: userId,
          action: 'auth.password_changed',
          entityType: 'User',
          entityId: userId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
        },
        tx,
      );
    });

    return { changed: true };
  }
}
