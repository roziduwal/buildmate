# BuildMate — Database Design Blueprint

**Version:** 0.1.0 (Phase 0 Draft)
**Database:** PostgreSQL 18.6+
**ORM:** Prisma ORM 7 (`prisma-client` generator + `@prisma/adapter-pg`)
**Last Updated:** 2026-12-22

---

## 1. Schema Conventions & Global Rules

| Convention | Rule |
| :--- | :--- |
| **Primary Keys** | UUID v7 (application-generated or DB-side time-ordered UUID) stored as `@db.Uuid` for B-tree index locality, non-guessability, and safe public references. Human-readable codes (`BM-ORD-2026-000123`, `BM-RFQ-00045`) are separate `UNIQUE` columns. |
| **Monetary Values** | `@db.Decimal(18, 4)` everywhere (**never `Float`/`Double`**). Always paired with `currencyCode` (`CHAR(3)` ISO 4217). Rounding to display precision (2 decimals for NPR) happens explicitly at invoice/gateway boundaries. |
| **Quantities / Stock** | `@db.Decimal(18, 4)` to support fractional hardware units (`2.5 kg` nails, `12.75 m` cable, `3.5 cu.ft` sand). |
| **Timestamps** | `createdAt` / `updatedAt` in UTC (`@db.Timestamptz(3)`). Display conversion uses regional/store timezone (`Asia/Kathmandu` default). |
| **Soft Delete** | `deletedAt Timestamptz?` on user-facing/catalogue entities (`MasterProduct`, `SellerOffer`, `Branch`, `Warehouse`, `Store`, `User`). **Never** soft-delete or mutate financial/audit/ledger tables (`PaymentTransaction`, `StockMovement`, `OrderStatusHistory`, `SettlementLine`, `AuditLog`). |
| **Tenant Keys** | Every seller-owned table explicitly carries `sellerId` (even when reachable through `branchId`/`warehouseId`/`orderId`) to enable simple indexed isolation queries and optional PostgreSQL RLS. |
| **Enums** | Use Prisma/PG enums for stable lifecycle states; use database lookup tables for extensible business data (countries, currencies, units, categories, payment methods, attributes). |
| **Snapshots** | Transactional tables (`OrderItem`, `QuotationItem`, `PurchaseOrderItem`, `InvoiceLine`, `PosSaleItem`) snapshot name, SKU, unit, price, tax rate, FX rate, and commission rule at transaction time. |
| **Naming** | Prisma models in `PascalCase`, fields in `camelCase`, mapped to PostgreSQL `snake_case` tables/columns via `@@map` / `@map`. |

---

## 2. Domain Architecture Overview (Entity Relationship Diagram)

```mermaid
erDiagram
    User ||--o{ Session : has
    User ||--o{ UserRole : assigned
    Role ||--o{ RolePermission : grants
    Permission ||--o{ RolePermission : included
    User ||--o| CustomerProfile : has
    User ||--o{ SellerMember : belongs_to
    User ||--o{ SupplierMember : belongs_to

    Organization ||--o| Seller : sells_as
    Organization ||--o| Supplier : supplies_as
    Seller ||--o{ SellerMember : employs
    Seller ||--o| Store : operates
    Seller ||--o{ Branch : owns
    Seller ||--o{ Warehouse : manages
    Seller ||--o{ SellerVerification : undergoes

    Category ||--o{ Category : parent_child
    Category ||--o{ CategoryAttribute : defines
    ProductAttribute ||--o{ CategoryAttribute : attached
    Brand ||--o{ MasterProduct : brands
    Manufacturer ||--o{ MasterProduct : makes
    Category ||--o{ MasterProduct : classifies
    MasterProduct ||--o{ ProductVariant : has
    MasterProduct ||--o{ ProductAttributeValue : specifies
    MasterProduct ||--o{ SellerOffer : offered_by

    Seller ||--o{ SellerOffer : lists
    SellerOffer ||--o{ OfferPriceTier : discounts
    Warehouse ||--o{ InventoryBalance : holds
    ProductVariant ||--o{ InventoryBalance : stocked_as
    InventoryBalance ||--o{ StockMovement : ledger

    Cart ||--o{ CartItem : contains
    SellerOffer ||--o{ CartItem : referenced
    User ||--o{ Purchase : places
    Purchase ||--o{ SellerOrder : splits_into
    Seller ||--o{ SellerOrder : fulfills
    SellerOrder ||--o{ OrderItem : includes
    SellerOrder ||--o{ OrderStatusHistory : tracks
    SellerOrder ||--o{ Shipment : dispatches

    Purchase ||--o{ Payment : paid_via
    Payment ||--o{ PaymentTransaction : attempts
    Payment ||--o{ Refund : refunds
    SellerOrder ||--o{ CommissionRecord : incurs
    Seller ||--o{ Settlement : receives
    Settlement ||--o{ SettlementLine : itemizes

    QuotationRequest ||--o{ Quotation : solicits
    Quotation ||--o{ QuotationItem : quotes
    Seller ||--o{ PurchaseOrder : buys_via
    Supplier ||--o{ PurchaseOrder : fulfills_po
    PurchaseOrder ||--o{ GoodsReceipt : receives

    Branch ||--o{ PosRegister : hosts
    PosRegister ||--o{ PosShift : opens
    PosShift ||--o{ PosSale : records
    PosSale ||--o{ PosSaleItem : sells
```

