import { ROLE_CODE, ROLE_SCOPE, type RoleCode, type RoleScope } from '@buildmate/shared-constants';

export interface SeedRole {
  code: RoleCode;
  scope: RoleScope;
  name: string;
  description: string;
}

export interface SeedPermission {
  code: string;
  scope: RoleScope;
  domain: string;
  description: string;
}

export const SEED_ROLES: SeedRole[] = [
  // Platform Administration
  {
    code: ROLE_CODE.SUPER_ADMIN,
    scope: ROLE_SCOPE.PLATFORM,
    name: 'Super Admin',
    description: 'Full platform control including role management, security settings, and regional configs.',
  },
  {
    code: ROLE_CODE.ADMIN,
    scope: ROLE_SCOPE.PLATFORM,
    name: 'Admin',
    description: 'Operational administration of sellers, suppliers, catalogue, orders, disputes, and promotions.',
  },
  {
    code: ROLE_CODE.VERIFICATION_STAFF,
    scope: ROLE_SCOPE.PLATFORM,
    name: 'Verification Staff',
    description: 'Reviews seller and supplier KYB applications and private verification documents.',
  },
  {
    code: ROLE_CODE.PLATFORM_FINANCE_STAFF,
    scope: ROLE_SCOPE.PLATFORM,
    name: 'Platform Finance Staff',
    description: 'Manages payment verification, commissions, settlements, payouts, refunds, and reconciliation.',
  },
  {
    code: ROLE_CODE.SUPPORT_STAFF,
    scope: ROLE_SCOPE.PLATFORM,
    name: 'Support Staff',
    description: 'Handles customer and seller support tickets, dispute mediation, and order inquiries.',
  },
  {
    code: ROLE_CODE.PRODUCT_MODERATOR,
    scope: ROLE_SCOPE.PLATFORM,
    name: 'Product Moderator',
    description: 'Curates master catalogue, merges duplicates, approves product submissions, and moderates reviews.',
  },

  // Seller Organization
  {
    code: ROLE_CODE.SELLER_OWNER,
    scope: ROLE_SCOPE.SELLER,
    name: 'Seller Owner',
    description: 'Full authority over own seller organization, payout accounts, staff, store, POS, and finances.',
  },
  {
    code: ROLE_CODE.SELLER_MANAGER,
    scope: ROLE_SCOPE.SELLER,
    name: 'Seller Manager',
    description: 'Manages daily store/branch operations, offers, inventory, orders, RFQs, POS, and reports.',
  },
  {
    code: ROLE_CODE.INVENTORY_MANAGER,
    scope: ROLE_SCOPE.SELLER,
    name: 'Inventory Manager',
    description: 'Manages warehouses, stock receipts, transfers, adjustments, damaged stock, and GRNs.',
  },
  {
    code: ROLE_CODE.SALES_STAFF,
    scope: ROLE_SCOPE.SELLER,
    name: 'Sales Staff',
    description: 'Operates POS counter billing, customer selection, permitted discounts, and draft quotes.',
  },
  {
    code: ROLE_CODE.SELLER_FINANCE_STAFF,
    scope: ROLE_SCOPE.SELLER,
    name: 'Seller Finance Staff',
    description: 'Views seller financial statements, settlements, POS cash reports, and procurement invoices.',
  },
  {
    code: ROLE_CODE.ORDER_MANAGER,
    scope: ROLE_SCOPE.SELLER,
    name: 'Order Manager',
    description: 'Processes own seller orders, shipments, driver assignment, PoD, and return intake.',
  },

  // Marketplace Customers
  {
    code: ROLE_CODE.INDIVIDUAL_CUSTOMER,
    scope: ROLE_SCOPE.CUSTOMER,
    name: 'Individual Customer',
    description: 'Standard homeowner/DIY marketplace buyer.',
  },
  {
    code: ROLE_CODE.BUSINESS_CUSTOMER,
    scope: ROLE_SCOPE.CUSTOMER,
    name: 'Business Customer',
    description: 'Registered business buyer with PAN/VAT invoicing and bulk purchasing.',
  },
  {
    code: ROLE_CODE.CONTRACTOR,
    scope: ROLE_SCOPE.CUSTOMER,
    name: 'Contractor',
    description: 'Builder/contractor managing multi-site project lists, BOQs, and bulk RFQs.',
  },
  {
    code: ROLE_CODE.PROFESSIONAL_BUYER,
    scope: ROLE_SCOPE.CUSTOMER,
    name: 'Professional Buyer',
    description: 'Institutional/commercial buyer executing volume quotation comparisons.',
  },

  // Suppliers
  {
    code: ROLE_CODE.MANUFACTURER,
    scope: ROLE_SCOPE.SUPPLIER,
    name: 'Manufacturer',
    description: 'Upstream manufacturer publishing wholesale catalogues and fulfilling bulk POs.',
  },
  {
    code: ROLE_CODE.WHOLESALER,
    scope: ROLE_SCOPE.SUPPLIER,
    name: 'Wholesaler',
    description: 'Upstream wholesaler offering tiered bulk pricing to hardware retailers.',
  },
  {
    code: ROLE_CODE.DISTRIBUTOR,
    scope: ROLE_SCOPE.SUPPLIER,
    name: 'Distributor',
    description: 'Authorized regional distributor supplying hardware stores.',
  },
  {
    code: ROLE_CODE.SUPPLIER_STAFF,
    scope: ROLE_SCOPE.SUPPLIER,
    name: 'Supplier Staff',
    description: 'Operational supplier member handling catalogues, RFQs, POs, and invoices.',
  },
];

