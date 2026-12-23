# BuildMate — System & Monorepo Architecture

**Version:** 0.1.0 (Phase 0 Draft)
**Last Updated:** 2026-12-22

---

## 1. Architectural Style & Core Decisions

BuildMate uses a **Modular Monolith** backend (**NestJS**) paired with a **Multi-Portal Web Frontend** (**Next.js App Router**) inside a **pnpm + Turborepo monorepo**, backed by **PostgreSQL** via **Prisma ORM 7**.

### Why Modular Monolith First (Not Microservices)?
- Cross-domain ACID transactions are essential for checkout + stock reservation + split orders + payment verification + POS stock sync + settlement ledgers.
- One deployable API with strict module boundaries prevents premature distributed-systems failure modes (2PC, eventual-consistency oversells, duplicated auth).
- Clean domain module boundaries + ports/adapters (e.g., `PaymentProviderPort`, `StoragePort`, `SearchPort`, `NotificationPort`) allow extracting heavy modules (search indexing, notifications, PDF worker, image AI) into separate workers/services later without rewriting business logic.

---

## 2. High-Level System Diagram

```mermaid
flowchart TB
    subgraph Clients["Clients (Responsive Web / Future Mobile)"]
        WebCust["Customer Marketplace<br/>Next.js App Router"]
        WebSeller["Seller Dashboard & POS<br/>Next.js App Router"]
        WebSupplier["Supplier Portal<br/>Next.js App Router"]
        WebAdmin["Platform Admin Console<br/>Next.js App Router"]
    end

    subgraph Edge["Edge / API Gateway Layer"]
        RP["Reverse Proxy / CDN / WAF<br/>TLS, Rate Limit, Security Headers"]
    end

    subgraph Backend["NestJS API (Modular Monolith) — /api/v1"]
        AuthGuard["Auth, Session, RBAC &<br/>Tenant Isolation Layer"]
        Modules["Domain Modules<br/>(Catalogue, Offers, Inventory, Cart,<br/>Orders, POS, RFQ, Procurement, Finance, ...)"]
        Outbox["Transactional Outbox /<br/>Background Jobs Worker"]
    end

    subgraph Data["Data & Infrastructure"]
        PG["PostgreSQL 18<br/>(Prisma ORM 7 + @prisma/adapter-pg)"]
        Redis["Redis (Cache, Rate Limit,<br/>Queues, Session Lookup)"]
        S3Pub["S3 Public Bucket<br/>(Catalogue & Store Media)"]
        S3Priv["S3 Private Bucket<br/>(KYB, PoD, Evidence, Invoices)"]
    end

    subgraph External["External Providers (via Ports/Adapters)"]
        Pay["PayBridgeNP<br/>(Unified eSewa/Khalti/Fonepay)<br/>(+ Future International PSPs)"]
        Msg["Email / SMS / Push Providers"]
        PDF["PDF Generator Worker"]
    end

    Clients --> RP --> AuthGuard --> Modules
    Modules --> PG
    Modules --> Redis
    Modules --> S3Pub
    Modules --> S3Priv
    Modules --> Outbox
    Outbox --> Msg
    Outbox --> PDF
    Modules --> Pay
    Pay -. "Server Webhooks / Lookup Verify" .-> RP
```

---

## 3. Proposed Monorepo Directory Structure

