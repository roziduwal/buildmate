# BuildMate — Business Workflows & State Machines

**Version:** 0.1.0 (Phase 0 Draft)
**Last Updated:** 2026-12-22

This document specifies the critical end-to-end workflows, state transitions, invariants, and failure/compensation paths for BuildMate.

---

## 1. Seller Registration & KYB Verification

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> SUBMITTED : Seller submits app + KYB docs
    SUBMITTED --> UNDER_REVIEW : Verification Staff claims
    UNDER_REVIEW --> INFO_REQUESTED : Missing/unclear docs
    INFO_REQUESTED --> SUBMITTED : Seller re-uploads docs
    UNDER_REVIEW --> APPROVED : Docs + PAN/VAT + Bank verified
    UNDER_REVIEW --> REJECTED : Policy/fraud failure (notes req)
    APPROVED --> SUSPENDED : Compliance/overdue COD/fraud
    SUSPENDED --> REACTIVATED : Remediation verified
    REACTIVATED --> APPROVED : Restored automatically
```

**Rules & Invariants:**
- Only `APPROVED` sellers may publish active `SellerOffer`s, receive online checkout orders, or have a public storefront.
- On `SUSPENDED`: existing active offers are hidden from search/checkout (no new orders); existing in-flight orders can still be fulfilled/resolved; payouts are held if fraud-related.
- Every state change writes `SellerVerification` + `AuditLog` + `OutboxEvent` notification.
- Same state machine governs **Supplier** verification (linked through `Organization` pending `OQ-01`).

---

## 2. Shared Master Product Submission & Moderation

```mermaid
flowchart TD
    A["Seller creates Offer"] --> B{"Exists in Master Catalogue?"}
    B -- Yes --> C["Attach SellerOffer to<br/>approved MasterProduct/Variant"]
    C --> D["Validate MOQ, unit conversion,<br/>price, SKU uniqueness"]
    D --> E["Publish Offer (if Seller APPROVED)"]
    B -- No --> F["Submit ProductSubmission<br/>(NEW_PRODUCT)"]
    F --> G["Auto Duplicate Check<br/>(GTIN, Brand+Model, Trigram Name)"]
    G --> H["Product Moderator Queue"]
    H -- "Duplicate Found" --> I["MERGE_INTO_EXISTING<br/>(link seller to existing ID)"]
    H -- "Incomplete Specs" --> J["CHANGES_REQUESTED<br/>(seller updates draft)"]
    H -- "Valid & Unique" --> K["APPROVED -> Create MasterProduct<br/>+ Variants + AttributeValues"]
    H -- "Prohibited / Invalid" --> L["REJECTED with reason"]
    K --> C
```

**Rules & Invariants:**
- Approved `MasterProduct` specs are **immutable to sellers**. Corrections require a `ProductSubmission` of type `EDIT_REQUEST` reviewed by a `PRODUCT_MODERATOR`.
- Unbranded local commodities (`isUnbrandedCommodity = true`, e.g., river sand, local bricks) bypass brand/GTIN requirements and are deduplicated by category + standardized grade/size attributes.

---

## 3. Multi-Seller Cart, Checkout & Split Order Creation

```mermaid
sequenceDiagram
    actor Buyer
    participant Web as Next.js Web
    participant API as NestJS Checkout
    participant DB as PostgreSQL (Tx)
    participant PGW as Payment Gateway

    Buyer->>Web: Proceed to Checkout
    Web->>API: POST /api/v1/checkout/preview
    API->>DB: Read offers, stock, tax, delivery zones, promo
    API-->>Web: Authoritative seller-grouped totals

    Buyer->>Web: Place Order (Idempotency-Key)
    Web->>API: POST /api/v1/checkout
    API->>DB: BEGIN TRANSACTION
    API->>DB: Check IdempotencyKey
    API->>DB: Lock InventoryBalance rows FOR UPDATE (sorted IDs)
    API->>DB: Verify availableQty >= requiredQtyBase for all items
    API->>DB: Verify seller APPROVED, offer ACTIVE, MOQ/maxQty
    API->>DB: Create Purchase (1) + SellerOrder (N) + OrderItem (*)
    API->>DB: Create StockReservation + increment reservedQty + StockMovement
    API->>DB: Create Payment (INITIATED) + OutboxEvent
    API->>DB: COMMIT

    alt Online Payment (PayBridgeNP)
        API->>PGW: Initiate payment session
        PGW-->>Buyer: Redirect / Payment prompt
        PGW->>API: Callback / Webhook
        API->>PGW: Server-to-server Lookup / Verify API
        PGW-->>API: Confirmed PAID + amount match
        API->>DB: Mark Payment PAID, confirm SellerOrders,<br/>convert Reservation -> ONLINE_SALE
    else Cash on Delivery (COD)
        API->>DB: Orders stay PENDING seller confirmation<br/>(24h auto-cancel TTL if unconfirmed)
    else Bulky Custom Delivery Quote
        API->>DB: Order created in AWAITING_DELIVERY_QUOTE<br/>(NO stock reservation until quote accepted)
    end
