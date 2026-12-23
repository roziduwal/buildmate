import { ROLE_CODE } from '@buildmate/shared-constants';
import type { AuthenticatedUserSummary } from '@buildmate/shared-types';

const PLATFORM_ROLES = new Set<string>([
  ROLE_CODE.SUPER_ADMIN,
  ROLE_CODE.ADMIN,
  ROLE_CODE.VERIFICATION_STAFF,
  ROLE_CODE.PLATFORM_FINANCE_STAFF,
  ROLE_CODE.SUPPORT_STAFF,
  ROLE_CODE.PRODUCT_MODERATOR,
]);

const POS_ROLES = new Set<string>([
  ROLE_CODE.SELLER_OWNER,
  ROLE_CODE.SELLER_MANAGER,
  ROLE_CODE.SALES_STAFF,
]);

export function isPlatformUser(user: AuthenticatedUserSummary | null): boolean {
  if (!user) return false;
  return user.roles.some((role) => PLATFORM_ROLES.has(role));
}

export function isSellerMember(user: AuthenticatedUserSummary | null): boolean {
  if (!user) return false;
  return user.sellerMemberships.some((m) => m.status === 'ACTIVE');
}

export function canAccessPos(user: AuthenticatedUserSummary | null): boolean {
  if (!user) return false;
  return user.sellerMemberships.some((m) => m.status === 'ACTIVE' && POS_ROLES.has(m.roleCode));
}

export function isSupplierMember(user: AuthenticatedUserSummary | null): boolean {
  if (!user) return false;
  return user.supplierMemberships.some((m) => m.status === 'ACTIVE');
}

export function getDefaultPortalRoute(user: AuthenticatedUserSummary): string {
  if (isPlatformUser(user)) return '/admin';

  const activeSeller = user.sellerMemberships.find((m) => m.status === 'ACTIVE');
  if (activeSeller) {
    return activeSeller.roleCode === ROLE_CODE.SALES_STAFF ? '/pos' : '/seller';
  }

  if (isSupplierMember(user)) return '/supplier';

  return '/';
}