```text
buildmate/
├── apps/
│   ├── web/                          # Next.js 16 (App Router, React 19, Tailwind CSS)
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── (marketplace)/    # Public & customer portal (SSR/RSC heavy)
│   │   │   │   ├── (auth)/           # Login, register, verify, reset password
│   │   │   │   ├── seller/           # Seller dashboard, inventory, orders, finance, staff
│   │   │   │   ├── pos/              # Dedicated low-distraction POS terminal layout
│   │   │   │   ├── supplier/         # Supplier portal (catalogues, RFQs, POs, invoices)
│   │   │   │   └── admin/            # Platform admin console (KYB, moderation, finance)
│   │   │   ├── components/           # App-level layout shells, nav, guards, feedback states
│   │   │   ├── features/             # Domain-sliced UI features (catalogue, cart, pos, rfq...)
│   │   │   ├── hooks/                # Reusable React hooks
│   │   │   ├── lib/                  # API client, auth helpers, formatting, i18n, decimal utils
│   │   │   ├── services/             # Typed API service wrappers per module
│   │   │   ├── types/                # Web-only view types
│   │   │   └── styles/               # Tailwind theme tokens, globals, print CSS (POS receipts)
│   │   └── tests/                    # Component & Playwright E2E tests
│   │
│   └── api/                          # NestJS API (REST /api/v1, Modular Monolith)
│       ├── src/
│       │   ├── common/
│       │   │   ├── decorators/       # @CurrentUser, @RequirePermissions, @TenantScope, @Public
│       │   │   ├── filters/          # Global exception filter (Prisma, Zod, HttpException)
│       │   │   ├── guards/           # JwtAuthGuard, PermissionsGuard, TenantAccessGuard, RolesGuard
│       │   │   ├── interceptors/     # ResponseEnvelope, CorrelationId, AuditLog, Idempotency
│       │   │   ├── pipes/            # ZodValidationPipe / Standard Schema integration
│       │   │   ├── policies/         # Reusable resource ownership/ABAC policy evaluators
│       │   │   ├── ports/            # StoragePort, SearchPort, PaymentProviderPort, NotificationPort
│       │   │   └── utils/            # Decimal helpers, pagination, slug, crypto, filename sanitizer
│       │   ├── config/               # Zod-validated env config & typed config modules
│       │   ├── database/             # PrismaService (Prisma 7 + @prisma/adapter-pg), transactions
│       │   ├── modules/
│       │   │   ├── auth/
│       │   │   ├── users/
│       │   │   ├── roles/
│       │   │   ├── permissions/
│       │   │   ├── organizations/    # Shared KYB/legal entity wrapper (pending OQ-01)
│       │   │   ├── sellers/
│       │   │   ├── stores/
│       │   │   ├── customers/
│       │   │   ├── suppliers/
│       │   │   ├── categories/
│       │   │   ├── brands/
│       │   │   ├── products/         # Master catalogue & moderation requests
│       │   │   ├── product-attributes/
│       │   │   ├── product-offers/
│       │   │   ├── search/           # PostgreSQL FTS/pg_trgm behind SearchPort
│       │   │   ├── inventory/        # Ledger, reservations, transfers, alerts
│       │   │   ├── warehouses/
│       │   │   ├── branches/
│       │   │   ├── cart/
│       │   │   ├── checkout/
│       │   │   ├── orders/           # Purchase + isolated SellerOrder state machine
│       │   │   ├── deliveries/       # Zones, rate cards, shipments, PoD, bulky freight quotes
│       │   │   ├── payments/         # Provider adapters (PayBridgeNP, COD, Bank Transfer)
│       │   │   ├── commissions/
│       │   │   ├── settlements/
│       │   │   ├── quotations/       # Multi-seller RFQ, negotiation, PDF export
│       │   │   ├── procurement/      # PR, PO, GRN, supplier invoices & payments
│       │   │   ├── pos/              # Registers, shifts, counter billing, receipts, returns
│       │   │   ├── reviews/
│       │   │   ├── disputes/
│       │   │   ├── notifications/    # In-app + outbox email/SMS dispatchers
│       │   │   ├── reports/
│       │   │   ├── subscriptions/    # Plan entitlements & quotas
│       │   │   ├── promotions/
│       │   │   ├── projects/         # Project BOQ lists & budget planner
│       │   │   ├── calculators/      # Deterministic material calculators
│       │   │   ├── i18n/             # Countries, currencies, tax rules, UOM conversions
│       │   │   ├── files/            # Upload validation & signed URL issuance
│       │   │   ├── audit/            # Immutable audit log writer & viewer
│       │   │   ├── health/           # /health/live, /health/ready
│       │   │   └── admin/            # Platform admin orchestration endpoints
│       │   ├── app.module.ts
│       │   └── main.ts
│       └── test/                     # API integration, concurrency & isolation tests
│
├── packages/
│   ├── shared-types/                 # Shared TS interfaces, API envelopes, enums
│   ├── validation/                   # Shared Zod schemas (single source of truth)
│   ├── shared-constants/             # Role codes, permission keys, status maps, UOM codes
│   ├── ui/                           # Accessible design-system primitives (Button, Dialog, Table...)
│   ├── eslint-config/                # Shared ESLint flat config
│   └── typescript-config/            # Base tsconfig presets (node-esm, nextjs, library)
├── prisma/
│   ├── schema.prisma                 # (Or multi-file prisma/schema/) Prisma 7 schema (no URL!)
│   ├── migrations/                   # Versioned SQL migrations incl. CHECK/GIN/partial indexes
│   └── seed/                         # Idempotent seeds (roles, permissions, Nepal config, 20 categories)
├── prisma.config.ts                  # Prisma ORM 7 central config (schema, migrations, seed, DB URL)
├── docs/                             # Architecture, PRD, SRS, DB, Workflows, RBAC, API, QA, Roadmap
├── .github/workflows/                # CI: lint, typecheck, test, migration check, build
├── docker-compose.yml                # Local PostgreSQL 18, Redis, MinIO (S3)
├── package.json                      # Root scripts & pnpm workspace metadata
├── pnpm-workspace.yaml
├── turbo.json
└── README.md
```

