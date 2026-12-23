# BuildMate — Development Roadmap & Phase 1 Plan

**Version:** 0.1.0 (Phase 0 Draft)
**Last Updated:** 2026-12-22

> **Execution Rule:** Complete, verify (lint + typecheck + tests + build), and keep the repository green at the end of **every phase** before starting the next. Never build placeholder logic and mark it done.

---

## 1. Master Phased Roadmap (Phases 0–18)

| Phase | Title | Core Deliverables | Exit Gate / Verification |
| :---: | :--- | :--- | :--- |
| **0** | **Requirements Analysis & Docs** *(Current)* | PRD, SRS, Architecture, DB Design, Workflows, RBAC, API blueprint, Roadmap, QA Strategy, open questions | Stakeholder review & approval of open rules (`OQ-01`–`OQ-18`) |
| **1** | **Monorepo Initialization & Config** | pnpm + Turborepo setup, `apps/web` (Next.js 16), `apps/api` (NestJS), shared packages (`shared-types`, `validation`, `shared-constants`, `eslint-config`, `typescript-config`, `ui`), `docker-compose.yml` (PG 18, Redis, MinIO), CI pipeline, `/health/live` | `pnpm install`, `lint`, `typecheck`, `build`, `test` all pass; Next.js & NestJS boot cleanly |
| **2** | **Database Foundation & Prisma ORM 7** | `prisma.config.ts`, `prisma/schema.prisma` (core Identity/Org/I18N/Category/Catalogue tables first + incremental migrations), `@prisma/adapter-pg` `PrismaService`, PG extensions (`pg_trgm`), `seed/` (roles, permissions, Nepal country/currency/VAT/UOM, 20 categories), `/health/ready` | Clean DB migrate from zero, idempotent seed runs twice cleanly, pool timeout verified |
| **3** | **Auth, Users, Roles & Permissions** | Registration, Argon2id hashing, email verification, login/refresh rotation/logout, password reset, global guards (`JwtAuthGuard`, `PermissionsGuard`, `TenantAccessGuard`), RBAC/ABAC policies, `AuditLog` writer, auth UI pages | Unit + API tests for token rotation, reuse detection, lockout, deny-by-default RBAC |
| **4** | **Seller & Supplier Registration + KYB** | `Organization`/`Seller`/`Supplier` onboarding, private S3/MinIO doc upload + magic-byte validation + signed URLs, admin KYB review queue, approval/rejection/info-request/suspension flows | Non-approved seller blocked from publishing; private docs inaccessible without signed URL |
| **5** | **Shared Master Catalogue** | 20-category tree, `Brand`, `Manufacturer`, dynamic typed `ProductAttribute`s, `MasterProduct` & `ProductVariant`, duplicate detection, `ProductSubmission` moderation queue, admin catalogue UI | Duplicate detection tests; seller cannot mutate approved global specs |
| **6** | **Seller Storefronts & Product Offers** | Store profile/slug/logo/banner/policies, `Branch`, `SellerOffer` (MOQ, unit conversion, condition, tiered pricing), offer comparison query, seller dashboard offers UI | Multiple sellers offer same master product with independent prices; unique SKU enforced |
| **7** | **Customer Marketplace & Discovery** | Public SSR homepage, category tree pages, faceted search (`pg_trgm` + PG FTS behind `SearchPort`), autocomplete, search history, recently viewed, PDP with side-by-side offers, storefront page | Responsive + WCAG AA smoke checks; attribute filter & typo search tests |
| **8** | **Cart & Multi-Seller Checkout** | Guest + user cart merge, seller grouping, authoritative server pricing/tax/promo/delivery preview, idempotent split-order checkout (`Purchase` → N `SellerOrder`s), stock reservation | Client price-tamper rejected; multi-seller checkout creates isolated orders |
| **9** | **Order Management & Seller Delivery** | Full `SellerOrder` state machine + `OrderStatusHistory`, delivery zones/rates/free-delivery/pickup codes, bulky freight quote flow, shipment tracking, private PoD upload, order UIs | Invalid state transitions blocked; **IDOR test: Seller A cannot view/update Seller B order** |
| **10** | **Inventory, Branches & Warehouses** | Multi-warehouse `InventoryBalance` in `baseUnit`, append-only `StockMovement`, receiving, adjustments, inter-warehouse transfers, damaged stock, low-stock alerts, valuation, reservation expiry job | Concurrent checkout race test → **0 oversells**; ledger sum equals balance |
| **11** | **POS & Physical Shop Sales** | Dedicated `/pos` terminal UI, barcode/SKU scan, split payments, thermal 58/80mm + VAT receipt print, shifts/cash register variance, returns, staff reports | POS sale deducts same `InventoryBalance` as online; concurrent POS + online race safe |
| **12** | **Quotations & Bulk Purchasing** | Single/multi-seller RFQ, isolated seller invites, revisions/negotiation, comparison view, PDF generation, accept & convert to locked order | Seller A cannot see Seller B bid/messages; expired quote rejected |
| **13** | **Payments, Commissions & Settlements** | Payment provider adapters (`PayBridgeNP`, `BANK_TRANSFER`, `COD`), raw-body HMAC-SHA256 webhook verification + idempotency, commission precedence engine, `SellerWallet` + ledger, refunds, settlement batches, finance UIs | Forged/replayed callback rejected; commission/VAT/refund math verified with `Decimal` precision |
| **14** | **Supplier & Procurement** | Supplier portal (`/supplier`), wholesale catalogues, PR → supplier RFQ → PO → partial/full GRN → 3-way invoice → supplier payments, inventory cost update | GRN updates warehouse stock & `avgUnitCost`; supplier data strictly isolated |
| **15** | **Reviews, Disputes & Notifications** | Verified-purchase reviews + moderation, disputes + private evidence + settlement hold + admin resolution, transactional outbox + in-app/email/SMS adapters + preferences | Unpurchased user blocked from review; dispute freezes seller payout |
| **16** | **Smart Shopping & Project Tools** | Deterministic material calculators (cement/sand/brick/paint/tile), project BOQ lists + budget planner + cart/RFQ export, compatibility & alternatives, optional image ID adapter | Formulas unit-tested with clear "Estimate Only" disclaimer |
| **17** | **Internationalization & Regional Config** | Full `en`/`ne` message extraction, dynamic `CountryConfig` address/phone/currency/tax/payment selectors, metric↔imperial display conversion, FX snapshot support | Switch country/locale/units without hardcoded branch logic |
| **18** | **Security, Performance & E2E Hardening** | Full OWASP audit, optional PG RLS evaluation, comprehensive IDOR matrix, k6 load tests, full Playwright E2E suite across 4 portals, backup/restore drill, deployment docs | 0 critical/high security findings; all 10 mandatory scenarios green in CI |

