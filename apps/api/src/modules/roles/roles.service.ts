import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ROLE_CODE } from '@buildmate/shared-constants';
import type { AuthenticatedUserSummary } from '@buildmate/shared-types';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  listRoles() {
    return this.prisma.role.findMany({
      include: {
        permissions: {
          include: {
            permission: { select: { id: true, code: true, domain: true, scope: true } },
          },
        },
      },
      orderBy: [{ scope: 'asc' }, { code: 'asc' }],
    });
  }

  listPermissions() {
    return this.prisma.permission.findMany({
      orderBy: [{ domain: 'asc' }, { code: 'asc' }],
    });
  }

  async replaceRolePermissions(
    actor: AuthenticatedUserSummary,
    roleId: string,
    permissionIds: string[],
    requestId?: string,
  ) {
    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
      include: { permissions: { include: { permission: true } } },
    });
    if (!role) {
      throw new NotFoundException({ code: 'ROLE_NOT_FOUND', message: 'Role not found.' });
    }

    const uniqueIds = Array.from(new Set(permissionIds));
    const permissions = await this.prisma.permission.findMany({
      where: { id: { in: uniqueIds } },
    });
    if (permissions.length !== uniqueIds.length) {
      throw new BadRequestException({
        code: 'INVALID_PERMISSION_IDS',
        message: 'One or more permission IDs do not exist.',
      });
    }

    // Prevent irreversible self-lockout on SUPER_ADMIN.
    if (
      role.code === ROLE_CODE.SUPER_ADMIN &&
      !permissions.some((p) => p.code === 'admin:roles:manage')
    ) {
      throw new BadRequestException({
        code: 'CANNOT_REVOKE_CRITICAL_PERMISSION',
        message: 'SUPER_ADMIN must retain admin:roles:manage.',
      });
    }

    const beforeCodes = role.permissions.map((rp) => rp.permission.code).sort();
    const afterCodes = permissions.map((p) => p.code).sort();

    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId } });
      if (uniqueIds.length > 0) {
        await tx.rolePermission.createMany({
          data: uniqueIds.map((permissionId) => ({ roleId, permissionId })),
        });
      }
      await this.auditService.record(
        {
          actorId: actor.id,
          actorRole: actor.roles[0] ?? null,
          action: 'admin.role_permissions_updated',
          entityType: 'Role',
          entityId: roleId,
          beforeJson: { permissions: beforeCodes },
          afterJson: { permissions: afterCodes },
          requestId,
        },
        tx,
      );
    });

    return { roleId, permissions: afterCodes };
  }
}