> **Decision (ADR-002) — `prisma/` placement:** Keep `prisma.config.ts`, `prisma/schema.prisma`, `prisma/migrations/`, and `prisma/seed/` at the **monorepo root** (matching §4 and simplifying `pnpm prisma ...` workflows). Generate the Prisma 7 client into `apps/api/src/generated/prisma` (finalized during Phase 1/2 build verification) and keep all domain modules importing strictly through `apps/api/src/database/PrismaService`.

---

## 4. Prisma ORM 7 Architecture Blueprint

Per verified **Prisma ORM 7** documentation (no Prisma 6 legacy patterns):

1. **Central Config (`prisma.config.ts` at root):**
   ```ts
   import 'dotenv/config';
   import { defineConfig, env } from 'prisma/config';

   export default defineConfig({
     schema: 'prisma/schema', // Multi-file schema folder supported, or 'prisma/schema.prisma'
     migrations: {
       path: 'prisma/migrations',
       seed: 'tsx prisma/seed/index.ts',
     },
     datasource: {
       url: env('DATABASE_URL'),
     },
   });
   ```
2. **Schema (`prisma/schema.prisma` — NO `url` inside `datasource`):**
   ```prisma
   datasource db {
     provider = "postgresql"
   }

   generator client {
     provider               = "prisma-client"
     output                 = "../apps/api/src/generated/prisma"
     moduleFormat           = "esm" // Matches NestJS 12 ESM (verify in Phase 1/2)
     generatedFileExtension = "ts"
     importFileExtension    = "ts"  // Verify vs ".js" during Phase 2 build/test
   }
   ```
   *(Important: Prisma 7 generator options `moduleFormat`, `generatedFileExtension`, and `importFileExtension` will be verified live against the installed `prisma@7.x` CLI + `nest build` + `vitest` in Phase 2 so there are zero runtime resolution surprises.)*