---

## 2. Detailed Phase 1 Implementation Plan (Monorepo Initialization)

**Goal:** Establish a clean, buildable, strictly typed monorepo foundation with zero premature business logic.

### Step-by-Step Tasks
1. **Verify exact compatible versions before writing `package.json`:**
   - Check latest stable `nest` (`@nestjs/core@12` vs `11` fallback if any peer issue with Prisma 7/TypeScript 6), `next@16`, `react@19`, `tailwindcss`, `prisma@7`, `@prisma/client@7`, `@prisma/adapter-pg`, `zod`, `turbo`, `vitest`, `eslint`.
   - Document final pinned versions in root `package.json` and note any compatibility decision.
2. **Initialize Root Workspace:**
   - `package.json` (private, `packageManager: "pnpm@11.10.0"`, `engines: { node: ">=22.12.0" }`).
   - `pnpm-workspace.yaml` (`apps/*`, `packages/*`).
   - `turbo.json` (`build`, `dev`, `lint`, `typecheck`, `test`, `clean` tasks with proper dependency graph & caching).
   - `.gitignore`, `.editorconfig`, `.prettierrc`, `.env.example` (zero secrets).
3. **Create Shared Packages (`packages/`):**
   - `typescript-config`: `base.json`, `nextjs.json`, `nestjs.json`, `library.json`.
   - `eslint-config`: shared flat ESLint config for TS, Next.js, and Node/NestJS.
   - `shared-constants`: initial domain constants (roles, permission keys, status enums, Nepal defaults).
   - `shared-types`: API envelope types, pagination meta, error codes, currency/decimal string type aliases.
   - `validation`: base Zod primitives (UUID, email, pagination, decimal string, password rules).
   - `ui`: minimal accessible Tailwind component foundation (e.g., `Button`, `Input`, `Card`, `Badge`, `Skeleton`, `EmptyState` using `cn()` helper).
4. **Scaffold `apps/api` (NestJS):**
   - Modular bootstrap (`main.ts`, `app.module.ts`).
   - Global URI versioning (`/api/v1`), Helmet, strict CORS from env, request correlation ID, global exception filter, response envelope interceptor.
   - `config/` module with Zod environment validation (fails fast on missing required vars).
   - `modules/health/` (`GET /api/v1/health/live`).
   - Placeholder-free Vitest unit test + Supertest e2e smoke test.
5. **Scaffold `apps/web` (Next.js App Router + Tailwind CSS):**
   - App Router layout with Tailwind design tokens (`styles/`), root error/loading/not-found states.
   - Route-group skeleton layouts for `/(marketplace)`, `/seller`, `/pos`, `/supplier`, `/admin` (clean navigation shells & brand identity, honest "Phase X module" state—no fake metrics!).
   - Typed API client in `lib/api-client.ts` reading `NEXT_PUBLIC_API_URL`.
6. **Local Infrastructure (`docker-compose.yml`):**
   - PostgreSQL 18 (healthcheck, named volume).
   - Redis 7+ (healthcheck).
   - MinIO (S3-compatible, auto-create `buildmate-public` and `buildmate-private` buckets via init container).
   - Also document using local `psql` 18.6 directly when Docker isn't running.
7. **CI Workflow (`.github/workflows/ci.yml`):**
   - `pnpm install --frozen-lockfile` → `lint` → `typecheck` → `test` → `build`.
8. **Phase 1 Verification:**
   - Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.
   - Start API and verify `GET /api/v1/health/live` returns `{ data: { status: "ok" }, meta: { requestId: ... } }`.
   - Start Web and verify responsive homepage renders cleanly with zero console/hydration errors.

---

## 3. Delivery Risks & Mitigations

| Risk | Severity | Mitigation |
| :--- | :---: | :--- |
| **NestJS 12 ESM + TypeScript 6 + Prisma 7 interop friction** | High | Validate exact resolution (`tsc`, `nest build`, `vitest`, `tsx`) in Phase 1–2 before writing business modules; keep NestJS 11 CJS fallback documented only if a hard blocker occurs. |
| **Scope bloat across 18 phases** | High | Strict phase gates; ship thin vertical slices; defer optional features (CV image search, offline POS, native apps) to late phases. |
| **Financial / tax compliance bugs in Nepal** | High | Confirm `OQ-03`–`OQ-06` and `OQ-12` before Phase 13; verify sandbox flows for eSewa, Khalti, and connectIPS directly against live merchant specs. |
| **Multi-tenant data leaks** | Critical | Build `TenantAccessGuard`, repository scoping helpers, and automated cross-tenant IDOR tests starting in Phase 3 (not bolted on at Phase 18). |
