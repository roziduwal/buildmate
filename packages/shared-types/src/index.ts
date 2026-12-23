import type { RoleCode } from '@buildmate/shared-constants';

/**
 * Exact decimal serialized as a string over JSON to avoid IEEE-754 floating-point loss.
 * Example: "1450.5000"
 */
export type DecimalString = string;

export type ApiMeta = {
  requestId: string;
};

export type PaginationMeta = ApiMeta & {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
};

export type CursorPaginationMeta = ApiMeta & {
  limit: number;
  nextCursor: string | null;
  hasNextPage: boolean;
};

export type ApiResponse<T, M extends ApiMeta = ApiMeta> = {
  data: T;
  meta: M;
};

export type ApiErrorDetail = {
  field?: string;
  code?: string;
  message: string;
  [key: string]: unknown;
};

export type ApiErrorResponse = {
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
    requestId: string;
  };
};

export type HealthStatusPayload = {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  timestamp: string;
  uptimeSeconds: number;
};

export type AuthenticatedUserSummary = {
  id: string;
  email: string;
  fullName: string;
  status: string;
  emailVerifiedAt: string | null;
  roles: RoleCode[];
  permissions: string[];
  preferredLocale: string;
  preferredCurrency: string;
  sellerMemberships: Array<{
    sellerId: string;
    sellerCode: string;
    storeName: string | null;
    roleCode: RoleCode;
    status: string;
    allBranches: boolean;
  }>;
  supplierMemberships: Array<{
    supplierId: string;
    supplierCode: string;
    roleCode: RoleCode;
    status: string;
  }>;
};

export type AuthTokenResponse = {
  accessToken: string;
  expiresInSeconds: number;
  user: AuthenticatedUserSummary;
};

export type SellerTenantContext = {
  sellerId: string;
  userId: string;
  roleCode: RoleCode;
  allBranches: boolean;
  allowedBranchIds: string[];
};

export type SupplierTenantContext = {
  supplierId: string;
  userId: string;
  roleCode: RoleCode;
};
