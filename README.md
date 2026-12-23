# BuildMate — Global Multi-Vendor Hardware & Construction Marketplace

> **Current Status:** **Phase 0 Complete (Requirements Analysis & Architecture Documentation)** — awaiting stakeholder approval before starting Phase 1 (Monorepo Initialization).

BuildMate is a production-oriented, multi-vendor B2C/B2B marketplace and procurement ecosystem for hardware retailers, wholesalers, distributors, manufacturers, contractors, businesses, and individual buyers—launching in **Nepal** (NPR, PAN/VAT, PayBridgeNP) with an international-ready architecture.

---

## Technology Stack

- **Monorepo:** `pnpm` workspaces + Turborepo
- **Frontend (`apps/web`):** Next.js 16 (App Router, React 19, Turbopack), TypeScript, Tailwind CSS
- **Backend (`apps/api`):** NestJS modular monolith, REST `/api/v1`, Zod / Standard Schema validation
- **Database:** PostgreSQL 18 + **Prisma ORM 7** (`prisma.config.ts`, `prisma-client` generator, `@prisma/adapter-pg`)
- **Infra (local):** Docker Compose (PostgreSQL 18, Redis, MinIO S3)

*(Verified local environment: Node `v24.15.0`, npm `11.12.1`, pnpm `11.10.0`, Git `2.53.0`, PostgreSQL `18.6`.)*

---

## Phase 0 Documentation Index

| Document | Purpose |
| :--- | :--- |
| [docs/PRD.md](./docs/PRD.md) | Vision, business model, personas, scope, 20 categories, KPIs, and **18 open questions / conflicts (`OQ-01`–`OQ-18`)** |
| [docs/SRS.md](./docs/SRS.md) | Functional (`FR-*`) & non-functional (`NFR-*`) requirements, stack baseline, external interfaces |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | System diagram, full monorepo structure, Prisma 7 blueprint, multi-portal Next.js layout, threat model & ADRs |
| [docs/DATABASE_DESIGN.md](./docs/DATABASE_DESIGN.md) | Mermaid ERD, normalized entity catalog, `Decimal(18,4)` rules, indexes, locking & concurrency guarantees |
| [docs/BUSINESS_WORKFLOWS.md](./docs/BUSINESS_WORKFLOWS.md) | State machines & sequence diagrams (KYB, catalogue moderation, split checkout, POS, RFQ, procurement, finance, disputes) |
| [docs/USER_ROLES_PERMISSIONS.md](./docs/USER_ROLES_PERMISSIONS.md) | 20 disambiguated roles, permission taxonomy, matrix, and strict multi-tenant IDOR prevention rules |
| [docs/API_DOCUMENTATION.md](./docs/API_DOCUMENTATION.md) | `/api/v1` REST conventions, envelopes, idempotency, rate limits, endpoint blueprint |
| [docs/DEVELOPMENT_ROADMAP.md](./docs/DEVELOPMENT_ROADMAP.md) | Phases 0–18 master roadmap and **detailed Phase 1 implementation plan** |
| [docs/QA_STRATEGY.md](./docs/QA_STRATEGY.md) | Testing pyramid, 10 mandatory core scenarios, security attack matrix, CI gates |

---

## Proposed Monorepo Layout

```text
buildmate/
├── apps/
│   ├── web/        # Next.js App Router (Marketplace, Seller, POS, Supplier, Admin portals)
│   └── api/        # NestJS Modular Monolith (REST /api/v1)
├── packages/
│   ├── shared-types/
│   ├── validation/
│   ├── shared-constants/
│   ├── eslint-config/
│   ├── typescript-config/
│   └── ui/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed/
├── docs/           # Phase 0 documentation suite
├── prisma.config.ts
├── docker-compose.yml
├── pnpm-workspace.yaml
└── turbo.json
```

See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for the complete module-by-module directory tree.