export const SEED_PERMISSIONS: SeedPermission[] = [
  // Auth
  { code: 'auth:session:manage_own', scope: ROLE_SCOPE.CUSTOMER, domain: 'auth', description: 'Manage own sessions' },

  // Platform Admin
  { code: 'admin:roles:manage', scope: ROLE_SCOPE.PLATFORM, domain: 'admin', description: 'Manage roles and permissions' },
  { code: 'admin:config:manage', scope: ROLE_SCOPE.PLATFORM, domain: 'admin', description: 'Manage platform/regional settings' },
  { code: 'admin:users:manage', scope: ROLE_SCOPE.PLATFORM, domain: 'admin', description: 'Manage user accounts and status' },
  { code: 'audit:log:read_all', scope: ROLE_SCOPE.PLATFORM, domain: 'audit', description: 'Read platform-wide audit logs' },
  { code: 'audit:log:read_own', scope: ROLE_SCOPE.SELLER, domain: 'audit', description: 'Read tenant audit logs' },

  // KYB
  { code: 'kyb:seller:review', scope: ROLE_SCOPE.PLATFORM, domain: 'kyb', description: 'Review/approve/reject seller applications' },
  { code: 'kyb:supplier:review', scope: ROLE_SCOPE.PLATFORM, domain: 'kyb', description: 'Review/approve/reject supplier applications' },
  { code: 'kyb:document:read_private', scope: ROLE_SCOPE.PLATFORM, domain: 'kyb', description: 'Access signed URLs for private KYB docs' },
  { code: 'kyb:application:submit', scope: ROLE_SCOPE.CUSTOMER, domain: 'kyb', description: 'Submit own seller/supplier application' },

  // Catalogue
  { code: 'catalogue:taxonomy:manage', scope: ROLE_SCOPE.PLATFORM, domain: 'catalogue', description: 'Manage categories, brands, manufacturers, attributes' },
  { code: 'catalogue:master_product:manage', scope: ROLE_SCOPE.PLATFORM, domain: 'catalogue', description: 'Create/edit/merge approved master products' },
  { code: 'catalogue:submission:review', scope: ROLE_SCOPE.PLATFORM, domain: 'catalogue', description: 'Moderate seller product submissions' },
  { code: 'catalogue:submission:create', scope: ROLE_SCOPE.SELLER, domain: 'catalogue', description: 'Submit new product or edit requests' },

  // Seller Store, Branches, Staff
  { code: 'seller:store:update', scope: ROLE_SCOPE.SELLER, domain: 'seller', description: 'Update own storefront profile and policies' },
  { code: 'seller:branch:manage', scope: ROLE_SCOPE.SELLER, domain: 'seller', description: 'Create/update own branches and warehouses' },
  { code: 'seller:staff:manage', scope: ROLE_SCOPE.SELLER, domain: 'seller', description: 'Invite and manage seller staff members' },
  { code: 'seller:payout_account:manage', scope: ROLE_SCOPE.SELLER, domain: 'seller', description: 'Manage bank/payout accounts' },
  { code: 'seller:payout_account:read_masked', scope: ROLE_SCOPE.SELLER, domain: 'seller', description: 'View masked payout account details' },

  // Offers
  { code: 'offer:seller_offer:manage', scope: ROLE_SCOPE.SELLER, domain: 'offer', description: 'Create/update/pause own product offers and price tiers' },
  { code: 'offer:seller_offer:read', scope: ROLE_SCOPE.SELLER, domain: 'offer', description: 'Read own product offers' },

  // Inventory
  { code: 'inventory:stock:read', scope: ROLE_SCOPE.SELLER, domain: 'inventory', description: 'Read warehouse inventory balances and movements' },
  { code: 'inventory:stock:adjust', scope: ROLE_SCOPE.SELLER, domain: 'inventory', description: 'Receive, adjust, and write off stock' },
  { code: 'inventory:transfer:manage', scope: ROLE_SCOPE.SELLER, domain: 'inventory', description: 'Create and receive inter-warehouse transfers' },
  { code: 'inventory:cost:read', scope: ROLE_SCOPE.SELLER, domain: 'inventory', description: 'View stock unit cost and valuation' },

  // Orders & Delivery
  { code: 'order:seller_order:read', scope: ROLE_SCOPE.SELLER, domain: 'order', description: 'Read own seller orders' },
  { code: 'order:seller_order:update_status', scope: ROLE_SCOPE.SELLER, domain: 'order', description: 'Transition own seller order lifecycle states' },
  { code: 'order:delivery:manage', scope: ROLE_SCOPE.SELLER, domain: 'order', description: 'Manage delivery zones, shipments, and PoD' },
  { code: 'order:customer:manage_own', scope: ROLE_SCOPE.CUSTOMER, domain: 'order', description: 'Checkout, track, cancel, and request returns on own orders' },
  { code: 'order:platform:read_all', scope: ROLE_SCOPE.PLATFORM, domain: 'order', description: 'Read orders across platform for operations/support' },

  // POS
  { code: 'pos:shift:open_close', scope: ROLE_SCOPE.SELLER, domain: 'pos', description: 'Open and close POS register shifts' },
  { code: 'pos:sale:create', scope: ROLE_SCOPE.SELLER, domain: 'pos', description: 'Create POS counter sales and print receipts' },
  { code: 'pos:return:process', scope: ROLE_SCOPE.SELLER, domain: 'pos', description: 'Process POS returns and refunds' },
  { code: 'pos:discount:override', scope: ROLE_SCOPE.SELLER, domain: 'pos', description: 'Approve above-threshold POS discounts' },
  { code: 'pos:report:read', scope: ROLE_SCOPE.SELLER, domain: 'pos', description: 'Read POS shift and staff sales reports' },

  // Quotations / RFQ
  { code: 'rfq:request:create', scope: ROLE_SCOPE.CUSTOMER, domain: 'rfq', description: 'Create and manage own RFQs and accept bids' },
  { code: 'rfq:quote:submit', scope: ROLE_SCOPE.SELLER, domain: 'rfq', description: 'Submit and revise seller quotations for invited RFQs' },
  { code: 'rfq:quote:draft', scope: ROLE_SCOPE.SELLER, domain: 'rfq', description: 'Draft quotation responses' },
  { code: 'supplier:rfq:respond', scope: ROLE_SCOPE.SUPPLIER, domain: 'rfq', description: 'Respond to retailer procurement RFQs' },

  // Procurement & Supplier
  { code: 'procurement:pr:manage', scope: ROLE_SCOPE.SELLER, domain: 'procurement', description: 'Create and manage purchase requests' },
  { code: 'procurement:po:manage', scope: ROLE_SCOPE.SELLER, domain: 'procurement', description: 'Issue and manage purchase orders' },
  { code: 'procurement:grn:receive', scope: ROLE_SCOPE.SELLER, domain: 'procurement', description: 'Record goods received notes (GRN)' },
  { code: 'procurement:invoice:manage', scope: ROLE_SCOPE.SELLER, domain: 'procurement', description: 'Manage purchase invoices and supplier payments' },
  { code: 'supplier:catalogue:manage', scope: ROLE_SCOPE.SUPPLIER, domain: 'supplier', description: 'Manage wholesale catalogue and tiered pricing' },
  { code: 'supplier:order:manage', scope: ROLE_SCOPE.SUPPLIER, domain: 'supplier', description: 'Fulfill retailer purchase orders and submit invoices' },
  { code: 'supplier:staff:manage', scope: ROLE_SCOPE.SUPPLIER, domain: 'supplier', description: 'Manage supplier organization staff' },

  // Finance
  { code: 'finance:payment:verify', scope: ROLE_SCOPE.PLATFORM, domain: 'finance', description: 'Verify payments and bank transfers' },
  { code: 'finance:commission:manage', scope: ROLE_SCOPE.PLATFORM, domain: 'finance', description: 'Manage commission rules and tiers' },
  { code: 'finance:settlement:approve', scope: ROLE_SCOPE.PLATFORM, domain: 'finance', description: 'Approve and execute seller settlements/payouts' },
  { code: 'finance:refund:execute', scope: ROLE_SCOPE.PLATFORM, domain: 'finance', description: 'Execute payment refunds' },
  { code: 'finance:statement:read_own', scope: ROLE_SCOPE.SELLER, domain: 'finance', description: 'Read own seller statements, commissions, and payouts' },

  // Trust: Reviews & Disputes
  { code: 'review:item:create', scope: ROLE_SCOPE.CUSTOMER, domain: 'review', description: 'Submit verified-purchase reviews' },
  { code: 'review:item:moderate', scope: ROLE_SCOPE.PLATFORM, domain: 'review', description: 'Moderate product and seller reviews' },
  { code: 'dispute:case:open', scope: ROLE_SCOPE.CUSTOMER, domain: 'dispute', description: 'Open and respond to own disputes' },
  { code: 'dispute:case:respond', scope: ROLE_SCOPE.SELLER, domain: 'dispute', description: 'Respond to own seller disputes' },
  { code: 'dispute:case:resolve', scope: ROLE_SCOPE.PLATFORM, domain: 'dispute', description: 'Mediate and resolve disputes' },

  // Smart tools
  { code: 'project:boq:manage_own', scope: ROLE_SCOPE.CUSTOMER, domain: 'project', description: 'Manage own project shopping lists and budgets' },
];

