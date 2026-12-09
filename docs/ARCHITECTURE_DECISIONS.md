# BUSINESS OS — ARCHITECTURAL DECISION RECORDS (ADRs)

## ADR 001: Modular Monolith Architecture
- **Context:** The application spans 15+ business domains (HR, CRM, Projects, Finance, Inventory, Documents, Spreadsheets, Automation, AI, etc.). Microservices would introduce extreme network latency, distributed transaction complexity, and deployment overhead at this stage.
- **Decision:** Build as a strictly modular monolith within Next.js + TypeScript, structuring business domain code in `src/modules/<domain>` with clean interfaces (Controllers, Services, Repositories, DTOs). Run asynchronous background workloads in a dedicated worker process (`src/workers/`) and realtime WebSocket handling via Socket.IO gateway (`src/realtime/`).
- **Consequences:** Easy local development, fast cross-domain queries via PostgreSQL transactions, zero distributed transaction overhead, straightforward extraction of independent microservices later if scaling demands it.

---

## ADR 002: Source of Truth & Relational Database Design (Rule 1, 18, 19)
- **Context:** Business entities have complex relational integrity requirements (e.g., invoices have lines, stock movements update balances, org memberships determine access).
- **Decision:** PostgreSQL is the single source of truth for all structured business data. Prisma ORM is used for type-safe relational mapping and migrations.
- **Rules Enforced:**
  - No storing arbitrary business data in huge unstructured JSON blobs.
  - Foreign keys, composite unique constraints, and check constraints enforced at the database level (e.g., `(organization_id, employee_code)` unique, `(warehouse_id, product_id)` unique).
  - Monetary values stored strictly as high-precision decimals (`Decimal(15, 4)` / `Decimal(12, 2)`), never floating-point numbers.

---

## ADR 003: Multi-Tenancy & Tenant Isolation (Rules 2, 3, 4, 5, 6)
- **Context:** Enterprise SaaS multi-tenancy requires absolute isolation between organizations.
- **Decision:**
  1. Every tenant-owned database table contains `organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE`.
  2. Every API request authenticates the session and resolves the active `organization_id` strictly from the server-side membership context.
  3. Client payloads specifying `organization_id` are explicitly ignored/rejected.
  4. PostgreSQL Row-Level Security (RLS) policies are configured using `SET LOCAL app.current_organization_id = '<tenant-uuid>'` during database connections/transactions.
  5. Centralized authorization helper `requirePermission(permissionKey)` guards all service calls and mutations.

---

## ADR 004: Spreadsheet Engine & Storage Separation (Rules 7, 11, 12, 13, 20)
- **Context:** Spreadsheets can have tens of thousands of cells, complex styles, formulas, and formatting.
- **Decision:**
  - Use Univer (`@univerjs/core`, `@univerjs/sheets`, `@univerjs/ui`) as the core open-source spreadsheet engine.
  - **Storage Architecture Separation:**
    - **PostgreSQL:** Stores workbook metadata, sheet names, permissions, version history, comments, named ranges, data sources, and bindings.
    - **Object Storage (MinIO / S3):** Stores raw workbook document state JSON snapshots and XLSX binary files.
    - **Never** store individual spreadsheet cells as separate rows in PostgreSQL.

---

## ADR 005: Business Data ↔ Spreadsheet Connectors & Write-Back Pipeline (Rules 14, 15)
- **Context:** Users need live business data (e.g. employee lists, CRM deals, product inventories) dynamically populated in spreadsheets, with bidirectional write-back.
- **Decision:**
  - **Data Source Definition (`workbook_data_sources`):** Defines dynamic query configuration, entity type, filters, and writeback policies.
  - **Data Binding Definition (`workbook_data_bindings`):** Defines the sheet range (e.g., `Sheet1!A2:D50`) and 1-to-1 column-to-field mappings.
  - **Read Pipeline:** `Sheet -> Binding -> Data Source -> Authorization -> Business Service -> Query DB -> Normalize -> Populate Grid`.
  - **Write-Back Pipeline:** `Cell Edit -> Range Detection -> Binding Lookup -> DTO Validation -> Business Service Transaction -> DB Update -> Audit Event -> Domain Event -> Realtime Broadcast`.
  - Direct SQL execution from spreadsheet formulas or cells is strictly prohibited.

---

## ADR 006: Transactional Outbox, Audit Logging & Asynchronous Workers (Rules 10, 16, 17)
- **Context:** Heavy computations (XLSX imports/exports, PDF generation, notification delivery, automation workflows) must not block HTTP requests. Mutations require complete audit trails.
- **Decision:**
  - All critical business mutations write an immutable record to `audit_events` and an outbox event to `domain_events` within the same atomic database transaction.
  - BullMQ (backed by Redis) manages background job queues.
  - Dedicated background workers process jobs with exponential backoff and idempotency keys.

---

## ADR 007: Safe Tool-Based AI Architecture (Rules 8, 9)
- **Context:** Generative AI needs to assist users with formulas, analytics, and business actions without compromising security.
- **Decision:**
  - AI models (Ollama local / OpenAI-compatible) are strictly isolated behind an AI Orchestration layer.
  - AI is never granted database connection strings or raw SQL query tools.
  - AI interacts solely via declared TypeScript tool contracts (`get_employee`, `search_deals`, `get_financial_summary`, `suggest_formula`).
  - Every tool execution inherits the authenticated user's organization and capability permissions, and any mutating action requires explicit audit recording and user confirmation.