```

**Rules & Invariants:**
- Never trust client prices, taxes, discounts, shipping fees, or commissions.
- Each `SellerOrder` is completely isolated from sibling `SellerOrder`s under the same `Purchase`.
- Platform promo discounts are allocated pro-rata across eligible `SellerOrder`s and snapshotted on creation.

---

## 4. SellerOrder Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> AWAITING_DELIVERY_QUOTE : Bulky quote item
    [*] --> PENDING : Standard COD / Bank Transfer / Online Init
    AWAITING_DELIVERY_QUOTE --> PENDING : Buyer accepts freight quote
    AWAITING_DELIVERY_QUOTE --> CANCELLED : Buyer declines / quote expires
    PENDING --> CONFIRMED : Payment verified or Seller accepts COD
    PENDING --> REJECTED : Seller rejects (stock released)
    PENDING --> CANCELLED : Buyer cancels / Payment TTL expired
    CONFIRMED --> PROCESSING : Seller picks & packs
    CONFIRMED --> CANCELLED : Approved cancel + refund triggered
    PROCESSING --> READY_FOR_DISPATCH : Packed / Pickup code generated
    READY_FOR_DISPATCH --> SHIPPED : Dispatched with courier/driver
    READY_FOR_DISPATCH --> DELIVERED : Store pickup OTP verified
    SHIPPED --> OUT_FOR_DELIVERY : Driver en route
    OUT_FOR_DELIVERY --> DELIVERED : PoD (OTP/photo/signature) recorded
    DELIVERED --> COMPLETED : Return window closes with no open dispute
    DELIVERED --> RETURN_REQUESTED : Buyer requests return within window
    RETURN_REQUESTED --> RETURNED : Seller inspects & receives item
    RETURN_REQUESTED --> COMPLETED : Return rejected / dispute closed
    RETURNED --> REFUNDED : Refund settled & ledger updated
```

**Rules & Invariants:**
- Stock is **reserved** in `PENDING`/`AWAITING_PAYMENT` (except bulky quote awaiting freight fee), **deducted (`onHandQty -= qty`, `reservedQty -= qty`)** when moving to `CONFIRMED`/`SHIPPED` per payment confirmation policy (exact point documented in transaction service: `ONLINE_SALE` committed at payment verification / COD confirmation so `onHandQty` never lags real commitments).
- Any cancellation/rejection before dispatch **atomically releases** `reservedQty` (or restocks `onHandQty` if already deducted) and records a compensating `StockMovement`.
- Transitioning `DELIVERED → COMPLETED` (after configurable return window, default 3–7 days, with no open `Dispute`) moves seller net earnings from `pendingClearing` → `availableBalance`.

---

## 5. Unified Omnichannel Inventory (Online + POS Concurrency)

Scenario: Only **1 unit** of a Bosch Drill remains (`onHand = 1`, `reserved = 0`, `damaged = 0`).
- **Simultaneously**, Online Customer checks out 1 unit AND Shop Cashier scans 1 unit at POS.
1. Both transactions execute `SELECT * FROM inventory_balances WHERE warehouse_id = $1 AND variant_id = $2 FOR UPDATE`.
2. PostgreSQL serializes execution on the row lock.
3. Winner sees `available = 1 >= 1`, updates `reservedQty = 1` (online) or `onHandQty = 0` (POS), writes `StockMovement`, commits.
4. Loser wakes up, sees `available = 0 < 1`, immediately rolls back, and returns `409 Conflict (INSUFFICIENT_STOCK)` with clear UX message.

---

## 6. Quotation / Multi-Seller RFQ Workflow

```mermaid
flowchart LR
    A["Buyer creates RFQ<br/>(items, qty, site, due date)"] --> B["Invite 1..N Sellers<br/>(isolated QuotationRequestInvite)"]
    B --> C["Seller A submits Quote v1"]
    B --> D["Seller B submits Quote v1"]
    C --> E["Private Negotiation /<br/>Revisions (v2, v3)"]
    D --> F["Private Negotiation /<br/>Revisions (v2, v3)"]
    E --> G["Buyer compares quotes<br/>side-by-side (+ PDF export)"]
    F --> G
    G --> H["Buyer accepts winning Quote"]
    H --> I["Convert Quote -> Locked<br/>Purchase & SellerOrder"]
```

