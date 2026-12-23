import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { API_HEADERS, type RoleCode } from '@buildmate/shared-constants';
import { uuidSchema } from '@buildmate/validation';
import { PrismaService } from '../../database/prisma.service.js';
import {
  REQUIRE_SELLER_TENANT_KEY,
  REQUIRE_SUPPLIER_TENANT_KEY,
  type AuthenticatedRequest,
} from '../decorators/auth.decorators.js';

/**
 * Validates X-Active-Seller-Id / X-Active-Supplier-Id strictly against verified DB memberships.
 * Never trusts client-supplied tenant IDs without matching active membership rows.
 */
@Injectable()
export class TenantAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requireSeller = this.reflector.getAllAndOverride<boolean>(REQUIRE_SELLER_TENANT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requireSupplier = this.reflector.getAllAndOverride<boolean>(REQUIRE_SUPPLIER_TENANT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requireSeller && !requireSupplier) {
      return true;
    }

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.user) {
      throw new ForbiddenException({
        code: 'AUTH_REQUIRED',
        message: 'Authenticated user context is missing.',
      });
    }

    if (requireSeller) {
      const rawSellerId = req.header(API_HEADERS.ACTIVE_SELLER_ID);
      const parsed = uuidSchema.safeParse(rawSellerId);
      if (!parsed.success) {
        throw new BadRequestException({
          code: 'MISSING_ACTIVE_SELLER_HEADER',
          message: `A valid UUID ${API_HEADERS.ACTIVE_SELLER_ID} header is required.`,
        });
      }

      const membership = await this.prisma.sellerMember.findFirst({
        where: {
          sellerId: parsed.data,
          userId: req.user.id,
          status: 'ACTIVE',
          seller: { deletedAt: null },
        },
        include: {
          role: {
            include: {
              permissions: { include: { permission: true } },
            },
          },
          branches: { select: { branchId: true } },
        },
      });

      if (!membership) {
        throw new ForbiddenException({
          code: 'TENANT_ACCESS_DENIED',
          message: 'You do not have access to the requested seller workspace.',
        });
      }

      req.sellerTenant = {
        sellerId: membership.sellerId,
        userId: req.user.id,
        roleCode: membership.role.code as RoleCode,
        allBranches: membership.allBranches,
        allowedBranchIds: membership.branches.map((b) => b.branchId),
      };
      req.sellerPermissions = membership.role.permissions.map((rp) => rp.permission.code);
    }

    if (requireSupplier) {
      const rawSupplierId = req.header(API_HEADERS.ACTIVE_SUPPLIER_ID);
      const parsed = uuidSchema.safeParse(rawSupplierId);
      if (!parsed.success) {
        throw new BadRequestException({
          code: 'MISSING_ACTIVE_SUPPLIER_HEADER',
          message: `A valid UUID ${API_HEADERS.ACTIVE_SUPPLIER_ID} header is required.`,
        });
      }

      const membership = await this.prisma.supplierMember.findFirst({
        where: {
          supplierId: parsed.data,
          userId: req.user.id,
          status: 'ACTIVE',
          supplier: { deletedAt: null },
        },
        include: {
          role: {
            include: {
              permissions: { include: { permission: true } },
            },
          },
        },
      });

      if (!membership) {
        throw new ForbiddenException({
          code: 'TENANT_ACCESS_DENIED',
          message: 'You do not have access to the requested supplier workspace.',
        });
      }

      req.supplierTenant = {
        supplierId: membership.supplierId,
        userId: req.user.id,
        roleCode: membership.role.code as RoleCode,
      };
      req.supplierPermissions = membership.role.permissions.map((rp) => rp.permission.code);
    }

    return true;
  }
}