3. **Database Adapter (`apps/api/src/database/prisma.service.ts`):**
   - Uses `@prisma/adapter-pg` (`PrismaPg`) wrapping an explicitly configured `pg.Pool`:
     - `connectionTimeoutMillis: 5000` (critical because native `pg` defaults to `0` / infinite wait, unlike Prisma 6's built-in 5s timeout).
     - `idleTimeoutMillis: 30000`
     - `max: config.dbPoolMax` (tuned per deployment container).
   - Graceful `onModuleInit()` / `onModuleDestroy()` closing both PrismaClient and the underlying `pg.Pool`.
4. **Separation from Business Logic:**
   - Domain services never instantiate `PrismaClient` directly; they inject `PrismaService` (or module-specific repository services).
   - Transactional workflows pass a typed `TransactionClient` (`tx`) across domain service calls so checkout, inventory deduction, order creation, and ledger writes commit or roll back atomically.

---

## 5. Multi-Portal Next.js Frontend Architecture

- **Route Groups & Layouts:** Separate shell, navigation, auth guard, and branding density for:
  1. `/(marketplace)` — SEO-optimized SSR/ISR, fast product comparison, guest-friendly cart.
  2. `/seller` — Operational dashboard with branch switcher, KPI alerts, data tables, bulk actions.
  3. `/pos` — Focused full-viewport terminal layout optimized for barcode scanners, keyboard shortcuts, and 58mm/80mm thermal receipt printing (`@media print`).
  4. `/supplier` — Wholesale catalogue, RFQ response, PO/GRN fulfillment, receivables.
  5. `/admin` — Dense moderation queues, KYB document viewer (signed URLs), finance reconciliation, audit log explorer.
- **Server vs. Client Component Strategy:**
  - Server Components handle initial data fetching, SEO metadata, layout protection checks, and static chrome.
  - Client Components are isolated to interactive leaves: faceted filters, offer comparison sort, cart controls, barcode scanner input, RFQ builder, calculator widgets, forms, modals.
- **Backend Is the Authority:** Next.js middleware/route-group checks improve UX (redirects), **never** serve as the security boundary. Every API call is independently authenticated and authorized by NestJS.

---

## 6. Module Structure Inside `apps/api/src/modules/<domain>`

Every NestJS business module follows a consistent internal layout:

```text
modules/<domain>/
├── <domain>.module.ts
├── controllers/           # Thin HTTP layer: routes, decorators, DTO binding, status codes
├── services/              # Core business logic & transaction orchestration
├── repositories/          # Complex Prisma queries (always taking tenant context explicitly)
├── dto/                   # Zod schemas (re-exported/extended from packages/validation) & types
├── policies/              # Resource-level ownership/ABAC rules
├── mappers/               # Safe response serializers (never leak raw Prisma rows/secrets)
└── __tests__/             # Unit tests for services & policies
```

---

## 7. Security & Multi-Vendor Isolation Architecture

### 7.1 Threat Model & Primary Risks
| Risk | Attack Vector | Architectural Defense |
| :--- | :--- | :--- |
| **Cross-Tenant Data Leak (IDOR)** | Seller A calls `GET /api/v1/seller/orders/{orderIdOfB}` or sends `sellerId: B` in request body/query | **Never trust client `sellerId`/`storeId`/`ownerId`.** Derive active tenant exclusively from authenticated `Session` + verified `SellerMember` record. Every repository query adds `where: { sellerId: ctx.sellerId }` (composite scoping). Return `404` (not `403`) on missing/other-tenant IDs to prevent enumeration. |
| **Horizontal Order Leak** | Seller A queries a multi-seller `Purchase` and sees Seller B's items or total | Sellers only query `SellerOrder` (never parent `Purchase` financial totals or sibling `SellerOrder`s). Dedicated serializer masks customer fields not needed for fulfillment. |
| **Privilege Escalation** | `SELLER_SALES_STAFF` modifies permissions, invites `SELLER_OWNER`, or calls `/admin/*` | Separate `Platform` vs `Seller` vs `Supplier` permission namespaces; deny-by-default global `PermissionsGuard`; actors cannot grant permissions they don't hold. |
| **Payment Spoofing / Replay** | Attacker crafts fake redirect callback `?status=success` or replays webhook | Mandatory server-to-server gateway verification API call; verify HMAC signature + exact amount/currency + unique gateway reference; idempotent DB unique constraint on `(provider, providerRef)`. |
| **Overselling / Double Spend** | Concurrent online + POS checkout or parallel refund requests | PostgreSQL transaction with `SELECT ... FOR UPDATE` on `InventoryBalance` / `SellerWallet` rows ordered consistently by ID (deadlock prevention). |
| **Client Price / Commission Tampering** | Client sends `unitPrice: 1` or `discount: 9999` in checkout payload | Checkout DTO accepts only `{ offerId, qty, ... }` — server recomputes price, tier discount, tax, delivery fee, promo, and commission from authoritative DB rows. |
| **Malicious File Uploads** | Executable uploaded as KYC PDF or SVG XSS payload | Allowlist extensions + magic-byte sniffing, random UUID object keys, `Content-Disposition: attachment`, separate private bucket with short-lived signed URLs, zero direct SVG inline rendering for user uploads. |
| **Session Theft / CSRF** | XSS reading tokens or cross-site POST mutating state | Access token short-lived; refresh token in `HttpOnly`, `Secure`, `SameSite=Lax` cookie with server-side hash rotation & reuse detection; strict CORS origin allowlist; CSRF double-submit or custom-header check for cookie-authenticated mutations. |
| **SQL Injection / Mass Assignment** | Unsanitized dynamic filters or raw Prisma spread of `req.body` | Parameterized Prisma queries only; strict Zod `.strict()` schemas stripping unknown fields; explicit field allowlists in `select`/`data`. |
| **Sensitive Info Leakage** | Stack traces, Prisma errors, bank accounts, or KYB URLs leaked | Global exception filter mapping errors safely; response mapper allowlists; encryption at rest for payout/tax secrets; Pino log redaction rules. |

### 7.2 Defense-in-Depth: Optional PostgreSQL RLS
Application-layer tenant scoping + automated IDOR tests are **mandatory**. For sensitive tenant tables (`SellerOrder`, `InventoryBalance`, `StockMovement`, `PosSale`, `Settlement`, `SellerWallet`), Phase 18 will evaluate adding **PostgreSQL Row-Level Security (RLS)** policies keyed to `app.current_seller_id` as an additional safety net.

---

## 8. Cross-Cutting Technical Patterns

- **API Response Envelope:** Consistent JSON structure (`{ data, meta? }` for success, `{ error: { code, message, details?, requestId } }` for failures).
- **Idempotency:** `IdempotencyKey` table supporting checkout, payment webhook, refund, and settlement execution.
- **Transactional Outbox:** `OutboxEvent` row written in the same DB transaction as order/payment/KYB state changes; background worker dispatches email/SMS/in-app/search sync safely with retry + dead-letter status.
- **File Handling:** Presigned direct upload (or streaming proxy for small KYB files) → server verification (size + magic bytes + status transition) → private/public S3 bucket.
- **Caching:** Redis for hot read caches (category trees, country config, rate-limit counters, token revocation bloom/set); invalidate on writes. Never cache tenant-private data without `tenantId` in the cache key.
- **Observability:** Structured JSON logs (`requestId`, `userId`, `tenantId`, `route`, `durationMs`, redacted headers/bodies), `/health/live` & `/health/ready`, OpenTelemetry tracing ready.

---

## 9. Architecture Decision Records (Summary)

| ADR | Decision | Status | Rationale |
| :--- | :--- | :--- | :--- |
| **ADR-001** | Modular Monolith in NestJS (not microservices) | Proposed | ACID transactions across checkout, inventory, POS, and finance; simpler ops for MVP |
| **ADR-002** | Monorepo: `pnpm` workspaces + Turborepo; root `prisma/` + `prisma.config.ts` | Proposed | Matches prompt structure, fast cached builds, Prisma 7 CLI conventions |
| **ADR-003** | Prisma ORM 7 + `@prisma/adapter-pg` + PostgreSQL 18 | Required | Mandatory per spec; Rust-free client + explicit pool timeouts |
| **ADR-004** | Shared Zod schemas (`packages/validation`) with NestJS Standard Schema | Proposed | Zero duplicated validation logic across Next.js and NestJS |
| **ADR-005** | `Decimal(18, 4)` for all monetary & fractional inventory quantities | Required | Eliminates floating-point rounding bugs in tax, commission, and meter/kg stock |
| **ADR-006** | MasterProduct vs SellerOffer separation + immutable global specs | Required | Enables multi-seller price comparison and protects catalogue integrity |
| **ADR-007** | Append-only ledgers for `StockMovement`, `PaymentTransaction`, `OrderStatusHistory`, `AuditLog` | Required | Complete forensic auditability and reconciliation |
| **ADR-008** | Ports & Adapters for Payments, Storage, Search, Notifications, PDF | Proposed | Clean Nepal-first launch with zero rewrite for international expansion |
| **ADR-009** | PostgreSQL FTS + `pg_trgm` for launch search (abstracted via `SearchPort`) | Proposed | Avoids extra infra in early phases while supporting SKU/brand/typo search |
| **ADR-010** | Dual-portal separation with strict backend tenant context derivation | Required | Eliminates entire classes of IDOR and cross-seller data leakage |
