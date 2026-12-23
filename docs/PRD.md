# BuildMate — Product Requirements Document (PRD)

**Version:** 0.1.0 (Phase 0 Draft — Awaiting Stakeholder Approval)
**Last Updated:** 2026-12-22
**Status:** Draft for Review
**Primary Launch Market:** Nepal (NPR, English; Nepali-ready)
**Expansion Target:** Multi-country, multi-currency, multi-language international hardware commerce

---

## 1. Executive Summary

**BuildMate** is a centralized, multi-vendor B2C, B2B, and procurement marketplace ecosystem Purpose-Built for the **hardware and construction materials** industry. It connects independent hardware retailers, wholesalers, distributors, manufacturers, contractors, business buyers, and individual homeowners inside a single platform while preserving each seller's operational independence (own store identity, own branches/warehouses, own inventory, own physical POS, and own delivery fleet).

Unlike generic e-commerce clones, BuildMate solves hardware-specific commerce problems:
- **Standardized Shared Master Catalogue** preventing duplicate/noisy product listings while allowing competing sellers to publish independent price, stock, MOQ, packaging, warranty, and delivery offers.
- **Unified Omnichannel Inventory** linking online marketplace orders and physical shop Point-of-Sale (POS) billing to the same transactional stock ledger.
- **Bulk Construction Workflows** including multi-seller RFQs, tiered volume pricing, custom bulky-material delivery quotations, and project-based Bills of Quantities (BOQ).
- **Upstream Procurement Loop** enabling retail hardware shops to source stock directly from verified manufacturers, wholesalers, and distributors inside the same ecosystem.
- **Financial Integrity** with server-verified payments, commission calculation engines, seller settlements, and audit-ready ledgers.

---

## 2. Vision & Business Model

### 2.1 Vision
Become the trusted digital operating system for hardware commerce—starting in Nepal—where every home builder, contractor, and hardware retailer can discover accurate technical specifications, compare verified sellers transparently, manage inventory seamlessly, and procure materials reliably.

### 2.2 Revenue Streams
| Stream | Description | Configuration Model |
| :--- | :--- | :--- |
| **Marketplace Commissions** | Earned on completed seller orders (excluding cancelled/refunded items per policy) | Percentage, fixed fee, category-specific, or seller-specific override |
| **Seller Subscription Plans** | Optional tiered SaaS plans unlocking advanced POS seats, multiple branches, analytics, procurement automation, and promoted placement | Monthly / annual billing with feature entitlements |
| **Promotions & Sponsored Visibility** | Featured offers, category banners, and promoted search slots (future phase) | Campaign budget / flat fee / CPC (TBD) |
| **Procurement / B2B Fees** | Optional fee on high-value bulk transactions or verified supplier plans (future phase) | Configurable per market |

### 2.3 Core Operating Principles
1. **One Master Product, Many Seller Offers:** Specifications are standardized and moderated centrally; sellers own commercial terms.
2. **Strict Tenant Isolation:** Seller A can never read, infer, or mutate Seller B's private data.
3. **Seller-Managed Fulfillment:** Each seller owns delivery zones, charges, fleet, pickup options, and bulky freight quotes.
4. **Server-Verified Money & Stock:** No client-side payment confirmations, no floating-point currency math, no overselling.
5. **Nepal-First, Global-Ready:** Launch optimized for NPR, 13% VAT / PAN rules, Province→District→Municipality→Ward addresses, and **PayBridgeNP** (unified aggregator covering eSewa/Khalti/Fonepay), with zero hardcoded single-country assumptions.

---

## 3. Target Market & User Personas

