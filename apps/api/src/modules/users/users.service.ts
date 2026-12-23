import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ROLE_CODE } from '@buildmate/shared-constants';
import type { AuthenticatedUserSummary } from '@buildmate/shared-types';
import type { UpdateProfileInput, UpdateUserStatusInput } from '@buildmate/validation';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getMyProfile(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        phone: true,
        fullName: true,
        status: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
        preferredLocale: true,
        preferredCurrency: true,
        createdAt: true,
        customerProfile: {
          include: { businessProfile: true },
        },
      },
    });
    return user;
  }

  async updateMyProfile(userId: string, input: UpdateProfileInput, requestId?: string) {
    if (input.phone) {
      const conflict = await this.prisma.user.findFirst({
        where: { phone: input.phone, NOT: { id: userId } },
      });
      if (conflict) {
        throw new ConflictException({
          code: 'PHONE_ALREADY_EXISTS',
          message: 'That phone number is already associated with another account.',
        });
      }
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.preferredLocale !== undefined ? { preferredLocale: input.preferredLocale } : {}),
        ...(input.preferredCurrency !== undefined
          ? { preferredCurrency: input.preferredCurrency }
          : {}),
      },
      select: {
        id: true,
        email: true,
        phone: true,
        fullName: true,
        preferredLocale: true,
        preferredCurrency: true,
        updatedAt: true,
      },
    });

    await this.auditService.record({
      actorId: userId,
      action: 'user.profile_updated',
      entityType: 'User',
      entityId: userId,
      afterJson: input,
      requestId,
    });

    return updated;
  }

  async listUsers(params: { page: number; limit: number; status?: string; q?: string }) {
    const where = {
      deletedAt: null,
      ...(params.status ? { status: params.status as 'ACTIVE' | 'SUSPENDED' | 'LOCKED' | 'DEACTIVATED' | 'PENDING_VERIFICATION' } : {}),
      ...(params.q
        ? {
            OR: [
              { email: { contains: params.q, mode: 'insensitive' as const } },
              { fullName: { contains: params.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          phone: true,
          fullName: true,
          status: true,
          emailVerifiedAt: true,
          lastLoginAt: true,
          createdAt: true,
          userRoles: { include: { role: { select: { code: true, name: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return { items, total };
  }

  async updateUserStatus(
    actor: AuthenticatedUserSummary,
    targetUserId: string,
    input: UpdateUserStatusInput,
    requestId?: string,
  ) {
    const target = await this.prisma.user.findFirst({
      where: { id: targetUserId, deletedAt: null },
      include: { userRoles: { include: { role: true } } },
    });
    if (!target) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found.' });
    }

    const targetIsSuperAdmin = target.userRoles.some((ur) => ur.role.code === ROLE_CODE.SUPER_ADMIN);
    const actorIsSuperAdmin = actor.roles.includes(ROLE_CODE.SUPER_ADMIN);
    if (targetIsSuperAdmin && !actorIsSuperAdmin) {
      throw new ForbiddenException({
        code: 'CANNOT_MODIFY_SUPER_ADMIN',
        message: 'Only a Super Admin can modify another Super Admin account.',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: targetUserId },
        data: { status: input.status },
        select: { id: true, email: true, status: true, updatedAt: true },
      });

      if (input.status !== 'ACTIVE') {
        await tx.session.updateMany({
          where: { userId: targetUserId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await this.auditService.record(
        {
          actorId: actor.id,
          actorRole: actor.roles[0] ?? null,
          action: 'admin.user_status_changed',
          entityType: 'User',
          entityId: targetUserId,
          beforeJson: { status: target.status },
          afterJson: { status: input.status, reason: input.reason },
          requestId,
        },
        tx,
      );

      return user;
    });

    return updated;
  }
}
