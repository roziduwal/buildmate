import { z } from 'zod';
import {
  countryCodeSchema,
  currencyCodeSchema,
  decimalStringSchema,
  emailSchema,
  positiveDecimalStringSchema,
  slugSchema,
  uuidSchema,
} from './primitives.js';

// --- KYB / Sellers / Suppliers (Phase 4) ---
export const businessTypeSchema = z.enum([
  'RETAILER',
  'WHOLESALER',
  'DISTRIBUTOR',
  'MANUFACTURER',
]);

export const taxRegistrationTypeSchema = z.enum(['PAN_ONLY', 'VAT_REGISTERED']);

export const createSellerApplicationSchema = z
  .object({
    legalName: z.string().trim().min(2).max(200),
    tradeName: z.string().trim().min(2).max(200).optional(),
    businessType: businessTypeSchema,
    countryCode: countryCodeSchema.default('NP'),
    registrationNumber: z.string().trim().min(2).max(100).optional(),
    panNumber: z.string().trim().min(4).max(64),
    vatNumber: z.string().trim().min(4).max(64).optional(),
    taxRegistrationType: taxRegistrationTypeSchema.default('PAN_ONLY'),
    contactEmail: emailSchema,
    contactPhone: z.string().trim().min(7).max(32),
    storeName: z.string().trim().min(2).max(160),
    storeSlug: slugSchema.optional(),
    alsoSupplier: z.boolean().default(false),
  })
  .strict();

export const reviewKybSchema = z
  .object({
    decision: z.enum(['UNDER_REVIEW', 'INFO_REQUESTED', 'APPROVED', 'REJECTED', 'SUSPENDED', 'REACTIVATED']),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export const updateStoreSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(2000).optional(),
    contactPhone: z.string().trim().max(32).optional(),
    contactEmail: emailSchema.optional(),
    isPublic: z.boolean().optional(),
  })
  .strict();

export const addressInputSchema = z
  .object({
    countryCode: countryCodeSchema.default('NP'),
    adminLevel1: z.string().trim().min(1).max(100),
    adminLevel2: z.string().trim().min(1).max(100),
    adminLevel3: z.string().trim().min(1).max(120),
    adminLevel4: z.string().trim().max(40).optional(),
    street: z.string().trim().min(2).max(255),
    landmark: z.string().trim().max(255).optional(),
    postalCode: z.string().trim().max(24).optional(),
    contactName: z.string().trim().max(120).optional(),
    contactPhone: z.string().trim().max(32).optional(),
  })
  .strict();

export const createBranchSchema = z
  .object({
    code: z.string().trim().min(2).max(40),
    name: z.string().trim().min(2).max(160),
    phone: z.string().trim().max(32).optional(),
    pickupEnabled: z.boolean().default(true),
    posEnabled: z.boolean().default(true),
    address: addressInputSchema,
  })
  .strict();

export const createWarehouseSchema = z
  .object({
    code: z.string().trim().min(2).max(40),
    name: z.string().trim().min(2).max(160),
    branchId: uuidSchema.optional(),
    isSellableOnline: z.boolean().default(true),
    isDefault: z.boolean().default(false),
    address: addressInputSchema,
  })
  .strict();

export const createPayoutAccountSchema = z
  .object({
    bankName: z.string().trim().min(2).max(120),
    accountHolderName: z.string().trim().min(2).max(160),
    accountNumber: z.string().trim().min(6).max(40),
    branchName: z.string().trim().max(120).optional(),
    routingOrSwiftCode: z.string().trim().max(40).optional(),
    isPrimary: z.boolean().default(true),
  })
  .strict();

// --- Master Catalogue & Offers (Phases 5 & 6) ---
export const createCategorySchema = z
  .object({
    parentId: uuidSchema.optional(),
    slug: slugSchema,
    name: z.string().trim().min(2).max(140),
    description: z.string().trim().max(1000).optional(),
    sortOrder: z.number().int().min(0).default(0),
  })
  .strict();

export const createBrandSchema = z
  .object({
    slug: slugSchema,
    name: z.string().trim().min(2).max(140),
    website: z.string().url().optional(),
    isVerified: z.boolean().default(false),
  })
  .strict();

