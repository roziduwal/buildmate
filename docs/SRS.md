# BuildMate — Software Requirements Specification (SRS)

**Version:** 0.1.0 (Phase 0 Draft)
**Last Updated:** 2026-12-22
**Standard Alignment:** Structured per IEEE 29148-inspired conventions

---

## 1. Purpose & Scope

This SRS defines the verifiable **functional requirements (`FR-*`)**, **non-functional requirements (`NFR-*`)**, **external interface requirements**, and **technical/regulatory constraints** for the BuildMate multi-vendor hardware and construction materials marketplace.

Every requirement carries a unique ID and maps to an implementation phase in [DEVELOPMENT_ROADMAP.md](./DEVELOPMENT_ROADMAP.md) and verification checks in [QA_STRATEGY.md](./QA_STRATEGY.md).

---

## 2. System Constraints & Verified Technology Baseline

| Layer | Technology | Key Constraints / Verified Compatibility (Dec 2026) |
| :--- | :--- | :--- |
| **Runtime** | Node.js `v24.15.0` (local) / `>=20.19` or `>=22.12` | Required for native ESM compatibility in NestJS 12 and modern tooling |
| **Package Manager** | `pnpm` `11.10.0` (workspaces) + Turborepo | Deterministic lockfile, strict phantom-dependency prevention |
| **Frontend** | Next.js `16.x` (App Router, React 19, Turbopack), TypeScript, Tailwind CSS | RSC by default; `'use client'` only for interactive islands |
| **Backend** | NestJS `12.x` (or `11.x` fallback only if a peer blocker is found in Phase 1), REST `/api/v1` | Modular monolith; Native ESM; Standard Schema (Zod) DTO validation |
| **Database** | PostgreSQL `18.6` (local) | Relational ACID transactions, row-level locks, `Decimal` monetary types |
| **ORM** | **Prisma ORM 7** (`prisma@7`, `@prisma/client@7`, `@prisma/adapter-pg`, `pg`) | **No `url` in `schema.prisma`**; uses `prisma.config.ts`, `provider = "prisma-client"` with explicit `output`, explicit `PrismaPg` adapter + pool timeouts |
| **Shared Validation** | Zod schemas in `packages/validation` | Single source of truth consumed by both Next.js and NestJS |
| **Testing** | Vitest (unit/integration), Supertest (API), Playwright (E2E) | Aligned with NestJS 12 & Next.js 16 tooling |

---

## 3. Functional Requirements

### 3.1 Authentication, Identity & Access Control (`FR-AUTH`)
- **FR-AUTH-001:** Support user registration with email/phone, password (Argon2id hashing), and explicit consent acceptance.
- **FR-AUTH-002:** Support email verification tokens (hashed at rest, single-use, expiring) and resend throttling.
- **FR-AUTH-003:** Support login issuing short-lived access token + rotating HTTP-only/Secure/SameSite refresh session persisted server-side (`Session` table with device metadata & revocation).
- **FR-AUTH-004:** Support logout (single device and "logout all sessions"), password reset flow (non-enumerating responses), and change password (revokes other sessions).
- **FR-AUTH-005:** Support account lifecycle statuses: `PENDING_VERIFICATION`, `ACTIVE`, `SUSPENDED`, `LOCKED`, `DEACTIVATED`.
- **FR-AUTH-006:** Enforce backend-only RBAC + permission checks + tenant/resource ownership verification on every protected endpoint.
- **FR-AUTH-007:** Support brute-force lockout / progressive rate limiting on login, OTP, verification, and password-reset endpoints.

