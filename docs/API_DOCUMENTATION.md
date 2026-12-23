# BuildMate — REST API Documentation & Conventions (Blueprint)

**Version:** 0.1.0 (Phase 0 Draft — Blueprint; live OpenAPI/Swagger generated per phase)
**Base Path:** `/api/v1`
**Format:** JSON (UTF-8), `multipart/form-data` only for direct uploads
**Last Updated:** 2026-12-22

---

## 1. API Design Conventions

### 1.1 Versioning
- URI versioning enabled globally in NestJS: `/api/v1/...`.
- Breaking changes introduce `/api/v2/...`; additive optional fields remain backward-compatible within `v1`.

### 1.2 Standard Response Envelope

**Success (single resource):**
```json
{
  "data": { "id": "...", "name": "..." },
  "meta": { "requestId": "req_01j..." }
}
```

**Success (paginated list):**
```json
{
  "data": [],
  "meta": {
    "requestId": "req_01j...",
    "page": 1,
    "limit": 20,
    "total": 142,
    "totalPages": 8,
    "hasNextPage": true
  }
}
```
*(Cursor pagination `nextCursor` used for append-only high-volume feeds: `StockMovement`, `AuditLog`, `Notifications`.)*

**Error:**
```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Requested quantity exceeds available stock for one or more items.",
    "details": [
      { "offerId": "...", "requestedQty": "5", "availableQty": "2" }
    ],
    "requestId": "req_01j..."
  }
}
```

### 1.3 Query Parameters (Lists)
- `?page=1&limit=20` (`limit` capped at `100`).
- `?sort=price:asc` (strictly validated against per-endpoint allowlist).
- `?q=...` (search query, length-bounded).
- Domain filters e.g. `?categoryId=...&brandId=...&minPrice=100&maxPrice=5000&attr[voltage]=220V`.

### 1.4 Monetary & Decimal Serialization
- All `Decimal` monetary and fractional quantity fields are serialized as **strings** (e.g., `"1450.5000"`)—never IEEE-754 floats—to avoid precision loss in JavaScript clients.