---

## 3. Domain-by-Domain Entity Catalog

### 3.1 Identity, Auth & RBAC
| Table / Model | Purpose | Key Columns / Constraints |
| :--- | :--- | :--- |
| `User` | Core login identity | `id`, `email UNIQUE`, `phone UNIQUE?`, `passwordHash`, `status`, `emailVerifiedAt`, `phoneVerifiedAt`, `preferredLocale`, `preferredCurrency`, `deletedAt` |
| `Session` | Server-side refresh sessions | `id`, `userId FK`, `refreshTokenHash UNIQUE`, `familyId` (reuse detection), `deviceInfo`, `ipAddress`, `expiresAt`, `revokedAt` |
| `VerificationToken` | Email verify / password reset | `id`, `userId FK`, `purpose`, `tokenHash UNIQUE`, `expiresAt`, `usedAt` |
| `Role` | Platform / Seller / Supplier / Customer roles | `id`, `code UNIQUE`, `scope` (`PLATFORM`/`SELLER`/`SUPPLIER`/`CUSTOMER`), `name`, `isSystem` |
| `Permission` | Fine-grained action codes | `id`, `code UNIQUE` (`domain:resource:action`), `scope`, `description` |
| `RolePermission` | M:N mapping | Composite PK `(roleId, permissionId)` |
| `UserRole` | Platform/Customer global roles | `id`, `userId FK`, `roleId FK`, `UNIQUE(userId, roleId)` |
| `CustomerProfile` | Individual/Contractor/B2B buyer details | `id`, `userId FK UNIQUE`, `customerType`, `defaultAddressId`, `taxNumber` |
| `BusinessProfile` | Corporate buyer company metadata | `id`, `customerProfileId FK UNIQUE`, `companyName`, `panVatNumber`, `registrationNo`, `creditRefNote` |
| `Address` | Country-aware addresses (users, stores, delivery) | `id`, `ownerType`, `ownerId`, `countryCode`, `adminLevel1..4` (Province/District/Municipality/Ward), `street`, `postalCode`, `lat`, `lng`, `contactName`, `contactPhone` |