export const createMasterProductSchema = z
  .object({
    categoryId: uuidSchema,
    brandId: uuidSchema.optional(),
    manufacturerId: uuidSchema.optional(),
    name: z.string().trim().min(2).max(240),
    slug: slugSchema.optional(),
    modelNumber: z.string().trim().max(120).optional(),
    gtin: z.string().trim().max(32).optional(),
    isUnbrandedCommodity: z.boolean().default(false),
    baseUnitCode: z.string().trim().min(1).max(24),
    description: z.string().trim().min(5).max(5000),
    warrantySummary: z.string().trim().max(255).optional(),
    images: z
      .array(
        z.object({
          url: z.string().trim().url('Image URL must be a valid URL').max(512),
          altText: z.string().trim().max(255).optional(),
          isPrimary: z.boolean().optional(),
        }),
      )
      .max(10)
      .default([]),
    variants: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(240),
          gtin: z.string().trim().max(32).optional(),
          barcode: z.string().trim().max(64).optional(),
          attributesJson: z.record(z.string(), z.unknown()).default({}),
          weightKg: decimalStringSchema.optional(),
        }),
      )
      .min(1)
      .max(50),
    attributes: z
      .array(
        z.object({
          attributeCode: z.string().trim().min(1).max(80),
          valueText: z.string().trim().max(255).optional(),
          valueNumber: decimalStringSchema.optional(),
          valueBool: z.boolean().optional(),
          unitCode: z.string().trim().max(24).optional(),
        }),
      )
      .default([]),
  })
  .strict();

export const createOfferSchema = z
  .object({
    masterProductId: uuidSchema,
    variantId: uuidSchema,
    sellerSku: z.string().trim().min(2).max(80),
    currencyCode: currencyCodeSchema.default('NPR'),
    unitPrice: positiveDecimalStringSchema,
    compareAtPrice: positiveDecimalStringSchema.optional(),
    sellingUnitCode: z.string().trim().min(1).max(24),
    conversionFactorToBase: positiveDecimalStringSchema.default('1'),
    moq: positiveDecimalStringSchema.default('1'),
    maxOrderQty: positiveDecimalStringSchema.optional(),
    condition: z.enum(['NEW', 'REFURBISHED', 'OPEN_BOX']).default('NEW'),
    packagingInfo: z.string().trim().max(255).optional(),
    sellerWarranty: z.string().trim().max(255).optional(),
    leadTimeDays: z.number().int().min(0).max(180).default(1),
    requiresCustomDeliveryQuote: z.boolean().default(false),
    taxRuleCode: z.string().trim().max(64).optional(),
    warehouseIds: z.array(uuidSchema).min(1).max(20).optional(),
    priceTiers: z
      .array(
        z.object({
          minQty: positiveDecimalStringSchema,
          maxQty: positiveDecimalStringSchema.optional(),
          unitPrice: positiveDecimalStringSchema,
        }),
      )
      .optional(),
  })
  .strict();

export const updateOfferSchema = z
  .object({
    unitPrice: positiveDecimalStringSchema.optional(),
    compareAtPrice: positiveDecimalStringSchema.nullable().optional(),
    moq: positiveDecimalStringSchema.optional(),
    maxOrderQty: positiveDecimalStringSchema.nullable().optional(),
    packagingInfo: z.string().trim().max(255).optional(),
    sellerWarranty: z.string().trim().max(255).optional(),
    leadTimeDays: z.number().int().min(0).max(180).optional(),
    requiresCustomDeliveryQuote: z.boolean().optional(),
    status: z.enum(['DRAFT', 'ACTIVE', 'PAUSED', 'OUT_OF_STOCK', 'ARCHIVED']).optional(),
  })
  .strict();

