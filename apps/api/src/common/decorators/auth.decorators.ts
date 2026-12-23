import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type {
  AuthenticatedUserSummary,
  SellerTenantContext,
  SupplierTenantContext,
} from '@buildmate/shared-types';
import type { RequestWithContext } from '../middleware/request-id.middleware.js';

export const IS_PUBLIC_KEY = 'buildmate:is_public';
export const REQUIRED_PERMISSIONS_KEY = 'buildmate:required_permissions';
export const REQUIRE_SELLER_TENANT_KEY = 'buildmate:require_seller_tenant';
export const REQUIRE_SUPPLIER_TENANT_KEY = 'buildmate:require_supplier_tenant';

export interface AuthenticatedRequest extends RequestWithContext {
  user?: AuthenticatedUserSummary;
  sellerTenant?: SellerTenantContext;
  sellerPermissions?: string[];
  supplierTenant?: SupplierTenantContext;
  supplierPermissions?: string[];
}

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);

export const RequireSellerTenant = () => SetMetadata(REQUIRE_SELLER_TENANT_KEY, true);

export const RequireSupplierTenant = () => SetMetadata(REQUIRE_SUPPLIER_TENANT_KEY, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUserSummary => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.user) {
      throw new Error('CurrentUser accessed without authenticated user on request.');
    }
    return req.user;
  },
);

export const CurrentSellerTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): SellerTenantContext => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.sellerTenant) {
      throw new Error('CurrentSellerTenant accessed without validated seller tenant.');
    }
    return req.sellerTenant;
  },
);