### 3.2 Organizations, Sellers, Stores, Branches & Suppliers
| Table / Model | Purpose | Key Columns / Constraints |
| :--- | :--- | :--- |
| `Organization` | Shared legal entity *(pending `OQ-01`)* | `id`, `legalName`, `businessType`, `countryCode`, `registrationNumber`, `panNumber`, `vatNumber`, `taxRegistrationType` (`PAN_ONLY`/`VAT_REGISTERED`), `canSell`, `canSupply` |
| `Seller` | Marketplace vendor tenant root | `id`, `organizationId FK UNIQUE`, `sellerCode UNIQUE`, `businessType`, `status` (`PENDING`/`APPROVED`/`SUSPENDED`), `ratingAvg`, `ratingCount`, `commissionOverrideId?`, `subscriptionPlanId?`, `deletedAt` |
| `SellerVerification` | KYB review history | `id`, `sellerId FK`, `status`, `reviewerId? FK`, `notes`, `submittedAt`, `reviewedAt` |
| `VerificationDocument` | Private KYB attachments | `id`, `organizationId FK`, `docType`, `storageKey` (private bucket), `mimeType`, `sizeBytes`, `checksumSha256`, `status`, `expiresAt?` |
| `PayoutAccount` | Encrypted bank/wallet payout details | `id`, `sellerId FK`, `bankName`, `accountName`, `accountNumberEncrypted`, `accountLast4`, `branchName`, `swiftOrCode?`, `isPrimary`, `verifiedAt?` |
| `SellerMember` | Tenant-scoped staff + branch scope | `id`, `sellerId FK`, `userId FK`, `roleId FK`, `allBranches Bool`, `status`, `UNIQUE(sellerId, userId)` |
| `SellerMemberBranch` | Branch restriction for staff | Composite PK `(sellerMemberId, branchId)` |
| `Store` | Public storefront config | `id`, `sellerId FK UNIQUE`, `slug UNIQUE`, `name`, `logoUrl`, `bannerUrl`, `description`, `operatingHoursJson`, `policiesJson`, `isPublic` |
| `Branch` | Physical hardware shop | `id`, `sellerId FK`, `code`, `name`, `addressId FK`, `phone`, `operatingHoursJson`, `pickupEnabled`, `posEnabled`, `isActive`, `UNIQUE(sellerId, code)` |
| `Warehouse` | Stock storage / godown | `id`, `sellerId FK`, `branchId? FK`, `code`, `name`, `addressId FK`, `isSellableOnline`, `isDefault`, `UNIQUE(sellerId, code)` |
| `Supplier` | Upstream wholesale supplier | `id`, `organizationId FK UNIQUE`, `supplierCode UNIQUE`, `status`, `leadTimeDays`, `ratingAvg` |
| `SupplierMember` | Supplier staff tenant binding | `id`, `supplierId FK`, `userId FK`, `roleId FK`, `status`, `UNIQUE(supplierId, userId)` |

### 3.3 Internationalization & Reference Data
| Table / Model | Purpose | Key Columns / Constraints |
| :--- | :--- | :--- |
| `CountryConfig` | Regional settings | `code CHAR(2) PK`, `name`, `defaultCurrencyCode`, `defaultLocale`, `measurementSystem`, `addressSchemaJson`, `phoneRegex`, `isActive` |
| `Currency` | ISO currencies | `code CHAR(3) PK`, `symbol`, `minorUnitDigits`, `isActive` |
| `ExchangeRate` | Timestamped FX rates | `id`, `baseCurrency`, `quoteCurrency`, `rate Decimal(18,8)`, `effectiveAt`, `source` |
| `TaxRule` | Regional/category tax config | `id`, `countryCode FK`, `name` (e.g. `NP_VAT_13`), `ratePercent Decimal(7,4)`, `appliesToCategoryId?`, `isActive` |
| `UnitOfMeasure` | Units & conversions | `code PK` (`PIECE`,`KG`,`G`,`METER`,`FEET`,`INCH`,`BAG`,`BOX`,`LITRE`,`SQFT`,`SQM`,`CUFT`,`BUNDLE`), `dimension`, `toCanonicalFactor Decimal(18,6)`, `system` |

