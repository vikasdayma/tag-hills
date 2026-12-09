# BUSINESS OS — MASTER IMPLEMENTATION PLAN

## 1. Executive Summary & Repository Audit

### 1.1 Project Status & Inventory
- **Current Project Structure:** Clean repository containing the master architecture specification (`Business_OS_Master_Architecture_and_Database_Schema.docx`).
- **Existing Technology Stack:** None initialized. Clean-slate greenfield development.
- **Existing Database / Schema:** No schema or migrations exist.
- **Existing Frontend:** No UI components or pages initialized.
- **Existing Backend / API:** No endpoints or business services initialized.
- **Existing Spreadsheet Implementation:** Not started.
- **Existing Authentication / Infrastructure:** No Docker containers, auth provider, or Redis/MinIO configuration.

### 1.2 Inventory Classification
- **A. Already Correct:** Master Architecture Blueprint and domain specifications.
- **B. Partially Implemented:** None.
- **C. Broken:** None.
- **D. Missing:** Complete implementation across all 19 phases (Foundation, Database, Auth, Multi-tenancy/RLS, App Shell, Spreadsheet Engine, Core Business Modules, Connectors, Realtime, Workers, Automation, AI, Reports, and Security Hardening).
- **E. Architectural Conflicts Identified & Resolved:**
  - *Conflict:* The architecture doc mentions Next.js + NestJS in decision table vs Modular Monolith / Next.js Fullstack App Router in prompt.
  - *Resolution:* Implement a TypeScript Modular Monolith using Next.js App Router (Route Handlers + Server Actions + Service Layer in `src/modules/`) alongside a dedicated worker runtime (`src/workers/`) and Socket.IO server (`src/realtime/`). This achieves high cohesion, low operational complexity, and seamless type-sharing, while maintaining strict domain boundaries that can be split into standalone microservices if needed.

---

## 2. Technology Stack & Component Selection

| Layer | Selection | Version / Details | Purpose & Justification |
|---|---|---|---|
| **Frontend Framework** | Next.js 14+ (App Router) | React 18/19, TypeScript | Server Components, fast SSR, modular layout shell |
| **Styling & UI** | Tailwind CSS + shadcn/ui + Lucide Icons | Radix UI primitives | Professional, accessible, modular enterprise UI |
| **Spreadsheet Engine** | Univer (@univerjs/core, sheets, ui, presets) | Open Source Engine | Native formula engine, cell formatting, canvas rendering, undo/redo, workbook data model |
| **Backend API** | Next.js API Routes / Modular Service Architecture | Layered (Controller -> DTO -> Service -> Repo -> DB) | Clean domain boundaries, strict multi-tenancy enforcement |
| **Database & ORM** | PostgreSQL 16 + Prisma ORM | Typed client, migrations | Strict relational integrity, decimal safety, transactional outbox, Row-Level Security (RLS) |
| **Cache & Realtime State** | Redis (ioredis) | 7.x | Presence tracking, distributed locks, rate-limiting, session cache |
| **Job Queues** | BullMQ | Node.js Worker Pool | Asynchronous XLSX import/export, PDF/report generation, automation runners |
| **Object Storage** | MinIO / S3-Compatible API | `@aws-sdk/client-s3` | Workbook document artifacts, employee files, invoices, receipts |
| **Authentication** | Better Auth / Custom Secure Auth (Argon2 + JWT Session) | Session + JWT / OIDC ready | Secure session cookies, tenant-aware user context, API keys |
| **Validation** | Zod | Strict runtime schema parsing | DTO validation, query param validation, connector field mapping validation |
| **Testing** | Vitest + Playwright | Unit, Integration, E2E | Cross-tenant isolation tests, business transaction tests, write-back validation |

---

## 3. Phased Implementation Roadmap

### Phase 0: Project Setup, Tooling & Infrastructure Foundation
- Initialize Next.js project with TypeScript, ESLint, Prettier, Tailwind CSS, Lucide icons.
- Configure `docker-compose.yml` for PostgreSQL (port 5432), Redis (port 6379), and MinIO (ports 9000/9001).
- Set up `.env.example` and environment configuration validation with Zod.
- Configure Vitest test runner.