### 3.1 Launch Market (Nepal)
- **Currency:** NPR (Nepalese Rupee), stored as `Decimal(18, 4)` internally and displayed to 2 decimals.
- **Languages:** English (launch default), `ne-NP` (Nepali) architecture-ready via i18n keys.
- **Tax Regime:** Standard **13% VAT** for VAT-registered entities; **PAN-only** support for smaller hardware shops below statutory VAT turnover thresholds (NPR 5M goods / NPR 2M services).
- **Geography:** Federal hierarchy (`Country → Province → District → Municipality/Rural Municipality → Ward → Tole/Street + optional Geo-coordinates`).
- **Payment Rails:** **PayBridgeNP** (`@paybridge-np/sdk` — unified aggregator covering eSewa, Khalti, Fonepay, etc.), Bank Transfer, Cash on Delivery (COD).
- **Local Commerce Realities:** Cash-heavy retail, fragmented WhatsApp/phone price negotiation, bulky freight (tipper/tractor/mini-truck) for cement/rebar/sand/bricks, intermittent connectivity in shops, mixed metric/imperial usage (feet/inches for pipes & wood, mm/gauge for rebar & wire, kg/bag/quintal/cubic feet).

### 3.2 Personas
| Persona | Role Group | Key Goals | Primary Pain Points |
| :--- | :--- | :--- | :--- |
| **Homeowner / DIY Buyer** | Individual Customer | Compare trusted shops, verify product compatibility, estimate material quantities | Opaque pricing, counterfeit/low-grade items, poor product specs |
| **Contractor / Builder** | Contractor / Professional Buyer | Bulk RFQs across multiple vendors, project shopping lists, VAT invoices, scheduled site delivery | Calling 10 shops for quotes, manual tracking across sites, stock-outs mid-project |
| **Business / Corporate Buyer** | Business Customer | PO-friendly bulk purchasing, credit/bank transfer, tax-compliant invoices, approval trails | Scattered receipts, no centralized spending history |
| **Local Hardware Shop Owner** | Seller Owner | Online storefront + physical POS + unified stock + staff permissions | Losing customers to bigger dealers, stock mismatches between counter and phone orders |
| **Shop Manager / Cashier / Storekeeper** | Seller Staff | Fast barcode billing, warehouse transfers, dispatch handling | Slow manual invoicing, accidental overselling |
| **Wholesaler / Distributor / Manufacturer** | Supplier (and optionally Seller) | Publish wholesale catalogues, win bulk POs from retailers, track receivables | Informal credit tracking, manual spreadsheet orders |
| **Platform Operations** | Admin / Verification / Moderator / Finance / Support | Verify genuine businesses, keep master catalogue clean, reconcile payouts, resolve disputes | Fake sellers, duplicate SKUs, COD commission leakage, fraudulent claims |

---

## 4. Product Scope & Functional Pillars

### 4.1 Four Dedicated Portals
1. **Customer Marketplace (`/(marketplace)`)**: Discovery, standardized product comparison, seller storefronts, multi-seller cart/checkout, order tracking, quotations, project BOQ lists, material calculators, reviews, and disputes.
2. **Seller Dashboard (`/seller`)**: KYB status, store & branches, catalogue submissions, offer pricing/MOQ, unified inventory & warehouses, order fulfillment & delivery, RFQ responses, POS terminal, upstream procurement, finance/settlements, staff RBAC, and reports.
3. **Supplier Portal (`/supplier`)**: Supplier verification, wholesale catalogue, retailer RFQs/POs, dispatch/GRN tracking, purchase invoices, payments, and analytics.
4. **Platform Admin Console (`/admin`)**: Seller/supplier KYB verification, master catalogue & moderation queue, category/attribute schemas, offer oversight, orders, payments, commission rules, settlement payouts, disputes, subscriptions, reports, audit logs, and regional configs.