### 1.5 Auth, Tenant & Safety Headers
- `Authorization: Bearer <accessToken>` (short-lived JWT).
- Refresh token managed via `HttpOnly; Secure; SameSite=Lax` cookie (`/api/v1/auth/refresh`).
- `X-Active-Seller-Id: <uuid>` (validated strictly against authenticated user's `SellerMember` records).
- `X-Active-Supplier-Id: <uuid>` (validated strictly against `SupplierMember`).
- `Idempotency-Key: <uuid>` (required on `POST /checkout`, `POST /pos/sales`, `POST /payments/:id/refund`, `POST /admin/settlements/:id/execute`).
- `X-Request-Id`: echoed or generated per request for tracing.

### 1.6 Rate Limiting Tiers (Redis-backed)
| Route Group | Default Limit |
| :--- | :--- |
| Auth (`/auth/login`, `/register`, `/forgot-password`, `/verify`) | Strict (e.g., 5–10 req/min per IP + identifier) |
| Public catalogue & search | Moderate (e.g., 120 req/min per IP) |
| Checkout, RFQ, file upload | Protected (e.g., 20 req/min per user) |
| Payment webhooks | Provider signature check + IP/rate guard |
| POS terminal endpoints | High throughput (e.g., 300 req/min per staff/register) |

---

## 2. Endpoint Catalogue by Module (High-Level Blueprint)

| Module | Prefix | Example Key Endpoints |
| :--- | :--- | :--- |
| **Health** | `/health` | `GET /live`, `GET /ready` |
| **Auth** | `/auth` | `POST /register`, `/login`, `/refresh`, `/logout`, `/logout-all`, `/verify-email`, `/forgot-password`, `/reset-password`, `GET /me` |
| **Users / Roles** | `/users`, `/admin/roles` | `GET/PATCH /users/me`, `GET/POST /admin/roles`, `PUT /admin/roles/:id/permissions` |
| **Addresses** | `/addresses` | `GET/POST/PATCH/DELETE /addresses` (country-schema validated) |
| **Seller Onboarding** | `/sellers/applications` | `POST /`, `POST /:id/documents`, `POST /:id/submit`, `GET /mine` |
| **Admin KYB** | `/admin/sellers` | `GET /`, `GET /:id`, `POST /:id/review`, `POST /:id/suspend`, `GET /documents/:docId/signed-url` |
| **Stores (Public)** | `/stores` | `GET /:slug`, `GET /:slug/offers`, `GET /:slug/reviews` |
| **Seller Store & Org** | `/seller/store`, `/seller/branches`, `/seller/warehouses`, `/seller/staff` | CRUD scoped to active verified `Seller` |
| **Categories & Brands** | `/categories`, `/brands`, `/manufacturers` | `GET /categories/tree`, `GET /:slug/attributes`; `/admin/*` mutations |
| **Master Catalogue** | `/products` | `GET /`, `GET /:slug`, `GET /:id/offers`, `GET /:id/compatibility`; `POST /seller/product-submissions`, `POST /admin/product-submissions/:id/review` |
| **Seller Offers** | `/seller/offers` | `GET /`, `POST /`, `PATCH /:id`, `POST /:id/tiers`, `PATCH /:id/status` |
| **Search** | `/search` | `GET /products`, `GET /autocomplete`, `GET/DELETE /history`, `GET /recently-viewed` |
| **Inventory** | `/seller/inventory` | `GET /balances`, `POST /receive`, `POST /adjust`, `POST /transfers`, `POST /transfers/:id/receive`, `GET /movements`, `GET /alerts` |
| **Cart & Checkout** | `/cart`, `/checkout` | `GET /cart`, `POST /cart/items`, `PATCH/DELETE /cart/items/:id`, `POST /cart/merge`, `POST /checkout/preview`, `POST /checkout` |
| **Customer Orders** | `/orders` | `GET /`, `GET /:purchaseNumber`, `POST /seller-orders/:id/cancel`, `POST /seller-orders/:id/accept-delivery-quote`, `POST /seller-orders/:id/return-request` |
| **Seller Orders & Delivery** | `/seller/orders`, `/seller/delivery-zones` | `GET /seller/orders`, `GET /:id`, `POST /:id/transition`, `POST /:id/quote-delivery`, `POST /:id/shipments`, `POST /shipments/:id/pod` |
| **Payments & Webhooks** | `/payments`, `/webhooks/payments` | `POST /payments/:id/initiate`, `POST /payments/:id/verify`, `POST /webhooks/payments/:provider` |
| **Finance & Settlements** | `/seller/finance`, `/admin/commissions`, `/admin/settlements` | `GET /seller/finance/summary`, `/ledger`, `/settlements`; CRUD commission rules; generate/approve/execute settlements |
| **Quotations (RFQ)** | `/rfqs`, `/seller/rfqs` | `POST /rfqs`, `GET /rfqs/:id`, `POST /seller/rfqs/:id/quotes`, `POST /rfqs/:id/quotes/:qId/revise`, `/accept`, `/convert`, `GET /quotes/:qId/pdf` |
| **POS** | `/seller/pos` | `POST /shifts/open`, `POST /shifts/:id/close`, `POST /sales`, `GET /sales/:id/receipt`, `POST /sales/:id/returns`, `GET /reports/daily` |
| **Procurement** | `/seller/procurement`, `/supplier` | `POST /purchase-requests`, `POST /purchase-orders`, `POST /purchase-orders/:id/grn`, `POST /invoices`, `POST /payments`; `/supplier/catalogue`, `/supplier/orders` |
| **Reviews & Disputes** | `/reviews`, `/disputes`, `/admin/disputes` | `POST /reviews`, `POST /disputes`, `POST /disputes/:id/evidence`, `POST /admin/disputes/:id/resolve` |
| **Notifications** | `/notifications` | `GET /`, `PATCH /:id/read`, `PATCH /read-all`, `PUT /preferences` |
| **Smart Tools** | `/calculators`, `/projects` | `GET /calculators`, `POST /calculators/:slug/estimate`, CRUD `/projects`, `POST /projects/:id/to-cart`, `POST /projects/:id/to-rfq` |
| **I18N / Config** | `/config/regions` | `GET /countries`, `GET /countries/:code/units`, `GET /currencies` |
| **Audit Logs** | `/admin/audit-logs`, `/seller/audit-logs` | Read-only cursor-paginated forensic logs |

---

## 3. OpenAPI Strategy
Starting in **Phase 1/2**, the NestJS API exposes an auto-generated OpenAPI 3.1 spec (disabled or auth-protected in production if desired) derived from Zod/Standard Schema DTO definitions so frontend types and QA contract tests stay synced.