### 3.4 Shared Master Catalogue & Attributes
| Table / Model | Purpose | Key Columns / Constraints |
| :--- | :--- | :--- |
| `Category` | Hierarchical taxonomy | `id`, `parentId? FK`, `slug UNIQUE`, `name`, `imageUrl`, `sortOrder`, `level`, `path` (materialized path e.g. `/electrical/switches`), `isActive` |
| `Brand` | Product brands | `id`, `slug UNIQUE`, `name`, `logoUrl`, `isVerified`, `isActive` |
| `Manufacturer` | Manufacturers | `id`, `slug UNIQUE`, `name`, `countryCode`, `website`, `isActive` |
| `ProductAttribute` | Typed spec definition | `id`, `code UNIQUE`, `name`, `dataType`, `unitDimension?`, `allowedUnitsJson?`, `isFilterable`, `isSearchable` |
| `CategoryAttribute` | Category-to-attribute binding | `(categoryId, attributeId) PK`, `isRequired`, `isVariantAxis`, `sortOrder`, `optionsJson?` |
| `MasterProduct` | Canonical standardized product | `id`, `productCode UNIQUE`, `slug UNIQUE`, `categoryId FK`, `brandId? FK`, `manufacturerId? FK`, `name`, `modelNumber?`, `gtin?`, `isUnbrandedCommodity`, `baseUnitCode FK`, `description`, `warrantySummary`, `status` (`DRAFT`/`PENDING_REVIEW`/`APPROVED`/`ARCHIVED`/`MERGED`), `mergedIntoId? FK`, `searchVector` (PG `tsvector`), `deletedAt` |
| `ProductImage` | Ordered media assets | `id`, `masterProductId FK`, `variantId? FK`, `url`, `altText`, `sortOrder`, `isPrimary` |
| `ProductVariant` | Distinct sellable spec variant | `id`, `masterProductId FK`, `variantCode UNIQUE`, `title`, `gtin? UNIQUE`, `barcode?`, `attributesJson`, `weightKg Decimal(12,4)?`, `dimensionsJson?`, `isActive` |
| `ProductAttributeValue` | Indexed typed spec values | `id`, `masterProductId FK`, `variantId? FK`, `attributeId FK`, `valueText?`, `valueNumber? Decimal(18,4)`, `valueBool?`, `unitCode?` — **partial/composite indexes for fast spec filtering** |
| `ProductCompatibility` | Compatible / alternative graph | `id`, `sourceProductId FK`, `targetProductId FK`, `relationType` (`COMPATIBLE_WITH`/`ALTERNATIVE_TO`/`ACCESSORY_OF`), `notes` |
| `ProductSubmission` | Seller new-product / edit requests | `id`, `sellerId FK`, `submissionType` (`NEW_PRODUCT`/`EDIT_REQUEST`), `targetMasterProductId? FK`, `payloadJson`, `duplicateCandidatesJson`, `status`, `moderatorId? FK`, `notes` |

### 3.5 Seller Offers & Multi-Warehouse Inventory
| Table / Model | Purpose | Key Columns / Constraints |
| :--- | :--- | :--- |
| `SellerOffer` | Seller-specific listing on MasterProduct | `id`, `sellerId FK`, `masterProductId FK`, `variantId FK`, `sellerSku`, `currencyCode FK`, `unitPrice Decimal(18,4)`, `compareAtPrice? Decimal(18,4)`, `sellingUnitCode FK`, `conversionFactorToBase Decimal(18,4)`, `moq Decimal(18,4)`, `maxOrderQty? Decimal(18,4)`, `condition`, `packagingInfo`, `sellerWarranty`, `leadTimeDays`, `requiresCustomDeliveryQuote`, `taxRuleId? FK`, `status`, `UNIQUE(sellerId, sellerSku)`, `deletedAt` |
| `OfferPriceTier` | Quantity-based bulk pricing | `id`, `sellerOfferId FK`, `minQty Decimal(18,4)`, `maxQty? Decimal(18,4)`, `unitPrice Decimal(18,4)` |
| `OfferWarehouseAllocation` | Links offer to sellable warehouses | `(sellerOfferId, warehouseId) PK`, `priority`, `isEnabled` |
| `InventoryBalance` | Live authoritative stock (in `baseUnit`) | `id`, `sellerId FK`, `warehouseId FK`, `variantId FK`, `onHandQty Decimal(18,4)`, `reservedQty Decimal(18,4)`, `damagedQty Decimal(18,4)`, `reorderPoint Decimal(18,4)`, `avgUnitCost Decimal(18,4)`, `version Int`, `UNIQUE(warehouseId, variantId)` — **CHECK (`onHandQty >= 0`, `reservedQty >= 0`, `damagedQty >= 0`, `onHandQty >= reservedQty + damagedQty`)** |
| `StockReservation` | Expiring reservation holds | `id`, `sellerId FK`, `inventoryBalanceId FK`, `referenceType` (`CHECKOUT`/`ORDER`/`TRANSFER`), `referenceId`, `qtyBase Decimal(18,4)`, `status` (`ACTIVE`/`CONVERTED`/`RELEASED`/`EXPIRED`), `expiresAt?` |
| `StockMovement` | **Append-only** inventory ledger | `id`, `sellerId FK`, `warehouseId FK`, `variantId FK`, `movementType`, `qtyDeltaBase Decimal(18,4)`, `balanceAfterBase Decimal(18,4)`, `unitCost? Decimal(18,4)`, `referenceType`, `referenceId`, `actorId?`, `notes`, `createdAt` |
| `StockTransfer` & `StockTransferItem` | Inter-warehouse transfer | `id`, `sellerId FK`, `sourceWarehouseId FK`, `destWarehouseId FK`, `status`, `dispatchedAt?`, `receivedAt?` |