### 4.2 High-Level Module Inventory
- Identity, Auth, Sessions & Fine-Grained RBAC
- Seller & Supplier Onboarding + KYB Verification
- Shared Master Product Catalogue, 20-Category Taxonomy, Brands, Manufacturers & Dynamic Attributes
- Seller Storefronts, Branches & Multi-Offer Comparison
- Multi-Warehouse Unified Inventory & Stock Reservation Ledger
- Search & Discovery (full-text, SKU/brand/model/spec filtering, autocomplete, history, recently viewed)
- Multi-Seller Cart, Split-Order Checkout & Promotions
- Seller-Managed Delivery, Tracking, Proof of Delivery & Bulky Freight Quotes
- Physical Shop POS (barcode scan, register shifts, receipts, returns, staff reports)
- Quotations & Bulk Purchasing (single/multi-seller RFQ, negotiation, PDF export, quote-to-order)
- Supplier & Procurement (PR → RFQ → PO → GRN → Invoice → Payment)
- Payments (eSewa/Khalti/connectIPS/COD/Bank), Commissions, Refunds & Settlements
- Verified Reviews, Disputes & Multi-Channel Notifications
- Smart Hardware Tools (material calculators, project BOQ lists, budget planner, compatibility, alternatives; image ID in later phase)
- Internationalization (countries, currencies, locales, units, tax rules, regional payment methods)

### 4.3 Launch Categories (Initial 20 Parent Categories)
1. Hand Tools
2. Power Tools and Machinery
3. Electrical Components
4. Plumbing and Sanitary
5. Construction Materials
6. Paints and Coatings
7. Fasteners and Fixings
8. Door, Window and Furniture Hardware
9. Safety Equipment
10. Pumps and Motors
11. Metals and Fabrication Materials
12. Adhesives and Sealants
13. Gardening and Agricultural Tools
14. Ladders and Scaffolding
15. Tiles and Flooring
16. Roofing and Ceiling Materials
17. Glass and Aluminium Accessories
18. Measuring and Testing Instruments
19. Cleaning and Maintenance Supplies
20. Automotive and Garage Tools

---

## 5. Out-of-Scope / Explicit Non-Goals (For Initial MVP Rollout)

- Platform-owned delivery fleet / last-mile logistics orchestration (each seller manages their own delivery).
- Unmoderated direct-publish master products (all new master products require moderation; approved specs are immutable to sellers).
- Native iOS/Android mobile apps in initial phases (responsive web + PWA-ready architecture comes first; REST API supports future mobile apps).
- Full ERP accounting (general ledger, payroll, HR, depreciation). BuildMate tracks commerce financial records, invoices, commissions, and settlements—not statutory double-entry accounting.
- Autonomous AI/ML image search in MVP (scoped to Phase 16 after core commerce data exists).
- Buy-Now-Pay-Later / credit underwriting engine (future phase; initial B2B relies on bank transfer, verified gateway, or seller-approved terms outside escrow).

---

## 6. Success Metrics (KPIs)

| Category | Metric | Target Direction |
| :--- | :--- | :--- |
| **Supply** | Verified active sellers & % with active offers | Growth + >85% onboarding completion for approved sellers |
| **Catalogue Quality** | Duplicate master product rate; % offers mapped to approved master products | <2% duplicates; 100% online offers linked |
| **Marketplace Liquidity** | Offers per top-100 master product; search-to-order conversion | ≥2–3 competing offers for commodity hardware |
| **Fulfillment & Trust** | On-time seller dispatch rate; oversell incident rate | >95% on-time; **0% oversells** |
| **Omnichannel** | % active retail sellers using POS + online inventory sync | Growing adoption among multi-channel shops |
| **Financial Integrity** | Payment verification mismatch rate; settlement reconciliation variance | **0** unverified paid orders; **0.00** variance |
| **Security** | Cross-tenant data leak / IDOR defects in automated & pen-tests | **0** critical/high defects |

---

## 7. Requirements Review: Contradictions, Ambiguities & Open Business Rules

During Phase 0 analysis, the following **contradictions, gaps, and policy decisions** were identified and **must be confirmed before locking downstream phases**:

