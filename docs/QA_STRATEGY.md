# BuildMate — QA, Testing & Security Verification Strategy

**Version:** 0.1.0 (Phase 0 Draft)
**Last Updated:** 2026-12-22

---

## 1. Quality Philosophy

In a multi-vendor financial and inventory marketplace, "works on the happy path" is unacceptable. Quality gates prioritize:
1. **Zero cross-tenant data leakage** (Seller A ↔ Seller B, Supplier A ↔ Supplier B, Customer A ↔ Customer B).
2. **Zero overselling** across concurrent online and physical POS channels.
3. **Exact financial integrity** (`Decimal` math, server-verified payments, balanced ledgers).
4. **Resilient UX** (loading, empty, error, offline/retry, responsive, accessible states).

---

## 2. Testing Pyramid & Tooling

| Layer | Tooling | Scope & Target | Runs When |
| :--- | :--- | :--- | :--- |
| **Static Analysis** | TypeScript strict, ESLint, Prettier, secret scan | Type safety, unused vars, banned `Float` money patterns, no hardcoded secrets | Every commit / CI |
| **Unit Tests** | Vitest | Domain calculators, commission precedence, VAT/tax math, unit conversions, state-machine transition guards, Zod schemas, RBAC policy evaluators | Every commit / CI |
| **Integration Tests (DB)** | Vitest + real PostgreSQL 18 test DB (migrated cleanly) | Prisma 7 queries, constraints, CHECK/UNIQUE invariants, transactions, `StockMovement` ledger balance, `SELECT ... FOR UPDATE` concurrency | Every PR / phase gate |
| **API / Contract Tests** | Supertest + NestJS TestingModule | Auth/session flows, DTO validation, response envelopes, rate limiting, **IDOR & RBAC matrix**, idempotency keys, webhook signature rejection | Every PR / phase gate |
| **E2E & UI Tests** | Playwright + `@axe-core/playwright` | Critical cross-portal flows, responsive viewports (`375px`, `768px`, `1280px`), WCAG 2.1 AA checks, loading/empty/error states | Phase gates / nightly / pre-release |
| **Load & Race Tests** | k6 + parallel Promise integration tests | Checkout spikes, POS burst scans, last-unit inventory race, search latency p95 | Phase 10, 11, 18 |

---

## 3. Mandatory Core Test Scenarios (Expanded)

These 10 business-critical scenarios from the project specification **must** have automated integration/API/E2E coverage:

| # | Scenario | Verification Assertions | Test Type |
| :---: | :--- | :--- | :--- |
| **1** | **Seller A cannot access Seller B's inventory** | Seller A calls `GET/PATCH /seller/inventory/*` with Seller B's `warehouseId`, `balanceId`, `variantId`, and forged `X-Active-Seller-Id: B` → receives `404`/`403`; zero bytes of Seller B stock leaked; zero mutation. | API + Integration |
| **2** | **Seller A cannot access Seller B's orders** | Seller A calls `GET/POST /seller/orders/:orderOfB/*`, tries fetching parent `Purchase` ID of a split order → blocked; Seller A sees only own line items and masked customer delivery info. | API + Integration |
| **3** | **Multiple sellers offer same MasterProduct** | Sellers A and B attach `SellerOffer`s to the same approved `MasterProduct` + `ProductVariant` → single master row exists; specs are shared; seller edit attempt on master spec is denied (`403`). | Integration + API |
| **4** | **Seller-specific pricing is independent** | Seller A updates `unitPrice`, `moq`, `OfferPriceTier`, and `warranty` → Seller B's offer and historical `OrderItem` snapshots remain untouched. | Integration + API |
| **5** | **Customer purchases from multiple sellers in one checkout** | Cart has items from Seller A (VAT-registered) + Seller B (PAN-only) → 1 `Purchase` + 2 `SellerOrder`s created atomically; tax, freight, and pro-rata promo calculated accurately; client-tampered price ignored. | Integration + E2E |
| **6** | **Seller orders remain isolated** | Seller A rejects or ships their `SellerOrder` → Seller B's `SellerOrder` status, fulfillment, and settlement remain completely unaffected; Seller A cannot infer Seller B's items or subtotal. | Integration + API |
| **7** | **Stock cannot be oversold** | Fire 10 concurrent checkouts for qty `1` when `availableQty = 3` → **exact 3 succeed**, 7 fail with `409 INSUFFICIENT_STOCK`; `onHand - reserved - damaged == 0`; `StockMovement` sum matches balance exactly. | Concurrency Integration |
| **8** | **Physical POS sales update online availability** | `onHand = 5`. POS sells `3` → online cart requesting `3` fails (`available = 2`). Race 1 POS sale + 1 online checkout for last `1` unit → **exactly 1 succeeds**. | Concurrency Integration + E2E |
| **9** | **Commission calculated correctly** | Test full precedence (`Seller override > Category > Subscription > Default`), `PERCENT`, `FIXED`, `HYBRID`, rounding edge cases (`.005`, paisa), and VAT-on-commission (per `OQ-12`). | Unit + Integration |
| **10** | **Refunds & settlements maintain correct financial records** | Full + partial return/refund, dispute hold/release, COD commission offset, settlement payout batch → `SUM(SellerLedgerEntry)` equals `SellerWallet` buckets; zero float drift; duplicate webhook/payout call is idempotent. | Integration |

