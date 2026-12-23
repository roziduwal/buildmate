/**
 * Disambiguated role taxonomy for BuildMate (see docs/USER_ROLES_PERMISSIONS.md).
 * Note: Finance Staff is strictly split into PLATFORM_FINANCE_STAFF and SELLER_FINANCE_STAFF.
 */
export const ROLE_SCOPE = {
  PLATFORM: 'PLATFORM',
  SELLER: 'SELLER',
  SUPPLIER: 'SUPPLIER',
  CUSTOMER: 'CUSTOMER',
} as const;

export type RoleScope = (typeof ROLE_SCOPE)[keyof typeof ROLE_SCOPE];

export const ROLE_CODE = {
  // Platform Administration
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  VERIFICATION_STAFF: 'VERIFICATION_STAFF',
  PLATFORM_FINANCE_STAFF: 'PLATFORM_FINANCE_STAFF',
  SUPPORT_STAFF: 'SUPPORT_STAFF',
  PRODUCT_MODERATOR: 'PRODUCT_MODERATOR',

  // Seller Organization
  SELLER_OWNER: 'SELLER_OWNER',
  SELLER_MANAGER: 'SELLER_MANAGER',
  INVENTORY_MANAGER: 'INVENTORY_MANAGER',
  SALES_STAFF: 'SALES_STAFF',
  SELLER_FINANCE_STAFF: 'SELLER_FINANCE_STAFF',
  ORDER_MANAGER: 'ORDER_MANAGER',

  // Marketplace Customers
  INDIVIDUAL_CUSTOMER: 'INDIVIDUAL_CUSTOMER',
  BUSINESS_CUSTOMER: 'BUSINESS_CUSTOMER',
  CONTRACTOR: 'CONTRACTOR',
  PROFESSIONAL_BUYER: 'PROFESSIONAL_BUYER',

  // Suppliers
  MANUFACTURER: 'MANUFACTURER',
  WHOLESALER: 'WHOLESALER',
  DISTRIBUTOR: 'DISTRIBUTOR',
  SUPPLIER_STAFF: 'SUPPLIER_STAFF',
} as const;

export type RoleCode = (typeof ROLE_CODE)[keyof typeof ROLE_CODE];

export const SELLER_BUSINESS_TYPE = {
  RETAILER: 'RETAILER',
  WHOLESALER: 'WHOLESALER',
  DISTRIBUTOR: 'DISTRIBUTOR',
  MANUFACTURER: 'MANUFACTURER',
} as const;

export type SellerBusinessType = (typeof SELLER_BUSINESS_TYPE)[keyof typeof SELLER_BUSINESS_TYPE];

export const SELLER_ORDER_STATUS = {
  AWAITING_DELIVERY_QUOTE: 'AWAITING_DELIVERY_QUOTE',
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  PROCESSING: 'PROCESSING',
  READY_FOR_DISPATCH: 'READY_FOR_DISPATCH',
  SHIPPED: 'SHIPPED',
  OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
  DELIVERED: 'DELIVERED',
  COMPLETED: 'COMPLETED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
  RETURN_REQUESTED: 'RETURN_REQUESTED',
  RETURNED: 'RETURNED',
  REFUNDED: 'REFUNDED',
} as const;

export type SellerOrderStatus = (typeof SELLER_ORDER_STATUS)[keyof typeof SELLER_ORDER_STATUS];

export const PAYMENT_PROVIDER = {
  PAYBRIDGE: 'PAYBRIDGE',
  BANK_TRANSFER: 'BANK_TRANSFER',
  COD: 'COD',
} as const;

export type PaymentProvider = (typeof PAYMENT_PROVIDER)[keyof typeof PAYMENT_PROVIDER];

export const DEFAULT_MARKET_CONFIG = {
  countryCode: 'NP',
  currencyCode: 'NPR',
  locale: 'en-NP',
  timezone: 'Asia/Kathmandu',
  measurementSystem: 'METRIC',
  standardVatRatePercent: '13.0000',
} as const;

export const INITIAL_HARDWARE_CATEGORIES = [
  { sortOrder: 1, slug: 'hand-tools', name: 'Hand Tools' },
  { sortOrder: 2, slug: 'power-tools-and-machinery', name: 'Power Tools and Machinery' },
  { sortOrder: 3, slug: 'electrical-components', name: 'Electrical Components' },
  { sortOrder: 4, slug: 'plumbing-and-sanitary', name: 'Plumbing and Sanitary' },
  { sortOrder: 5, slug: 'construction-materials', name: 'Construction Materials' },
  { sortOrder: 6, slug: 'paints-and-coatings', name: 'Paints and Coatings' },
  { sortOrder: 7, slug: 'fasteners-and-fixings', name: 'Fasteners and Fixings' },
  {
    sortOrder: 8,
    slug: 'door-window-and-furniture-hardware',
    name: 'Door, Window and Furniture Hardware',
  },
  { sortOrder: 9, slug: 'safety-equipment', name: 'Safety Equipment' },
  { sortOrder: 10, slug: 'pumps-and-motors', name: 'Pumps and Motors' },
  { sortOrder: 11, slug: 'metals-and-fabrication-materials', name: 'Metals and Fabrication Materials' },
  { sortOrder: 12, slug: 'adhesives-and-sealants', name: 'Adhesives and Sealants' },
  { sortOrder: 13, slug: 'gardening-and-agricultural-tools', name: 'Gardening and Agricultural Tools' },
  { sortOrder: 14, slug: 'ladders-and-scaffolding', name: 'Ladders and Scaffolding' },
  { sortOrder: 15, slug: 'tiles-and-flooring', name: 'Tiles and Flooring' },
  { sortOrder: 16, slug: 'roofing-and-ceiling-materials', name: 'Roofing and Ceiling Materials' },
  { sortOrder: 17, slug: 'glass-and-aluminium-accessories', name: 'Glass and Aluminium Accessories' },
  { sortOrder: 18, slug: 'measuring-and-testing-instruments', name: 'Measuring and Testing Instruments' },
  { sortOrder: 19, slug: 'cleaning-and-maintenance-supplies', name: 'Cleaning and Maintenance Supplies' },
  { sortOrder: 20, slug: 'automotive-and-garage-tools', name: 'Automotive and Garage Tools' },
] as const;

export const API_HEADERS = {
  REQUEST_ID: 'x-request-id',
  ACTIVE_SELLER_ID: 'x-active-seller-id',
  ACTIVE_SUPPLIER_ID: 'x-active-supplier-id',
  IDEMPOTENCY_KEY: 'idempotency-key',
} as const;