| ID | Topic | Conflict / Ambiguity Found | Proposed Default / Options | Phase Impacted |
| :--- | :--- | :--- | :--- | :--- |
| **OQ-01** | **Seller vs. Supplier Identity** | Wholesalers, Distributors, and Manufacturers appear in *both* Seller business types (§2) and Supplier roles (§5). | Model a shared `Organization` with capability flags (`canSell`, `canSupply`), or separate `Seller` & `Supplier` profiles sharing KYB docs via `Organization`. Confirm whether a Supplier can sell directly on the marketplace under the same entity. | Phase 2, 4, 14 |
| **OQ-02** | **Duplicate Role Name: `Finance Staff`** | `Finance Staff` appears under both Platform Administration and Seller Organization. | Disambiguate strictly as `PLATFORM_FINANCE_STAFF` and `SELLER_FINANCE_STAFF` (resolved in RBAC design). Confirm if Suppliers also need a dedicated `SUPPLIER_FINANCE_STAFF`. | Phase 3 |
| **OQ-03** | **Nepal VAT vs. PAN-only Sellers** | Some hardware shops are PAN-only (non-VAT), while others charge 13% VAT. Mixed carts will contain both. | Store `taxRegistrationType` (`PAN_ONLY` / `VAT_REGISTERED`) per Seller & `taxInclusive` display flag. Seller issues the tax invoice for their `SellerOrder`; platform issues a separate tax invoice for commission fees. Confirm whether prices displayed are VAT-inclusive by default. | Phase 4, 8, 13 |
| **OQ-04** | **Online Payment Flow & Escrow** | Requirements list online payments, COD, bank transfer, commissions, and settlements without stating who holds funds. | **Recommended:** Platform collects online payments (via PayBridgeNP) into platform account, holds until delivery + return window (configurable, e.g., 3–7 days), then settles net of commission. Confirm holding period. | Phase 13 |
| **OQ-05** | **COD Commission Collection** | With Seller-Managed Delivery + COD, the seller collects 100% cash directly from the buyer. How does BuildMate collect commission? | **Option A:** Deduct from seller's upcoming online settlements. **Option B:** Maintain a seller commission ledger/wallet with prepaid credit limit or monthly invoice + auto-suspension on overdue. Recommend hybrid (A + B). | Phase 9, 13 |
| **OQ-06** | **Bank Transfer Verification** | Is bank transfer paid to BuildMate's escrow bank account (admin verifies) or directly to the seller's bank account (seller verifies)? | Recommend platform account for escrow protection (consistent with online gateways), or seller-direct restricted to B2B approved quotes with manual receipt upload. | Phase 8, 13 |
| **OQ-07** | **Stock Reservation TTL & Abuse** | Online checkout reserves stock, but COD/bank transfer/bulky quotes could indefinitely lock a seller's physical POS stock. | Online gateway: 15-min TTL auto-release. Bank transfer: 24-hr TTL pending slip upload. COD: reserve on placement with configurable per-seller auto-cancel if unconfirmed (e.g., 24 hrs). Bulky delivery quote: do **not** reserve until quote accepted. | Phase 8, 10 |
| **OQ-08** | **Multi-Unit Hardware & Packaging** | Hardware sells in pieces, boxes, bags, kg, feet, meters, bundles, truckloads. | Each `MasterProduct` defines a canonical `baseUnit` (e.g., `PIECE`, `KG`, `METER`, `BAG`). Inventory is **always** stored in `baseUnit` (supports fractional decimals for kg/m/sqft). `SellerOffer` defines selling unit + `conversionFactor` to `baseUnit`. | Phase 5, 6, 10 |
| **OQ-09** | **Commodity / Unbranded Local Materials** | Loose sand, gravel, aggregates, local bricks, and fabricated steel lack brands, model numbers, or GTINs. | Allow `isUnbrandedCommodity = true` on `MasterProduct` where `brandId` / `modelNumber` / `gtin` are optional, identified by standardized grade/size attributes (e.g., "River Sand — Fine, Washed"). | Phase 5 |
| **OQ-10** | **Bulky Material Delivery Quote in Cart** | Cart checkout expects seller-wise delivery fees immediately, while bulky items require custom delivery quotations. | Mark offers/categories with `requiresCustomDeliveryQuote = true`. Such items either check out via a "Request Delivery Quote" sub-flow (order created in `AWAITING_DELIVERY_QUOTE` before payment) or route directly into the RFQ module. Recommend dedicated RFQ-lite delivery quote checkout step. | Phase 8, 9, 12 |
| **OQ-11** | **Platform Promo Discount Allocation & Cancellation** | When a platform coupon spans multiple sellers and one seller cancels, who absorbs the discount and is the coupon restored? | Allocate discount pro-rata across eligible `SellerOrder` line totals and persist `platformDiscountAmount` vs `sellerDiscountAmount`. Platform-funded discounts remain credited to remaining sellers; cancel does not claw back from other sellers. | Phase 8, 13 |
| **OQ-12** | **Commission on Refunds & Commission VAT** | Are commissions refunded on partial/full returns? Is 13% VAT added on top of BuildMate's commission fee? | Recommend: refund commission proportionately on seller-fault/approved returns (keep payment gateway fee non-refundable unless policy dictates). Charge 13% VAT on BuildMate's commission once BuildMate is VAT-registered. | Phase 13 |
| **OQ-13** | **POS Offline Mode** | Should POS support full offline billing (IndexedDB sync + conflict handling) or online-only with graceful retry? | Recommend **online-only** for Phase 11 v1 (fast, strictly prevents overselling online stock), with PWA/offline caching evaluated only after validating shop connectivity needs. | Phase 11 |
| **OQ-14** | **Cross-Channel Returns** | Can online orders be returned at a physical shop POS counter (and vice versa)? | Recommend: allow online-order return initiation via portal, and allow physical POS return processing **only** for the same seller's store with mandatory reference to the `Order`/`PosSale` number. | Phase 11, 15 |
| **OQ-15** | **Image-Based Product Identification** | Requires ML/vision infrastructure or external multimodal API. | Defer to Phase 16; confirm whether using a managed Vision API (with privacy consent & rate limits) is acceptable vs self-hosted embeddings. | Phase 16 |
| **OQ-16** | **Subscription Plan Enforcement** | Exact pricing tiers, limits (branches, staff, SKUs, POS registers), and commission discounts per tier are not specified. | Build entitlement-based feature flags/quotas in schema; leave commercial numbers configurable in Admin (never hardcoded). | Phase 4, 13 |
| **OQ-17** | **Public Access to Prices / Guest Checkout** | Can guests browse prices and check out without creating an account, or is registration required? | Recommend: guest browsing + guest cart allowed; authentication required at checkout/RFQ for order tracking, verification, and dispute protection. | Phase 7, 8 |
| **OQ-18** | **Data Retention & KYC Document Policy** | Legal retention period for tax invoices, order records, and KYB documents in Nepal / target markets. | Default to soft-delete / immutable financial records (minimum 7 years retention flag) and private encrypted storage for KYB docs. Confirm exact jurisdictional compliance rules with legal counsel. | Phase 2, 4, 13 |

---

## 8. Related Phase 0 Documents

- [SRS.md](./SRS.md) — Functional & non-functional requirements
- [ARCHITECTURE.md](./ARCHITECTURE.md) — System, monorepo, Prisma 7, and security architecture
- [DATABASE_DESIGN.md](./DATABASE_DESIGN.md) — Relational schema blueprint & concurrency design
- [BUSINESS_WORKFLOWS.md](./BUSINESS_WORKFLOWS.md) — State machines and end-to-end process flows
- [USER_ROLES_PERMISSIONS.md](./USER_ROLES_PERMISSIONS.md) — RBAC/ABAC matrix & tenant isolation rules
- [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) — Versioned REST API contract & conventions
- [DEVELOPMENT_ROADMAP.md](./DEVELOPMENT_ROADMAP.md) — Phases 0–18 plan & Phase 1 detailed execution plan
- [QA_STRATEGY.md](./QA_STRATEGY.md) — Testing pyramid, isolation tests & quality gates