---

## 4. Security & Multi-Tenant Attack Test Matrix

Every phase adding protected endpoints extends this matrix:
- **IDOR / Tenant Swap:** Replace path ID, query param, JSON body `sellerId`/`storeId`/`ownerId`/`branchId`/`warehouseId`/`supplierId`, and `X-Active-Seller-Id` header.
- **Role / Vertical Escalation:** `SALES_STAFF` hits payout account edit, `SELLER_MANAGER` hits `POST /admin/*`, `ADMIN` tries editing `SUPER_ADMIN`.
- **Mass Assignment:** Inject unexpected fields (`status: "APPROVED"`, `role: "SUPER_ADMIN"`, `unitPrice: "0.01"`, `isVerified: true`) into `POST`/`PATCH` payloads → rejected by strict Zod validation.
- **Auth & Session Hardening:** Expired JWT, tampered signature, revoked refresh token reuse (must revoke full token family!), password reset token reuse, brute-force lockout, non-enumerating forgot-password response.
- **Payment Security:** Unsigned webhook, wrong HMAC, mismatched amount (`100` vs `1000`), mismatched currency, replayed `providerRef`, client redirect claiming `status=success` without gateway lookup confirmation.
- **File Upload Security:** Disguised `.exe` renamed to `.pdf`, SVG containing `<script>`, oversized file, path-traversal filename (`../../etc/passwd`), direct unauthenticated access attempt to private KYB/PoD bucket key.
- **RFQ Isolation:** Seller A tries reading Seller B's `Quotation` ID or `QuotationMessage` thread on the same RFQ.
- **Review Integrity:** User without `DELIVERED` order attempts to post a verified review.

---

## 5. Non-Functional Verification Checklist

- **Database Migrations:** Fresh empty DB runs all migrations + idempotent seed (`seed` executed twice produces identical row counts, zero duplicate errors).
- **UI States:** Every async page/table verifies **loading** (skeleton), **empty** (actionable CTA), **error** (recoverable message + retry), and **success** feedback.
- **Responsive Viewports:** `375×812` (mobile), `768×1024` (tablet), `1280×800` (desktop), `1440×900` (wide desktop + POS).
- **Accessibility:** Keyboard-only checkout & POS navigation, ARIA roles/labels, color contrast ≥ 4.5:1, `axe-core` zero serious/critical violations.
- **Performance Targets (Phase 18 k6):** Standard reads p95 `< 300ms`, search/checkout p95 `< 600ms`, zero 5xx errors under sustained baseline load.

---

## 6. Defect Severity & Release Gate Policy

| Severity | Definition | Gate |
| :--- | :--- | :--- |
| **P0 — Critical** | Cross-tenant leak, payment spoof, oversell, financial ledger mismatch, data loss, auth bypass | **Blocks all merges & releases immediately** |
| **P1 — High** | Broken core workflow (checkout/POS/RFQ/KYB), invalid state transition, major UI block | **Blocks phase completion** |
| **P2 — Medium** | Minor workflow friction, non-blocking validation mismatch, responsive glitch | Tracked; fix before next milestone |
| **P3 — Low** | Cosmetic polish, copy tweak | Backlog |

---

## 7. CI Quality Gate (Enforced Every Phase)

1. `pnpm lint` — passes with 0 errors.
2. `pnpm typecheck` — passes across all apps & packages.
3. `pnpm test` — all unit + integration tests pass against clean PostgreSQL 18.
4. `pnpm build` — `apps/api`, `apps/web`, and shared packages build cleanly.
5. `prisma migrate deploy` + `prisma db seed` (x2 idempotency) — passes starting Phase 2.
