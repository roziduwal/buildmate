# BuildMate — User Roles, Permissions & Tenant Isolation

**Version:** 0.1.0 (Phase 0 Draft)
**Last Updated:** 2026-12-22

---

## 1. Access Control Model

BuildMate enforces **Hybrid RBAC + Scope-Based ABAC (Attribute-Based Access Control)**:
1. **Authentication:** Verified user identity + active non-revoked session.
2. **Permission Check (RBAC):** Does the actor hold the required permission key (e.g., `orders:seller_order:update_status`)?
3. **Scope / Tenant Check (ABAC):** Does the actor belong to the owning `sellerId` / `supplierId` / `branchId` / `userId` of the target resource?
4. **Business State Check:** Is the entity in a valid state for this action (e.g., seller is `APPROVED`, shift is `OPEN`)?

> **Deny by Default:** Every API route requires authentication and explicit permission metadata unless decorated with `@Public()`.

---

## 2. Role Taxonomy (20 Roles, Disambiguated)

Note: The prompt listed `Finance Staff` under both Platform Administration and Seller Organization (`OQ-02`). They are strictly separated by namespace and code below.

### 2.1 Platform Administration (`scope = PLATFORM`)
| Role Code | Display Name | Responsibility Summary |
| :--- | :--- | :--- |
| `SUPER_ADMIN` | Super Admin | Full platform control, role/permission management, system config, regional tax/currency settings, emergency overrides (all audited) |
| `ADMIN` | Admin | Operational management of sellers, suppliers, customers, catalogue, orders, disputes, promotions; cannot alter `SUPER_ADMIN` accounts or core security keys |
| `VERIFICATION_STAFF` | Verification Staff | Review Seller & Supplier KYB applications, view private KYB docs (audited), approve/reject/request info |
| `PLATFORM_FINANCE_STAFF` | Platform Finance Staff | Payments monitoring, bank transfer verification, commission rules, settlement batch approvals, payouts, refunds, reconciliation |
| `SUPPORT_STAFF` | Support Staff | Customer/seller ticket handling, order lookup (masked payout data), dispute mediation, review moderation escalation |
| `PRODUCT_MODERATOR` | Product Moderator | Master catalogue curation, categories/brands/attributes, duplicate merging, approving seller `ProductSubmission`s, review moderation |

### 2.2 Seller Organization (`scope = SELLER`, bound via `SellerMember`)
| Role Code | Display Name | Responsibility Summary |
| :--- | :--- | :--- |
| `SELLER_OWNER` | Seller Owner | Full control over own seller org: store settings, payout accounts, staff management, subscriptions, finance, POS, procurement, orders, inventory |
| `SELLER_MANAGER` | Seller Manager | Day-to-day store/branch ops: offers, inventory, orders, RFQs, POS, staff scheduling, reports (no payout bank edit or owner transfer) |
| `INVENTORY_MANAGER` | Inventory Manager | Warehouses, stock receipts, adjustments, transfers, damage write-offs, low-stock alerts, procurement PRs/GRNs |
| `SALES_STAFF` | Sales Staff | POS terminal billing, customer lookup/creation, limited discounts, draft quotations (no cost price edit, no payout/bank access) |
| `SELLER_FINANCE_STAFF` | Seller Finance Staff | View seller statements, commissions, settlements, invoices, POS cash reconciliation, procurement invoices & supplier payments |
| `ORDER_MANAGER` | Order Manager | View/process own `SellerOrder`s, accept/reject, pack, create shipments, assign drivers, upload PoD, handle return intake |

### 2.3 Marketplace Customers (`scope = CUSTOMER`)
| Role Code | Display Name | Responsibility Summary |
| :--- | :--- | :--- |
| `INDIVIDUAL_CUSTOMER` | Individual Customer | Browse, search, cart, checkout, orders, reviews, disputes, RFQs, calculators, personal project lists |
| `BUSINESS_CUSTOMER` | Business Customer | Same + company profile (`BusinessProfile`), PAN/VAT invoice capture, bank-transfer/PO workflows |
| `CONTRACTOR` | Contractor | Same + multi-site project BOQ lists, bulk multi-seller RFQs, saved delivery sites |
| `PROFESSIONAL_BUYER` | Professional Buyer | Same + institutional/team procurement requests, volume quotation comparisons |

### 2.4 Suppliers (`scope = SUPPLIER`, bound via `SupplierMember`)
| Role Code | Display Name | Responsibility Summary |
| :--- | :--- | :--- |
| `MANUFACTURER` | Manufacturer | Supplier org owner (manufacturer tier): wholesale catalogue, RFQs, POs, invoices, supplier staff management |
| `WHOLESALER` | Wholesaler | Supplier org owner (wholesaler tier): wholesale catalogue, tiered pricing, RFQs, POs, invoices, staff management |
| `DISTRIBUTOR` | Distributor | Supplier org owner (distributor tier): wholesale catalogue, regional fulfillment, RFQs, POs, invoices, staff management |
| `SUPPLIER_STAFF` | Supplier Staff | Operational supplier member: catalogue updates, RFQ responses, PO dispatch, GRN/invoice submission (no payout/owner changes) |

*(A single `User` account may simultaneously hold a `CUSTOMER` role plus a `SellerMember` or `SupplierMember` assignment—for example, a hardware shop owner purchasing supplies or acting as a buyer. Active workspace context is explicitly selected and validated per request.)*

---

## 3. Permission Naming Convention

Format: `<domain>:<resource>:<action>` (all lowercase, colon-delimited).