### Phase 1: Database Architecture & Complete Prisma Schema
- Implement complete Prisma schema covering all domains:
  - **Foundation:** `User`, `Organization`, `OrganizationMembership`, `Role`, `Permission`, `RolePermission`, `UserRole`, `Session`, `ApiKey`.
  - **HR:** `Employee`, `Department`, `Position`, `AttendanceRecord`, `LeaveType`, `LeaveBalance`, `LeaveRequest`, `PerformanceCycle`, `PerformanceReview`, `EmployeeGoal`, `CompensationRecord`, `EmployeeDocument`.
  - **CRM:** `CrmCompany`, `CrmContact`, `CrmLead`, `CrmPipeline`, `CrmStage`, `CrmDeal`, `CrmActivity`, `CrmNote`.
  - **Projects:** `Project`, `ProjectMember`, `Task`, `TaskStatus`, `TaskComment`, `TaskDependency`, `TimeEntry`.
  - **Finance:** `FinancialAccount`, `ChartOfAccount`, `Transaction`, `TransactionLine`, `Customer`, `Vendor`, `Invoice`, `InvoiceLine`, `Payment`, `Expense`, `Budget`, `BudgetLine`.
  - **Inventory:** `Product`, `ProductCategory`, `Warehouse`, `InventoryBalance`, `StockMovement`, `Supplier`, `PurchaseOrder`, `PurchaseOrderLine`.
  - **Documents:** `Folder`, `Document`, `DocumentVersion`, `DocumentPermission`, `DocumentLink`.
  - **Workbooks & Spreadsheets:** `Workspace`, `Workbook`, `Sheet`, `WorkbookMember`, `SheetPermission`, `WorkbookVersion`, `WorkbookComment`, `WorkbookNamedRange`, `WorkbookDataSource`, `WorkbookDataBinding`, `WorkbookChangeEvent`.
  - **Audit, Events & Notifications:** `AuditEvent`, `DomainEvent`, `Notification`, `NotificationPreference`, `WebhookEndpoint`, `WebhookDelivery`.
  - **Automation:** `Workflow`, `WorkflowTrigger`, `WorkflowCondition`, `WorkflowAction`, `WorkflowRun`, `WorkflowRunStep`, `WorkflowSecret`.
- Create PostgreSQL migration and seed scripts with rich enterprise demo data.

### Phase 2: Identity, Authentication & Multi-Tenancy Engine
- Implement authentication layer: Signup, Login, Session Management, Logout, Password Hashing (Argon2/bcrypt).
- Implement Tenant Isolation Middleware:
  - Extract session -> verify active organization membership -> attach tenant context (`tenantId`, `userId`, `roles`, `permissions`).
  - Strict server-side validation: reject any untrusted `organizationId` from client payloads.
  - Set PostgreSQL session variable `app.current_organization_id` for RLS.
- Write automated cross-tenant security tests (confirm Organization A cannot read/mutate Organization B records).

### Phase 3: Centralized RBAC & Authorization System
- Capability-based permission system (`employee.read`, `employee.write`, `finance.approve`, `workbook.edit`, etc.).
- Authorization guards for API handlers and Server Actions (`requirePermission()`, `requireOrgRole()`).
- Audit logging service to record all sensitive mutations (`audit_events`).

### Phase 4: Application Shell & UI Navigation
- Build enterprise app layout:
  - Left navigation sidebar (Dashboard, HR, CRM, Projects, Finance, Inventory, Documents, Workspaces/Workbooks, Automation, Reports, AI Assistant, Settings).
  - Header: Tenant switcher, global search, notification center, user profile menu.
  - Organization switcher with context persistence.
  - Toast notification system, loading skeletons, modal dialogs, and error boundaries.

### Phase 5: Spreadsheet Engine Integration (Univer)
- Integrate Univer spreadsheet component:
  - Sheet tabs, workbook loading, canvas grid rendering.
  - Cell editing, formula calculation engine, typography, colors, borders, number formatting.
  - Workbook state serialization / deserialization.
  - Persistence to MinIO / PostgreSQL workbook metadata.
  - Import/export XLSX and CSV capabilities.

### Phase 6: Workbook Governance & Features
- Workbook versioning, snapshot capture, restore mechanisms.
- Cell comments and threaded discussions (`workbook_comments`).
- Named ranges (`workbook_named_ranges`).
- Granular workbook and sheet-level permissions (`workbook_members`, `sheet_permissions`).