const ALL_PLATFORM_PERMISSIONS = SEED_PERMISSIONS.map((p) => p.code);

const CUSTOMER_BASE_PERMISSIONS = [
  'auth:session:manage_own',
  'kyb:application:submit',
  'order:customer:manage_own',
  'rfq:request:create',
  'review:item:create',
  'dispute:case:open',
  'project:boq:manage_own',
];

const SUPPLIER_OWNER_PERMISSIONS = [
  'supplier:catalogue:manage',
  'supplier:rfq:respond',
  'supplier:order:manage',
  'supplier:staff:manage',
];

export const SEED_ROLE_PERMISSIONS: Record<RoleCode, string[]> = {
  // Platform
  [ROLE_CODE.SUPER_ADMIN]: ALL_PLATFORM_PERMISSIONS,
  [ROLE_CODE.ADMIN]: ALL_PLATFORM_PERMISSIONS.filter(
    (code) => code !== 'admin:roles:manage' && code !== 'admin:config:manage',
  ),
  [ROLE_CODE.VERIFICATION_STAFF]: [
    'kyb:seller:review',
    'kyb:supplier:review',
    'kyb:document:read_private',
  ],
  [ROLE_CODE.PLATFORM_FINANCE_STAFF]: [
    'finance:payment:verify',
    'finance:commission:manage',
    'finance:settlement:approve',
    'finance:refund:execute',
    'order:platform:read_all',
    'audit:log:read_all',
  ],
  [ROLE_CODE.SUPPORT_STAFF]: [
    'order:platform:read_all',
    'dispute:case:resolve',
    'review:item:moderate',
  ],
  [ROLE_CODE.PRODUCT_MODERATOR]: [
    'catalogue:taxonomy:manage',
    'catalogue:master_product:manage',
    'catalogue:submission:review',
    'review:item:moderate',
  ],

  // Seller
  [ROLE_CODE.SELLER_OWNER]: [
    'audit:log:read_own',
    'catalogue:submission:create',
    'seller:store:update',
    'seller:branch:manage',
    'seller:staff:manage',
    'seller:payout_account:manage',
    'seller:payout_account:read_masked',
    'offer:seller_offer:manage',
    'offer:seller_offer:read',
    'inventory:stock:read',
    'inventory:stock:adjust',
    'inventory:transfer:manage',
    'inventory:cost:read',
    'order:seller_order:read',
    'order:seller_order:update_status',
    'order:delivery:manage',
    'pos:shift:open_close',
    'pos:sale:create',
    'pos:return:process',
    'pos:discount:override',
    'pos:report:read',
    'rfq:quote:submit',
    'rfq:quote:draft',
    'procurement:pr:manage',
    'procurement:po:manage',
    'procurement:grn:receive',
    'procurement:invoice:manage',
    'finance:statement:read_own',
    'dispute:case:respond',
  ],
  [ROLE_CODE.SELLER_MANAGER]: [
    'catalogue:submission:create',
    'seller:store:update',
    'seller:branch:manage',
    'offer:seller_offer:manage',
    'offer:seller_offer:read',
    'inventory:stock:read',
    'inventory:stock:adjust',
    'inventory:transfer:manage',
    'inventory:cost:read',
    'order:seller_order:read',
    'order:seller_order:update_status',
    'order:delivery:manage',
    'pos:shift:open_close',
    'pos:sale:create',
    'pos:return:process',
    'pos:discount:override',
    'pos:report:read',
    'rfq:quote:submit',
    'rfq:quote:draft',
    'procurement:pr:manage',
    'procurement:po:manage',
    'procurement:grn:receive',
    'dispute:case:respond',
  ],
  [ROLE_CODE.INVENTORY_MANAGER]: [
    'offer:seller_offer:read',
    'inventory:stock:read',
    'inventory:stock:adjust',
    'inventory:transfer:manage',
    'inventory:cost:read',
    'order:seller_order:read',
    'procurement:pr:manage',
    'procurement:grn:receive',
  ],
  [ROLE_CODE.SALES_STAFF]: [
    'offer:seller_offer:read',
    'inventory:stock:read',
    'pos:shift:open_close',
    'pos:sale:create',
    'rfq:quote:draft',
  ],
  [ROLE_CODE.SELLER_FINANCE_STAFF]: [
    'audit:log:read_own',
    'seller:payout_account:read_masked',
    'offer:seller_offer:read',
    'inventory:cost:read',
    'order:seller_order:read',
    'pos:report:read',
    'procurement:invoice:manage',
    'finance:statement:read_own',
  ],
  [ROLE_CODE.ORDER_MANAGER]: [
    'offer:seller_offer:read',
    'inventory:stock:read',
    'order:seller_order:read',
    'order:seller_order:update_status',
    'order:delivery:manage',
    'dispute:case:respond',
  ],

  // Customers
  [ROLE_CODE.INDIVIDUAL_CUSTOMER]: CUSTOMER_BASE_PERMISSIONS,
  [ROLE_CODE.BUSINESS_CUSTOMER]: CUSTOMER_BASE_PERMISSIONS,
  [ROLE_CODE.CONTRACTOR]: CUSTOMER_BASE_PERMISSIONS,
  [ROLE_CODE.PROFESSIONAL_BUYER]: CUSTOMER_BASE_PERMISSIONS,

  // Suppliers
  [ROLE_CODE.MANUFACTURER]: SUPPLIER_OWNER_PERMISSIONS,
  [ROLE_CODE.WHOLESALER]: SUPPLIER_OWNER_PERMISSIONS,
  [ROLE_CODE.DISTRIBUTOR]: SUPPLIER_OWNER_PERMISSIONS,
  [ROLE_CODE.SUPPLIER_STAFF]: [
    'supplier:catalogue:manage',
    'supplier:rfq:respond',
    'supplier:order:manage',
  ],
};