Examples:
- `auth:session:manage_own`
- `admin:roles:manage`
- `kyb:seller:review` / `kyb:document:read_private`
- `catalogue:master_product:create` / `catalogue:master_product:approve` / `catalogue:submission:create`
- `seller:store:update` / `seller:staff:manage` / `seller:payout_account:manage`
- `offer:seller_offer:manage`
- `inventory:stock:read` / `inventory:stock:adjust` / `inventory:transfer:manage` / `inventory:cost:read`
- `order:seller_order:read` / `order:seller_order:update_status` / `order:delivery:manage`
- `pos:shift:open_close` / `pos:sale:create` / `pos:return:process` / `pos:discount:override`
- `rfq:request:create` / `rfq:quote:submit` / `rfq:quote:accept`
- `procurement:po:manage` / `procurement:grn:receive` / `procurement:invoice:manage`
- `finance:payment:verify` / `finance:commission:manage` / `finance:settlement:approve` / `finance:statement:read`
- `dispute:case:resolve` / `review:item:moderate`
- `audit:log:read`

---

## 4. High-Level Permission Matrix

Legend: **F** = Full (scoped to own tenant where applicable), **W** = Create/Update (restricted), **R** = Read (scoped), **—** = Denied

| Capability | Super Admin | Admin | Verif. Staff | Plat. Finance | Support Staff | Prod. Mod. | Seller Owner | Seller Mgr | Inv. Mgr | Sales Staff | Seller Fin. | Order Mgr | Customer / B2B / Contr. | Supplier Owner | Supplier Staff |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Platform Roles / System Config** | F | — | — | — | — | — | — | — | — | — | — | — | — | — | — |
| **KYB Review & Private Docs** | F | F | F | R | — | — | R (own) | — | — | — | — | — | — | R (own) | — |
| **Categories / Brands / Attributes** | F | F | — | — | — | F | R | R | R | R | R | R | R | R | R |
| **Master Catalogue Approve / Edit** | F | F | — | — | — | F | W (req) | W (req) | — | — | — | — | R | W (req) | — |
| **Seller Store / Branches / Staff** | F | R/W | R | R | R | R | F | W (ops) | R | R (branch) | R | R | R (public) | — | — |
| **Seller Payout Account Edit** | R | — | R (verif) | R | — | — | F | — | — | — | R (masked) | — | — | — | — |
| **Seller Offers & Pricing** | F | R/W | — | R | R | R | F | F | R | R | R | R | R (active) | — | — |
| **Inventory & Warehouses** | R | R | — | — | — | — | F | F | F | R (avail) | R (val) | R | — | — | — |
| **Orders (`SellerOrder`)** | F | R/W | — | R | R | — | F | F | R | R (create?*) | R | F | R/W (own) | — | — |
| **POS Billing & Register Shifts** | — | — | — | — | — | — | F | F | — | W (own shift) | R (reports) | — | — | — | — |
| **RFQs / Quotations** | R | R | — | — | R | — | F | F | — | W (draft) | R | R | F (own) | F (invited) | W (invited) |
| **Procurement (PR/PO/GRN)** | R | R | — | — | — | — | F | F | W (PR/GRN) | — | W (inv/pay) | — | — | F (own PO) | W (own PO) |
| **Payments / Commissions / Settlements** | F | R | — | F | R | — | R (own) | R (sales) | — | — | R (own) | — | R (own) | R (own) | — |
| **Dispute Resolution** | F | F | — | W (refund) | F | — | W (own) | W (own) | — | — | R (own) | W (own) | W (own) | — | — |
| **Reviews Moderation** | F | F | — | — | W | F | W (reply) | W (reply) | — | — | — | — | W (own) | — | — |
| **Audit Logs** | F | R | R (KYB) | R (fin) | R (disp) | R (cat) | R (own) | — | — | — | R (own fin) | — | — | R (own) | — |

*\*Customers can only read public storefront data and active offer prices—never seller internal cost prices, warehouse stock counts beyond display threshold/availability policy, or other customers' orders.*

---

## 5. Strict Multi-Tenant Data Isolation Rules (IDOR Prevention)

1. **Zero Trust in Client IDs:** Endpoints under `/api/v1/seller/*` and `/api/v1/supplier/*` resolve `sellerId`/`supplierId` from the authenticated user's verified membership context (`X-Active-Seller-Id` header is **validated** against `SellerMember` rows where `userId = session.userId AND status = ACTIVE`—never accepted blindly).
2. **Mandatory Repository Scoping:** Every repository method touching tenant-owned data requires an explicit `tenant: SellerContext` parameter and includes `sellerId: tenant.sellerId` in every `where` clause (including `update` and `delete`).
3. **Branch-Level Scoping:** When `SellerMember.allBranches === false`, branch-bound resources (`Warehouse`, `PosRegister`, `PosShift`, `PosSale`, assigned `SellerOrder`) additionally enforce `branchId IN (member.allowedBranchIds)`.
4. **404 on Cross-Tenant Lookups:** Return `404 Not Found` (not `403 Forbidden`) when an ID exists but belongs to another tenant, preventing UUID/code enumeration.
5. **No Sibling Leakage on Split Orders:** Sellers never fetch parent `Purchase` totals, sibling `SellerOrder`s, or platform coupon internals unrelated to their own order.
6. **No Cross-Bidder Leakage on RFQs:** `QuotationRequestInvite` and `QuotationMessage` always filter by `sellerId = ctx.sellerId` for sellers.
7. **Escalation Prevention:** `SELLER_OWNER` cannot assign `PLATFORM` roles. `SELLER_MANAGER` cannot grant permissions exceeding their own or edit/remove `SELLER_OWNER`. Platform `ADMIN` cannot modify `SUPER_ADMIN` accounts.
8. **Sensitive Read Auditing:** Viewing private KYB documents, unmasked tax/bank info, or bulk customer data exports writes an immutable `AuditLog` entry.