### Phase 7: HR & Employee Management Module
- Department hierarchy & position management.
- Employee directory with CRUD, manager relationships, search, and filters.
- Attendance check-in/out records, leave types, balances, and approval workflows.
- Performance review cycles, goals, and compensation records.

### Phase 8: CRM Module
- Companies, contacts, leads with qualification scoring.
- Visual Kanban pipeline with deal stages, probability-weighted values, drag-and-drop.
- CRM activities (calls, meetings, tasks) and rich-text entity notes.

### Phase 9: Projects & Work Management Module
- Projects with members, milestones, and task boards (Kanban & List views).
- Tasks with subtasks, assignees, priorities, due dates, task dependencies.
- Time tracking entries with project/task aggregation.

### Phase 10: Finance & Double-Entry Accounting Module
- Chart of accounts, multi-currency financial accounts.
- Invoices with line items, tax calculations, customer billing.
- Payments reconciliation and expense tracking with receipt attachments.
- Budgets vs actuals reporting.
- Enforce strict database transactions for journal entries and financial integrity.

### Phase 11: Inventory & Supply Chain Module
- Product catalog with categories, SKU tracking, pricing, and cost levels.
- Warehouses and real-time inventory balances.
- Stock movements (receive, transfer, adjust, write-off) derived from controlled transactions.
- Suppliers, purchase orders, and receiving workflows.

### Phase 12: Document Management System
- Hierarchical folder system.
- Multi-part file upload to MinIO with checksum validation.
- Polymorphic document linking (`document_links`) to employees, invoices, deals, projects, tasks.
- Signed URLs for secure time-limited document downloads.

### Phase 13: Business Data ↔ Spreadsheet Connectors & Write-Back Engine
- Generic data source abstraction (`workbook_data_sources`):
  - Dynamic query builder for employees, deals, invoices, inventory, projects.
- Range binding engine (`workbook_data_bindings`):
  - Map sheet cell ranges (e.g. `Sheet1!A2:E50`) to business entities and columns.
- Read pipeline: Server pulls live business data -> normalizes -> injects into Univer sheets.
- Controlled Write-Back pipeline:
  - Detect cell edit in bound range -> validate schema -> verify user permissions -> execute transactional business service update -> emit audit log & domain event -> broadcast refresh.

### Phase 14: Realtime Collaboration Engine
- Socket.IO gateway with JWT/session authentication.
- Room-based presence, cursor tracking, and active cell selections.
- Collaborative change event broadcast and live data refresh.

### Phase 15: Background Workers & Queue Architecture (BullMQ)
- BullMQ queue manager with Redis connection.
- Dedicated background worker processors:
  - XLSX/CSV bulk import and export jobs.
  - Financial report and PDF generation.
  - Notification dispatch and email queues.
- Exponential backoff, retry mechanisms, and job status tracking.

### Phase 16: Automation Engine
- Workflow triggers (domain events e.g. `employee.created`, `invoice.overdue`, `deal.won`, scheduled cron).
- Condition evaluator (JSON rules engine).
- Action execution pipeline (send notification, create task, trigger webhook, update record).
- Workflow run execution history and step-level logging.

### Phase 17: AI Assistant & Orchestration
- Tool-based AI architecture (safe function calling):
  - Read tools: `get_employee`, `search_deals`, `get_financial_summary`, `read_sheet_data`, `suggest_formula`.
  - Action tools: `create_task`, `draft_invoice`, `update_deal_stage` (with mandatory authorization and confirmation).
- Strict sandbox: No raw SQL access, tenant context propagated to all tool calls.

### Phase 18: Analytics & Executive Dashboard
- Unified executive KPI dashboard: Revenue trends, active deals, employee headcounts, inventory alerts, project progress.
- Dynamic report generator with direct export to live connected spreadsheets.

### Phase 19: Security Hardening, Verification & Documentation
- Comprehensive automated test suite (Vitest unit/integration tests + Playwright E2E).
- Security audits: SQL injection checks, XSS, CSRF, strict CORS, rate-limiting, tenant isolation verification.
- Complete API documentation and developer guides.

---

## 4. Verification & Quality Gates
Every phase must satisfy:
1. Complete TypeScript type-safety (`tsc --noEmit` clean).
2. Clean linting (`eslint` clean).
3. Passing automated test suite (`vitest run`).
4. Schema migration validated against PostgreSQL.
5. End-to-end user flow verification with real backend mutations.