// --- Inventory (Phase 10) ---
export const stockAdjustSchema = z
  .object({
    warehouseId: uuidSchema,
    variantId: uuidSchema,
    movementType: z.enum(['OPENING_STOCK', 'PURCHASE_RECEIPT', 'ADJUSTMENT', 'DAMAGE']),
    qtyDeltaBase: z.string().trim().regex(/^-?\d{1,14}(\.\d{1,4})?$/),
    unitCost: decimalStringSchema.optional(),
    reorderPoint: decimalStringSchema.optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export const createStockTransferSchema = z
  .object({
    sourceWarehouseId: uuidSchema,
    destWarehouseId: uuidSchema,
    notes: z.string().trim().max(500).optional(),
    items: z.array(z.object({ variantId: uuidSchema, qtyBase: positiveDecimalStringSchema })).min(1),
  })
  .strict();

// --- Cart & Checkout (Phase 8) ---
export const addCartItemSchema = z
  .object({
    sellerOfferId: uuidSchema,
    qtySellingUnit: positiveDecimalStringSchema,
  })
  .strict();

export const checkoutSchema = z
  .object({
    paymentProvider: z.enum(['PAYBRIDGE', 'BANK_TRANSFER', 'COD']),
    deliveryMethod: z.enum(['SELLER_DELIVERY', 'STORE_PICKUP', 'CUSTOM_FREIGHT']).default('SELLER_DELIVERY'),
    shippingAddress: addressInputSchema,
    promoCode: z.string().trim().max(64).optional(),
  })
  .strict();

// --- Orders (Phase 9) ---
export const orderTransitionSchema = z
  .object({
    toStatus: z.enum([
      'CONFIRMED',
      'PROCESSING',
      'READY_FOR_DISPATCH',
      'SHIPPED',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
      'COMPLETED',
      'REJECTED',
      'CANCELLED',
      'RETURN_REQUESTED',
      'RETURNED',
      'REFUNDED',
    ]),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

// --- POS (Phase 11) ---
export const createPosSaleSchema = z
  .object({
    shiftId: uuidSchema,
    customerName: z.string().trim().max(160).optional(),
    customerPhone: z.string().trim().max(32).optional(),
    discountTotal: decimalStringSchema.default('0'),
    items: z
      .array(
        z.object({
          variantId: uuidSchema,
          qtyBase: positiveDecimalStringSchema,
          unitPrice: positiveDecimalStringSchema,
        }),
      )
      .min(1),
    payments: z
      .array(
        z.object({
          method: z.enum(['CASH', 'CARD', 'QR', 'WALLET']),
          amount: positiveDecimalStringSchema,
          reference: z.string().trim().max(120).optional(),
        }),
      )
      .min(1),
  })
  .strict();

// --- RFQ / Quotations (Phase 12) ---
export const createRfqSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    notes: z.string().trim().max(2000).optional(),
    deliverySite: z.string().trim().max(255).optional(),
    neededBy: z.string().datetime().optional(),
    expiresAt: z.string().datetime().optional(),
    invitedSellerIds: z.array(uuidSchema).min(1).max(20),
    items: z
      .array(
        z.object({
          masterProductId: uuidSchema.optional(),
          variantId: uuidSchema.optional(),
          description: z.string().trim().min(2).max(255),
          qty: positiveDecimalStringSchema,
          unitCode: z.string().trim().min(1).max(24),
        }),
      )
      .min(1),
  })
  .strict();

export const submitQuoteSchema = z
  .object({
    deliveryFee: decimalStringSchema.default('0'),
    taxTotal: decimalStringSchema.default('0'),
    validUntil: z.string().datetime(),
    paymentTerms: z.string().trim().max(255).optional(),
    notes: z.string().trim().max(2000).optional(),
    items: z
      .array(
        z.object({
          offerId: uuidSchema.optional(),
          description: z.string().trim().min(2).max(255),
          qty: positiveDecimalStringSchema,
          unitCode: z.string().trim().min(1).max(24),
          unitPrice: positiveDecimalStringSchema,
        }),
      )
      .min(1),
  })
  .strict();

// --- Reviews, Disputes & Projects (Phases 15 & 16) ---
export const createReviewSchema = z
  .object({
    orderItemId: uuidSchema,
    productRating: z.number().int().min(1).max(5),
    sellerRating: z.number().int().min(1).max(5),
    title: z.string().trim().max(160).optional(),
    comment: z.string().trim().max(2000).optional(),
  })
  .strict();

export const createDisputeSchema = z
  .object({
    sellerOrderId: uuidSchema,
    reason: z.enum([
      'MISSING_ITEM',
      'DAMAGED',
      'WRONG_ITEM',
      'COUNTERFEIT',
      'NON_DELIVERY',
      'LATE_DELIVERY',
      'SELLER_CLAIM',
      'OTHER',
    ]),
    description: z.string().trim().min(10).max(3000),
  })
  .strict();

export const resolveDisputeSchema = z
  .object({
    resolution: z.enum(['FULL_REFUND', 'PARTIAL_REFUND', 'REPLACEMENT', 'DISMISS_RELEASE_TO_SELLER']),
    refundAmount: decimalStringSchema.optional(),
    resolutionNote: z.string().trim().min(5).max(2000),
  })
  .strict();

export const createProjectSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    location: z.string().trim().max(200).optional(),
    budgetTarget: decimalStringSchema.optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();