### 3.6 Cart, Checkout, Orders & Delivery
| Table / Model | Purpose | Key Columns / Constraints |
| :--- | :--- | :--- |
| `Cart` & `CartItem` | Active basket (guest or user) | `Cart`: `id`, `userId?`, `guestTokenHash? UNIQUE`, `currencyCode`; `CartItem`: `cartId`, `sellerOfferId`, `qtySellingUnit Decimal(18,4)` |
| `Purchase` | Customer-facing parent order | `id`, `purchaseNumber UNIQUE`, `customerId FK`, `currencyCode`, `itemsSubtotal`, `deliveryTotal`, `taxTotal`, `discountTotal`, `grandTotal`, `paymentMethod`, `paymentStatus`, `shippingAddressSnapshotJson`, `idempotencyKey UNIQUE?` |
| `SellerOrder` | **Isolated seller-specific order** | `id`, `orderNumber UNIQUE`, `purchaseId FK`, `sellerId FK`, `branchId? FK`, `status`, `currencyCode`, `itemsSubtotal`, `deliveryFee`, `taxTotal`, `sellerDiscountTotal`, `platformDiscountTotal`, `grandTotal`, `commissionTotal`, `sellerNetAmount`, `deliveryMethod`, `pickupCodeHash?`, `acceptedQuoteId? FK`, `customerContactSnapshotJson` |
| `OrderItem` | Snapshot line item | `id`, `sellerOrderId FK`, `sellerOfferId FK`, `masterProductId`, `variantId`, `productNameSnapshot`, `skuSnapshot`, `sellingUnitSnapshot`, `conversionFactorSnapshot`, `qtySellingUnit`, `qtyBase`, `unitPrice`, `taxRatePercent`, `taxAmount`, `discountAmount`, `lineTotal`, `commissionRuleSnapshotJson`, `commissionAmount`, `fulfilledQty`, `returnedQty` |
| `OrderStatusHistory` | **Append-only** status audit | `id`, `sellerOrderId FK`, `fromStatus?`, `toStatus`, `actorId?`, `actorRole`, `reason?`, `metadataJson`, `createdAt` |
| `DeliveryZone` & `DeliveryRateRule` | Seller delivery config | `sellerId`, region matches (`countryCode`, `adminLevel1..3`), base fee, per-kg/per-km/per-order rule, free-above threshold, ETA min/max days, bulky flag |
| `Shipment` & `ShipmentEvent` | Dispatch, courier, tracking & PoD | `sellerOrderId`, `trackingNumber`, `driverName`, `driverPhone`, `vehicleInfo`, `status`, `podStorageKey?` (private bucket), `podOtpVerifiedAt?`, `deliveredAt?` |

