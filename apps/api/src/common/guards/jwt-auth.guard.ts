import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { jwtVerify } from 'jose';
import type { RoleCode } from '@buildmate/shared-constants';
import type { EnvConfig } from '../../config/env.schema.js';
import { PrismaService } from '../../database/prisma.service.js';
import { IS_PUBLIC_KEY, type AuthenticatedRequest } from '../decorators/auth.decorators.js';

export const JWT_ISSUER = 'buildmate-api';
export const JWT_AUDIENCE = 'buildmate-clients';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly secretKey: Uint8Array;

  constructor(
    private readonly reflector: Reflector,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly prisma: PrismaService,
  ) {
    const secret = this.configService.get('JWT_ACCESS_SECRET', { infer: true });
    this.secretKey = new TextEncoder().encode(secret);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authHeader = req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: 'AUTH_REQUIRED',
        message: 'Authentication token is required.',
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedException({
        code: 'AUTH_REQUIRED',
        message: 'Authentication token is required.',
      });
    }

    let userId: string;
    try {
      const { payload } = await jwtVerify(token, this.secretKey, {
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        algorithms: ['HS256'],
      });
      if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
        throw new Error('Missing subject');
      }
      userId = payload.sub;
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_ACCESS_TOKEN',
        message: 'Invalid or expired access token.',
      });
    }

    // Re-read fresh status, roles, permissions, and active memberships from DB so suspensions
    // and permission revocations take effect immediately rather than waiting for token expiry.
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      include: {
        userRoles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
        sellerMemberships: {
          where: { status: 'ACTIVE' },
          include: {
            role: true,
            seller: {
              include: { store: { select: { name: true } } },
            },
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

    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException({
        code: 'ACCOUNT_INACTIVE',
        message: 'Account is not active or no longer exists.',
      });
    }

    const roleSet = new Set<RoleCode>();
    const permissionSet = new Set<string>();
    for (const userRole of user.userRoles) {
      roleSet.add(userRole.role.code as RoleCode);
      for (const rp of userRole.role.permissions) {
        permissionSet.add(rp.permission.code);
      }
    }

    req.user = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      status: user.status,
      emailVerifiedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
      roles: Array.from(roleSet),
      permissions: Array.from(permissionSet),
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

    return true;
  }
}