### 3.2 Seller & Supplier Onboarding / KYB (`FR-KYB`)
- **FR-KYB-001:** Enable authenticated users to submit a seller application selecting business type (`RETAILER`, `WHOLESALER`, `DISTRIBUTOR`, `MANUFACTURER`).
- **FR-KYB-002:** Capture legal business name, PAN/VAT registration details, business address (country-aware hierarchy), contact details, bank/payout details (masked in reads, encrypted sensitive fields), and KYB documents.
- **FR-KYB-003:** Restrict KYB document uploads to allowlisted MIME types/magic bytes (PDF, JPEG, PNG, WebP), max size limit, private object storage, and signed short-lived access URLs.
- **FR-KYB-004:** Support verification workflow states: `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `INFO_REQUESTED`, `APPROVED`, `REJECTED`, `SUSPENDED`, `REACTIVATED`, with mandatory review notes & audit trail.
- **FR-KYB-005:** Block offer publishing and public storefront visibility for any seller whose status is not `APPROVED`.
- **FR-KYB-006:** Support Supplier onboarding with analogous KYB workflow and capability separation/linking (per `OQ-01`).

### 3.3 Shared Master Product Catalogue & Taxonomy (`FR-CAT`)
- **FR-CAT-001:** Maintain hierarchical categories (parent/child, unlimited depth or max depth 4 enforced in app) seeded with the 20 core hardware parent categories, active flag, image, slug, sort order, and SEO fields.
- **FR-CAT-002:** Attach category-specific typed attribute definitions (`TEXT`, `NUMBER`, `DECIMAL`, `BOOLEAN`, `SELECT`, `MULTI_SELECT`, `RANGE`) with unit options, required flag, filterable flag, and inheritance from parent categories.
- **FR-CAT-003:** Maintain standardized `Brand` and `Manufacturer` entities with slug, logo, country of origin, and active status.
- **FR-CAT-004:** Maintain centralized `MasterProduct` records containing name, brand, manufacturer, model number, optional GTIN/EAN/UPC/ISBN, category, subcategory, images, description, canonical `baseUnit`, warranty metadata, compatibility links, and `isUnbrandedCommodity` flag.
- **FR-CAT-005:** Support `ProductVariant` records (e.g., paint shade/volume, rebar diameter, pipe size, bolt length) with unique variant SKUs/attributes under a `MasterProduct`.
- **FR-CAT-006:** Run automated duplicate detection (exact GTIN, normalized brand + model number, trigram name similarity) when sellers submit new master-product requests.
- **FR-CAT-007:** Route seller-submitted catalogue requests through a Product Moderator queue (`PENDING_REVIEW`, `CHANGES_REQUESTED`, `APPROVED`, `REJECTED`, `MERGED_INTO_EXISTING`).
- **FR-CAT-008:** Prevent sellers from mutating approved global `MasterProduct` specifications directly; changes must go through a moderated `ProductChangeRequest`.

### 3.4 Seller Storefronts & Product Offers (`FR-OFFER`)
- **FR-OFFER-001:** Provide each approved seller a public storefront with slug, logo, banner, description, operating hours, contact info, address/geo-location, policies, verified badges, delivery coverage, reviews, and active listings.
- **FR-OFFER-002:** Support multiple physical `Branch` locations per seller.
- **FR-OFFER-003:** Allow approved sellers to attach `SellerOffer` records to any active `MasterProduct`/`ProductVariant` without duplicating master specs.
- **FR-OFFER-004:** Store per-offer commercial fields: `sellerSku`, `unitPrice` (`Decimal`), `currencyCode`, `sellingUnit`, `conversionFactorToBase`, `moq`, `maxOrderQty`, `condition` (`NEW`, `REFURBISHED`, `OPEN_BOX`), `packagingInfo`, `sellerWarranty`, `leadTimeDays`, `requiresCustomDeliveryQuote`, `status` (`DRAFT`, `ACTIVE`, `PAUSED`, `OUT_OF_STOCK`, `ARCHIVED`).
- **FR-OFFER-005:** Support optional tiered quantity pricing (`OfferPriceTier`: `minQty`, `maxQty`, `unitPrice`) for wholesale/bulk offers.
- **FR-OFFER-006:** Enforce unique constraint per `(sellerId, masterProductId, variantId, sellingUnit, condition)` (or explicitly scoped SKU) so duplicate active offers from the same seller don't confuse buyers.
- **FR-OFFER-007:** Display side-by-side seller offer comparison on Master Product detail pages (sortable by landed price, stock availability, rating, delivery speed, branch proximity).

### 3.5 Search & Discovery (`FR-SRCH`)
- **FR-SRCH-001:** Support search by product name, master code, model number, brand, GTIN, seller SKU (within authorized scope / public SKU), and key technical specification attributes.
- **FR-SRCH-002:** Provide autocomplete suggestions (products, brands, categories) with debouncing and typo tolerance (PostgreSQL `pg_trgm` initially; search-engine abstraction ready for OpenSearch/Meilisearch at scale).
- **FR-SRCH-003:** Support faceted filtering (category, brand, price range, attribute values, seller rating, condition, in-stock, verified seller, city/delivery coverage) and sorting (relevance, price asc/desc, newest, rating, best-selling).
- **FR-SRCH-004:** Persist authenticated user search history (clearable) and recently viewed products (local guest merge on login).

### 3.6 Multi-Warehouse Unified Inventory (`FR-INV`)
- **FR-INV-001:** Support multiple `Warehouse` and `Branch` locations per seller (`Warehouse` may be linked to a `Branch` or standalone godown).
- **FR-INV-002:** Track inventory **strictly** in canonical `baseUnit` using `Decimal(18, 4)` with `onHandQty`, `reservedQty`, `damagedQty`, and derived `availableQty = onHandQty - reservedQty - damagedQty` (CHECK constraint `>= 0` where applicable).
- **FR-INV-003:** Record every stock change in an **immutable append-only `StockMovement` ledger** (`PURCHASE_RECEIPT`, `ONLINE_RESERVATION`, `ONLINE_RELEASE`, `ONLINE_SALE`, `POS_SALE`, `POS_RETURN`, `ONLINE_RETURN`, `TRANSFER_OUT`, `TRANSFER_IN`, `DAMAGE`, `ADJUSTMENT`, `OPENING_STOCK`).
- **FR-INV-004:** Prevent overselling under concurrent requests via PostgreSQL transactions with row-level locking (`SELECT ... FOR UPDATE`) or conditional atomic updates (`availableQty >= required`).
- **FR-INV-005:** Support inter-warehouse/branch stock transfers (`DRAFT → IN_TRANSIT → RECEIVED / CANCELLED`).
- **FR-INV-006:** Generate configurable low-stock alerts per `(warehouseId, sku/variant)` and support stock valuation (weighted average cost / FIFO policy flag).
- **FR-INV-007:** Bind both online `SellerOffer` allocations and physical `PosSale` deductions to the **same** `InventoryBalance` records.

### 3.7 Shopping Cart & Multi-Seller Checkout (`FR-CART`)
- **FR-CART-001:** Support guest carts (signed token cookie) merged cleanly into authenticated user carts on login.
- **FR-CART-002:** Support add, update quantity (enforcing MOQ/step/stock validation), remove, and save-for-later across multiple sellers in one cart.
- **FR-CART-003:** Group cart items by seller, computing live seller-wise subtotal, delivery fee (or "Custom quote required" flag), tax breakdown (VAT vs PAN-only), and discounts.
- **FR-CART-004:** Re-validate prices, offer status, stock, MOQ, delivery coverage, and coupon eligibility server-side immediately before order placement (never trust cart/client prices).
- **FR-CART-005:** Convert one multi-seller checkout into **one customer-facing `Purchase`** containing **N isolated `SellerOrder` records** (one per seller) inside a single atomic DB transaction.
- **FR-CART-006:** Support idempotency keys (`Idempotency-Key` header) on checkout submission to prevent duplicate orders on retries.

### 3.8 Order Management & Seller-Managed Delivery (`FR-ORD` / `FR-DEL`)
- **FR-ORD-001:** Support the full `SellerOrder` state machine: `PENDING`, `AWAITING_DELIVERY_QUOTE`, `CONFIRMED`, `PROCESSING`, `READY_FOR_DISPATCH`, `SHIPPED`, `OUT_FOR_DELIVERY`, `DELIVERED`, `COMPLETED`, `REJECTED`, `CANCELLED`, `RETURN_REQUESTED`, `RETURNED`, `REFUNDED`.
- **FR-ORD-002:** Enforce valid state transitions server-side and persist immutable `OrderStatusHistory` entries (actor, role, timestamp, reason, metadata).
- **FR-ORD-003:** Isolate seller access strictly to their own `SellerOrder`s and only the delivery contact/address fields needed for fulfillment (never expose sibling sellers' items or prices in the same `Purchase`).
- **FR-DEL-001:** Allow sellers to configure delivery zones (Province/District/Municipality/radius), weight/volume/value rate cards, free-delivery thresholds, ETA windows, pickup locations, and custom bulky freight flags.
- **FR-DEL-002:** Support shipment creation, delivery personnel assignment (name/phone/vehicle), tracking events, OTP/signature/photo Proof of Delivery (PoD stored in private storage), and store pickup verification code.
- **FR-DEL-003:** Support custom delivery fee quotation workflow for bulky construction items before payment capture.

### 3.9 Quotations & Bulk Purchasing (`FR-RFQ`)
- **FR-RFQ-001:** Enable buyers (individual, contractor, business) to create single-seller or multi-seller `QuotationRequest` (RFQ) with line items, quantities, units, target delivery site/date, and optional BOQ attachments.
- **FR-RFQ-002:** Route each invited seller an isolated view of the RFQ (Seller A cannot see Seller B's bid price or remarks).
- **FR-RFQ-003:** Support seller quotation responses with unit price, MOQ, freight, tax, validity expiry date, payment terms, and multi-round revision history / negotiation messages.
- **FR-RFQ-004:** Provide buyer side-by-side comparison of received bids and one-click conversion of an accepted quotation into a locked `Purchase`/`SellerOrder` preserving quoted prices and delivery terms.
- **FR-RFQ-005:** Generate downloadable server-rendered PDF quotations with unique reference numbers, seller tax info, line items, validity, and terms.

### 3.10 Point of Sale (`FR-POS`)
- **FR-POS-001:** Enable eligible sellers (via permission & subscription entitlement) to operate physical store POS bound to a specific `Branch` and `Warehouse`.
- **FR-POS-002:** Support rapid product search, barcode/SKU scan (keyboard-wedge scanner compatible), walk-in or registered customer selection, line/bill discounts (capped by role permission), split/multi-method payments (cash, card, QR/wallet), receipt printing (thermal 58/80mm + A4 VAT invoice layout), and sales history.
- **FR-POS-003:** Support cash register shift management (`OPEN` float, cash-in/cash-out, expected vs counted closing variance, manager sign-off).
- **FR-POS-004:** Support POS returns/refunds tied to original receipt number with inventory restock vs damaged classification.
- **FR-POS-005:** Provide staff-wise, branch-wise, shift-wise, and payment-method sales reports.
- **FR-POS-006:** Deduct/restock the exact same `InventoryBalance` records exposed to online offers inside a single transaction.

### 3.11 Supplier & Procurement (`FR-PROC`)
- **FR-PROC-001:** Maintain supplier profiles, KYB status, and wholesale catalogues with MOQ and tiered pricing.
- **FR-PROC-002:** Support seller-initiated Purchase Requests (PR) → Supplier Quotations → Bid Comparison → Purchase Orders (PO) → Goods Received Notes (GRN) → Purchase Invoices → Supplier Payments.
- **FR-PROC-003:** Allow partial GRNs (backorder tracking) and damaged/short-delivery recording; only accepted quantities increment sellable `onHandQty` via `StockMovement`.
- **FR-PROC-004:** Maintain supplier payable balances and invoice payment reconciliation.

### 3.12 Payments, Commissions, Refunds & Settlements (`FR-FIN`)
- **FR-FIN-001:** Support payment provider adapter architecture for `PAYBRIDGE` (PayBridgeNP unifying eSewa, Khalti, Fonepay, etc.), `BANK_TRANSFER`, `COD`, and future international providers (e.g., Stripe).
- **FR-FIN-002:** Require **server-to-server verification** (signature + lookup API check) matching amount, currency, and transaction reference before transitioning any payment to `PAID`. Reject mismatched or replayed callbacks.
- **FR-FIN-003:** Implement immutable `PaymentTransaction` logs (no destructive edits; reversals via linked refund/adjustment rows).
- **FR-FIN-004:** Calculate commissions dynamically using deterministic precedence: **Seller-specific override → Category-specific rule → Seller subscription tier rule → Platform default rule** (supporting percentage, fixed, or hybrid, with `Decimal` rounding policy). Snapshot the applied rule on every `OrderItem`.
- **FR-FIN-005:** Track `SellerWallet` / settlement ledger separating `PENDING_CLEARING`, `AVAILABLE`, `ON_HOLD` (disputes), `PAID_OUT`, and `COD_COMMISSION_DUE`.
- **FR-FIN-006:** Support settlement batch generation, approval (`PLATFORM_FINANCE_STAFF`), payout reference recording, reconciliation exports, and seller statements.
- **FR-FIN-007:** Support full and partial refunds linked to `Payment` and `SellerOrder`, tracking commission reversal and provider refund status.

### 3.13 Reviews, Disputes & Notifications (`FR-TRST` / `FR-NTF`)
- **FR-TRST-001:** Restrict verified-purchase reviews (product rating + seller rating + photos) strictly to customers with `DELIVERED`/`COMPLETED` orders containing that item/seller.
- **FR-TRST-002:** Support review moderation (spam/profanity/policy flag), seller public reply, and aggregated rating recalculation.
- **FR-TRST-003:** Support customer and seller disputes (missing, damaged, wrong item, counterfeit, late/non-delivery) with private evidence attachments, message timeline, SLA timers, automatic settlement hold, and admin resolution actions (refund, partial refund, replacement, release funds, penalty).
- **FR-NTF-001:** Deliver event-driven notifications (in-app, email; SMS/WhatsApp provider adapter ready) for orders, payments, KYB, product approvals, RFQs, low stock, delivery updates, refunds, disputes, and settlements with user preferences.

### 3.14 Smart Hardware Tools (`FR-SMART`)
- **FR-SMART-001:** Provide deterministic material calculators (e.g., bricks/blocks, cement/sand/aggregate mortar, paint coverage, tile/grout area + wastage %, wiring/conduit basics) displaying explicit formula assumptions and "Estimate Only" disclaimers.
- **FR-SMART-002:** Enable project-based shopping lists (`Project` → `ProjectItem` → room/phase grouping, budget target vs estimated live offer cost) convertible into cart or multi-seller RFQ.
- **FR-SMART-003:** Show data-backed compatibility links and alternative product suggestions (same category + matching key attributes).
- **FR-SMART-004:** Phase 16 optional image-based product identification behind provider adapter with explicit confidence scores and fallback to manual search.

### 3.15 Internationalization & Regional Configuration (`FR-I18N`)
- **FR-I18N-001:** Externalize UI copy into locale message bundles (`en` launch default; `ne` ready with RTL/LTR support metadata).
- **FR-I18N-002:** Drive country address hierarchy, phone validation, currency formatting/precision, measurement system (`METRIC`/`IMPERIAL` display conversion), tax rules, and enabled payment gateways from database-backed `CountryConfig` tables (no hardcoded Nepal-only `if` checks in business logic).
- **FR-I18N-003:** Snapshot `currencyCode`, `fxRateToBase`, `taxRuleSnapshot`, and `unitOfMeasure` on orders, quotes, and invoices.

---

## 4. Non-Functional Requirements (`NFR`)

| ID | Category | Requirement | Verification Target |
| :--- | :--- | :--- | :--- |
| **NFR-SEC-001** | Security | OWASP ASVS Level 2 alignment: Argon2id password hashing, parameterized queries (Prisma), strict CSP/CORS/CSRF, Helmet headers, server-side input validation (Zod). | Automated security tests + code review |
| **NFR-SEC-002** | Isolation | Zero cross-tenant leakage across Seller, Supplier, Customer, and Staff roles; every query scoped by authorized tenant ID from server session—never client payloads. | Mandatory IDOR integration test suite |
| **NFR-SEC-003** | Secrets & PII | Zero hardcoded secrets; env schema validation at boot; sensitive bank/tax IDs encrypted at rest; KYB & PoD docs served only via short-lived signed URLs; no PII/tokens in logs. | CI secret scan + log audit |
| **NFR-DAT-001** | Integrity | All monetary values stored as `Decimal(18, 4)` (never JS `number` float math in financial logic—use `Decimal.js`/Prisma Decimal); immutable ledger tables for stock, payments, order status, audit logs. | Schema audit + unit tests |
| **NFR-DAT-002** | Concurrency | Zero overselling under concurrent online + POS checkouts on the last unit of stock. | Concurrent race-condition integration tests |
| **NFR-PERF-001** | Latency | API p95 `< 300ms` for standard reads, `< 600ms` for checkout/search under expected MVP load; SSR storefront TTFB `< 500ms`. | Load testing (k6) in Phase 18 |
| **NFR-PERF-002** | Pagination | All list endpoints enforce cursor or bounded offset pagination (`maxLimit <= 100`) and indexed sort fields. | API contract tests |
| **NFR-REL-001** | Reliability | Idempotent payment webhooks, checkout requests, and settlement payouts; transactional outbox pattern for critical async notifications. | Failure-injection tests |
| **NFR-REL-002** | Observability | Structured JSON logs with correlation/request IDs, health/readiness endpoints (`/health/live`, `/health/ready`), OpenTelemetry-ready tracing hooks (compatible with NestJS 12). | Smoke tests |
| **NFR-A11Y-001** | Accessibility | WCAG 2.1 AA compliance for customer marketplace and core dashboards (keyboard nav, focus states, ARIA labels, contrast ratios, error announcements). | Playwright + axe-core checks |
| **NFR-RESP-001** | Responsiveness | Full functionality across mobile (360px+), tablet (768px+), and desktop (1280px+); POS optimized for tablet/desktop landscape. | Visual/E2E viewport matrix |
| **NFR-MNT-001** | Maintainability | Strict TypeScript, clean modular boundaries, Prisma migrations versioned in Git, CI lint/typecheck/test/build gates passing on every phase. | CI pipeline |
| **NFR-DR-001** | Backup & Audit | Daily automated PostgreSQL backups with documented point-in-time recovery target (RPO ≤ 15 min prod, RTO ≤ 1 hr prod); immutable `AuditLog` for sensitive admin/finance/auth actions. | Runbook verification |

---

## 5. External Interface Requirements

- **Payment Gateways:** **PayBridgeNP** (`@paybridge-np/sdk` — `sk_test_`/`sk_live_` keys, HMAC-SHA256 raw-body webhook verification + server-side confirmation), unifying Nepal payment rails (eSewa, Khalti, Fonepay) behind `PaymentProviderPort`.
- **Notifications:** SMTP/transactional email provider adapter (e.g., Resend/SES/Postmark), SMS gateway adapter (Nepal SMS providers e.g., Sparrow/Aakash), optional WhatsApp Business adapter.
- **Object Storage:** S3-compatible storage (Cloudflare R2 / AWS S3 / MinIO for local dev) with separate **public** bucket (product/store assets) and **private** bucket (KYB, BOQ, dispute evidence, PoD).
- **PDF Generation:** Server-side PDF renderer for Quotations, Invoices, POs, GRNs, and Settlement Statements.
- **Maps / Geolocation:** Provider-agnostic coordinates + address picker (OpenStreetMap/Google Maps API optional key).
- **Optional Vision/Search:** Abstracted ports (`SearchPort`, `ImageIdPort`) so PostgreSQL FTS/`pg_trgm` works day one without external lock-in.

---

## 6. Traceability to Open Questions

See `OQ-01` through `OQ-18` in [PRD.md §7](./PRD.md#7-requirements-review-contradictions-ambiguities--open-business-rules) for policy items pending confirmation before implementing Phases 2, 4, 8, 11, 13, 14, and 16.