**Rules & Invariants:**
- Seller A must **never** see Seller B's invitation, messages, revisions, or prices.
- Expired quotes (`validUntil < now()`) cannot be accepted without seller re-issue.
- Conversion locks the accepted unit price, delivery fee, tax, and terms onto the resulting `OrderItem`s.

---

## 7. Physical Store POS Workflow

1. Cashier opens `PosShift` with declared `openingCash` bound to `Branch` + `Warehouse`.
2. Scans barcode / searches SKU → validates stock live against `InventoryBalance`.
3. Selects walk-in or registered customer; applies permitted line/bill discount (enforcing role discount ceiling).
4. Accepts single or split payments (Cash + Khalti QR + Card).
5. Atomically commits: `PosSale` + `PosSaleItem` + `PosPayment` + decrements `InventoryBalance.onHandQty` + appends `StockMovement(POS_SALE)`.
6. Prints thermal receipt (58/80mm) or VAT invoice (A4).
7. Returns require original `receiptNumber`, classify stock as `RESTOCK` vs `DAMAGED`, and log `PosReturn` + `StockMovement(POS_RETURN)`.
8. Shift close records `countedCash`, calculates `expectedCash - countedCash` variance, and locks shift pending manager review if variance exceeds threshold.

---

## 8. Upstream Supplier & Procurement Workflow

```text
Purchase Request (PR)
  -> Optional Supplier RFQ & Bid Comparison
  -> Purchase Order (PO) [DRAFT -> ISSUED -> ACKNOWLEDGED -> PARTIAL_RECEIVED -> COMPLETED / CANCELLED]
  -> Goods Receipt Note (GRN) [Accepted qty increments InventoryBalance.onHandQty + updates avgUnitCost; Rejected/Damaged tracked separately]
  -> Purchase Invoice [3-way match: PO vs GRN vs Invoice]
  -> Supplier Payment [records reference, updates payable balance]
```

---

## 9. Payment Verification, Commission & Settlement Workflow

1. **Online Payments (PayBridgeNP):**
   - Server initiates payment session via `@paybridge-np/sdk` (`sk_test_`/`sk_live_`).
   - Incoming webhooks (`payment.succeeded`, `payment.failed`) are verified using **HMAC-SHA256 over the raw unparsed request body** (`PayBridgeNP.webhooks.constructEvent`) + constant-time signature check, verifying exact `amount`, `currencyCode`, and idempotent `providerRef`.
   - Only then sets `Payment.status = PAID` and confirms `SellerOrder` (never trusting client redirects).
2. **Commission Calculation Precedence:**
   1. Active Seller-specific `CommissionRule` override
   2. Active Category-specific `CommissionRule` (walk up parent category if needed)
   3. Seller's `SubscriptionPlan` commission rate (if lower/applicable)
   4. Platform `DEFAULT` `CommissionRule`
   - Formula supports `PERCENT`, `FIXED`, or `HYBRID`, plus optional VAT on commission fee (`OQ-12`). Snapshotted per `OrderItem`.
3. **Settlement Lifecycle:**
   - Order `DELIVERED` → earnings credited to `SellerWallet.pendingClearing`.
   - Dispute opened → earnings moved to `SellerWallet.onHoldBalance` until resolution.
   - Return window closed (no dispute) → moved to `SellerWallet.availableBalance`.
   - Scheduled/manual payout batch (`DRAFT → APPROVED` by `PLATFORM_FINANCE_STAFF` → `PROCESSING → PAID` with bank ref) nets refunds and any `codCommissionDue` offsets (`OQ-05`).

---

## 10. Dispute & Refund Resolution Workflow

1. Buyer or Seller opens `Dispute` on a `SellerOrder` with category (`MISSING_ITEM`, `DAMAGED`, `WRONG_ITEM`, `COUNTERFEIT`, `NON_DELIVERY`, `SELLER_CLAIM`) and uploads private evidence.
2. System immediately freezes the order's `SellerWallet` amount (`onHoldBalance`) and pauses return-window auto-completion.
3. Counterparty receives notification and submits response within SLA window (e.g., 48 hrs).
4. `PLATFORM_SUPPORT_STAFF` (escalating high-value claims to `ADMIN`/`PLATFORM_FINANCE_STAFF`) reviews evidence and executes resolution:
   - `FULL_REFUND` / `PARTIAL_REFUND` (creates `Refund`, adjusts `CommissionRecord`, updates `SellerLedgerEntry`)
   - `REPLACEMENT_ORDER`
   - `DISMISS_RELEASE_TO_SELLER` (moves `onHoldBalance → availableBalance`)
5. Complete resolution rationale and attachments remain permanently audited.