### 3.7 Payments, Commissions, Refunds & Settlements
| Table / Model | Purpose | Key Columns / Constraints |
| :--- | :--- | :--- |
| `Payment` | Logical payment obligation | `id`, `purchaseId FK`, `sellerOrderId? FK` (for post-quote/COD splits), `provider`, `method`, `amount Decimal(18,4)`, `currencyCode`, `status` (`INITIATED`/`PENDING`/`PAID`/`FAILED`/`EXPIRED`/`PARTIALLY_REFUNDED`/`REFUNDED`) |
| `PaymentTransaction` | **Append-only** provider attempts/callbacks | `id`, `paymentId FK`, `provider`, `providerRef`, `txType` (`CHARGE`/`VERIFY`/`REFUND`), `amount`, `status`, `signatureValid Bool`, `rawRedactedPayloadJson`, `UNIQUE(provider, providerRef, txType)` |
| `Refund` | Full/partial refund records | `id`, `paymentId FK`, `sellerOrderId FK`, `amount`, `commissionReversed`, `reason`, `status`, `providerRefundRef?`, `approvedById?` |
| `CommissionRule` | Configurable commission engine | `id`, `scope` (`DEFAULT`/`CATEGORY`/`SELLER`/`SUBSCRIPTION`), `categoryId?`, `sellerId?`, `subscriptionPlanId?`, `calcType` (`PERCENT`/`FIXED`/`HYBRID`), `percentRate Decimal(7,4)`, `fixedAmount Decimal(18,4)`, `priority`, `effectiveFrom`, `effectiveTo?`, `isActive` |
| `CommissionRecord` | Earned/reversed commission per order | `id`, `sellerId FK`, `sellerOrderId FK`, `orderItemId? FK`, `type` (`EARNED`/`REVERSED`), `baseAmount`, `rateSnapshotJson`, `commissionAmount`, `commissionTaxAmount`, `totalFee` |
| `SellerWallet` | Per-seller settlement balance sheet | `id`, `sellerId FK UNIQUE`, `currencyCode`, `pendingClearing Decimal(18,4)`, `availableBalance Decimal(18,4)`, `onHoldBalance Decimal(18,4)`, `codCommissionDue Decimal(18,4)`, `version Int` |
| `SellerLedgerEntry` | **Append-only** wallet movements | `id`, `sellerId FK`, `walletId FK`, `entryType`, `amountDelta`, `bucket` (`PENDING`/`AVAILABLE`/`HOLD`/`COD_DUE`), `referenceType`, `referenceId`, `createdAt` |
| `Settlement` & `SettlementLine` | Batch payouts & reconciliation | `settlementNumber UNIQUE`, `sellerId FK`, `periodStart`, `periodEnd`, `grossAmount`, `commissionAmount`, `refundDeductions`, `adjustmentAmount`, `netPayoutAmount`, `payoutAccountSnapshotJson`, `status` (`DRAFT`/`APPROVED`/`PROCESSING`/`PAID`/`FAILED`), `payoutRef?`, `paidAt?` |

### 3.8 Quotations (RFQ), POS & Procurement
- **Quotations:** `QuotationRequest` (buyer, delivery site, status, expiresAt), `QuotationRequestItem` (masterProduct/free-spec, qty, unit), `QuotationRequestInvite` (unique `(rfqId, sellerId)` isolating each seller), `Quotation` (seller, revisionNumber, subtotal, deliveryFee, tax, total, validUntil, status), `QuotationItem`, `QuotationMessage` (negotiation thread scoped strictly to `(rfqId, sellerId, buyerId)`).
- **POS:** `PosRegister` (`branchId`, `warehouseId`, `code`), `PosShift` (`registerId`, `staffId`, `openingCash`, `expectedCash`, `countedCash`, `variance`, `status`), `PosSale` (`sellerId`, `branchId`, `shiftId`, `receiptNumber UNIQUE`, `customerId?`, `subtotal`, `discountTotal`, `taxTotal`, `grandTotal`, `status`), `PosSaleItem` (variant, qtyBase, price, costSnapshot), `PosPayment` (supports split cash+QR+card), `PosReturn` & `PosReturnItem`.
- **Procurement:** `SupplierOffer` (wholesale catalogue), `PurchaseRequest` & items, `PurchaseOrder` & items (`sellerId`, `supplierId`, `poNumber UNIQUE`, `status`), `GoodsReceipt` (GRN) & items (ordered vs received vs accepted vs rejected), `PurchaseInvoice`, `SupplierPayment`.

### 3.9 Engagement, Trust, Tools & Operations
- **Reviews & Disputes:** `Review` (unique `(orderItemId, authorId)` verified purchase), `ReviewMedia`, `Dispute` (`sellerOrderId`, `openedByRole`, `reason`, `status`, `resolutionType`), `DisputeEvidence` (private bucket), `DisputeMessage`.
- **Smart Hardware:** `Project` (user, name, location, budgetTarget), `ProjectItem` (phase/room tag, masterProduct/offer, qty, estimatedCost), `MaterialCalculatorTemplate` (versioned formulas/constants).
- **Promotions & Subscriptions:** `Promotion` (platform or seller scoped, code, discountType, budget, usage caps, dates), `PromotionRedemption`, `SubscriptionPlan` (entitlements JSON), `SellerSubscription`.
- **Platform Ops:** `Notification` & `NotificationPreference`, `OutboxEvent` (reliable async dispatch), `IdempotencyKey` (`scope`, `key`, `responseHash`, `expiresAt`), `AuditLog` (**append-only**: `actorId`, `actorRole`, `tenantId?`, `action`, `entityType`, `entityId`, `beforeJson?`, `afterJson?`, `ip`, `userAgent`, `requestId`, `createdAt`), `SearchHistory`, `RecentlyViewedProduct`.

---

## 4. Critical Indexes & Performance Design

1. **Tenant Isolation Composites:**
   - `seller_orders(seller_id, status, created_at DESC)`
   - `inventory_balances(seller_id, warehouse_id, variant_id)`
   - `stock_movements(seller_id, variant_id, created_at DESC)`
   - `pos_sales(seller_id, branch_id, created_at DESC)`
   - `seller_offers(seller_id, status, updated_at DESC)`
2. **Marketplace Discovery:**
   - `master_products` **GIN** index on `search_vector` (`tsvector`) + **GIN** `pg_trgm` index on `name`, `model_number`.
   - `master_products(category_id, status, deleted_at)`
   - `product_attribute_values(attribute_id, value_number)` and `(attribute_id, value_text)` (partial indexes `WHERE value_number IS NOT NULL` / `value_text IS NOT NULL`).
   - `seller_offers(master_product_id, variant_id, status, unit_price ASC)` for fast offer comparison.
3. **Financial & Concurrency:**
   - `payment_transactions(provider, provider_ref, tx_type)` UNIQUE.
   - `stock_reservations(status, expires_at)` partial index `WHERE status = 'ACTIVE'` for fast expiry cleanup sweep.
   - `outbox_events(status, next_attempt_at)` partial index `WHERE status IN ('PENDING', 'RETRY')`.
   - `audit_logs(tenant_id, created_at DESC)` and `(entity_type, entity_id, created_at DESC)`.

---

## 5. Transaction & Concurrency Guarantees

1. **Zero-Oversell Stock Lock:**
   - Checkout and POS sort requested `(warehouseId, variantId)` tuples lexicographically before executing `SELECT ... FROM inventory_balances WHERE ... FOR UPDATE`. Consistent lock ordering eliminates deadlocks.
   - Atomic check: `available = onHandQty - reservedQty - damagedQty >= requiredQtyBase`. Failure aborts the entire checkout/POS transaction with a structured `INSUFFICIENT_STOCK` error naming affected items.
2. **Idempotent Payment Verification:**
   - Lock `Payment` row `FOR UPDATE`. If already `PAID`, return existing success state idempotently without re-crediting `SellerWallet` or re-creating `CommissionRecord`.
3. **Wallet & Settlement Safety:**
   - Every balance update locks `SellerWallet` row `FOR UPDATE`, verifies non-negative invariants (except `codCommissionDue`), writes an immutable `SellerLedgerEntry`, and increments `version`.
4. **Prisma 7 Migration Rules:**
   - Custom SQL constraints (CHECK constraints, partial indexes, `GIN`/`pg_trgm` indexes, generated `tsvector` triggers) are placed directly inside versioned Prisma migration `.sql` files generated with `prisma migrate dev --create-only` so schema truth stays in Git and migrations replay cleanly from scratch.
