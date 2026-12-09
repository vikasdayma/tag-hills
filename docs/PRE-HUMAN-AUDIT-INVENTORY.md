# Pre-Human-Testing Master Audit Inventory

**Project:** `E:\univer test`  
**Date:** 2026-08-26  
**Purpose:** Comprehensive baseline inventory of all components, routes, database models, services, authentication, permissions, connections, and test suites prior to pre-human acceptance testing.

---

## 1. Frontend Pages (20 Pages)

| Route | File Path | Purpose |
| :--- | :--- | :--- |
| `/` | `src/app/page.tsx` | Main Spreadsheet Dashboard & Recent Files |
| `/login` | `src/app/login/page.tsx` | Authentication / Login Interface |
| `/account` | `src/app/account/page.tsx` | Employee Profile & Self-Service Password Management |
| `/workspaces` | `src/app/workspaces/page.tsx` | Authorized Employee Workspaces & Workbooks Directory |
| `/workbook/[id]` | `src/app/workbook/[id]/page.tsx` | Univer Canvas Spreadsheet Editor & Live Sync |
| `/dev/univer-inspector` | `src/app/dev/univer-inspector/page.tsx` | Developer Hub, Mutation Visualizer & System Stats |
| `/admin` | `src/app/admin/page.tsx` | Admin Redirect / Entry |
| `/admin/dashboard` | `src/app/admin/dashboard/page.tsx` | System Metrics, Activity Feed & Overview |
| `/admin/workspaces` | `src/app/admin/workspaces/page.tsx` | Workspace Management (Create, View, Assign) |
| `/admin/workspaces/[id]` | `src/app/admin/workspaces/[id]/page.tsx` | Workspace Detail, Member Roles & Workbooks |
| `/admin/workbooks` | `src/app/admin/workbooks/page.tsx` | Admin Workbook Repository & Quick Previews |
| `/admin/employees` | `src/app/admin/employees/page.tsx` | Employee Directory, Search & Status |
| `/admin/employees/new` | `src/app/admin/employees/new/page.tsx` | Create Employee Form & Role Assignment |
| `/admin/employees/[id]` | `src/app/admin/employees/[id]/page.tsx` | Employee Profile, Role Manager & Effective Access |
| `/admin/roles` | `src/app/admin/roles/page.tsx` | Security Roles Directory & Policies |
| `/admin/roles/new` | `src/app/admin/roles/new/page.tsx` | Create Role Form |
| `/admin/roles/[id]` | `src/app/admin/roles/[id]/page.tsx` | 5-Step Permission Builder Wizard & Matrix |
| `/admin/permissions` | `src/app/admin/permissions/page.tsx` | Global Access Policy Explorer |
| `/admin/connections` | `src/app/admin/connections/page.tsx` | Spreadsheet Connections Manager & Wizard |
| `/admin/audit` | `src/app/admin/audit/page.tsx` | Immutable Audit Log Viewer & Filter |

---

## 2. API Routes (37 Routes)

### Authentication & Account
- `POST /api/auth/login`: Issue JWT session cookie
- `POST /api/auth/logout`: Revoke session and clear cookie
- `GET /api/auth/me`: Validate session, verify tokenVersion, return role & profile
- `POST /api/auth/change-password`: Self-service password change, bcrypt rehash, session invalidation

### Admin Management
- `GET /api/admin/dashboard/stats`: Admin dashboard counters and system telemetry
- `GET /api/admin/workspaces`, `POST /api/admin/workspaces`: List / Create workspaces
- `GET /api/admin/workspaces/[id]`, `PATCH /api/admin/workspaces/[id]`, `DELETE /api/admin/workspaces/[id]`: Workspace CRUD
- `GET /api/admin/workspaces/[id]/roles`, `POST /api/admin/workspaces/[id]/roles`, `DELETE /api/admin/workspaces/[id]/roles/[roleId]`: Workspace role memberships
- `GET /api/admin/workspaces/[id]/workbooks`, `POST /api/admin/workspaces/[id]/workbooks`, `DELETE /api/admin/workspaces/[id]/workbooks/[workbookId]`: Workspace workbook bindings
- `GET /api/admin/workbooks`, `POST /api/admin/workbooks`: List / Create workbooks
- `GET /api/admin/workbooks/[id]`, `PATCH /api/admin/workbooks/[id]`, `DELETE /api/admin/workbooks/[id]`: Workbook management
- `GET /api/admin/worksheets/[id]/preview`: Sheet schema preview & column headers
- `GET /api/admin/employees`, `POST /api/admin/employees`: Employee list / Create
- `GET /api/admin/employees/[id]`, `PATCH /api/admin/employees/[id]`, `DELETE /api/admin/employees/[id]`: Employee details & update
- `GET /api/admin/employees/[id]/effective-access`: Real-time computed effective column access
- `POST /api/admin/employees/[id]/reset-password`: Admin password override
- `GET /api/admin/employees/[id]/roles`, `POST /api/admin/employees/[id]/roles`, `DELETE /api/admin/employees/[id]/roles/[roleId]`: Employee role assignment
- `GET /api/admin/roles`, `POST /api/admin/roles`: Roles list / Create
- `GET /api/admin/roles/[id]`, `PATCH /api/admin/roles/[id]`, `DELETE /api/admin/roles/[id]`: Role details & update
- `GET /api/admin/roles/[id]/permissions`, `POST /api/admin/roles/[id]/permissions`: Permission policies & rules configuration
- `GET /api/admin/connections`, `POST /api/admin/connections`: List / Create spreadsheet connections
- `GET /api/admin/connections/[id]`, `PATCH /api/admin/connections/[id]`, `DELETE /api/admin/connections/[id]`: Connection details, toggle, delete
- `POST /api/admin/connections/preview`: Dry-run live simulation of connections
- `GET /api/admin/audit`: Filtered audit log query

### Persistence & Operations
- `GET /api/persistence/workbooks`, `POST /api/persistence/workbooks`: Filtered workbook list & creation
- `GET /api/persistence/workbooks/[id]`, `PATCH /api/persistence/workbooks/[id]`, `DELETE /api/persistence/workbooks/[id]`: Reconstructed workbook load & title update
- `POST /api/persistence/workbooks/import`: Multi-format import (JSON, CSV, TSV, XLSX, XLS)
- `GET /api/persistence/workbooks/[id]/export`: Export to JSON, CSV, XLSX
- `GET /api/persistence/operations`, `POST /api/persistence/operations`: Append & query operations
- `GET /api/persistence/snapshots`, `POST /api/persistence/snapshots`: Snapshot checkpoints & compaction
- `GET /api/persistence/versions`: Version reconstruction query
- `GET /api/persistence/stats`: Persistence telemetry & storage counters
- `GET /api/persistence/benchmark`: Persistence speed & throughput benchmark

### Employee Access
- `GET /api/workspaces`: Accessible workspaces & workbooks directory filtered by role

---

## 3. Database Schema Models (PostgreSQL via Prisma)

1. `User` (`users`): Auth accounts, systemRole (`ADMIN`/`EMPLOYEE`), `tokenVersion`, `passwordHash`.
2. `Workspace` (`workspaces`): Organizational containers.
3. `WorkspaceWorkbook` (`workspace_workbooks`): Join table binding workbooks into workspaces.
4. `Workbook` (`workbooks`): Core spreadsheet container with version tracking & styles dictionary.
5. `Worksheet` (`worksheets`): Individual sheets with cellData, mergeData, rowData, columnData.
6. `WorkbookSnapshot` (`workbook_snapshots`): Full checkpoint snapshots.
7. `WorkbookOperation` (`workbook_operations`): Journaled atomic mutations (CQRS / Event-Sourcing).
8. `WorkbookVersion` (`workbook_versions`): Version index.
9. `Role` (`roles`): Security roles.
10. `UserRole` (`user_roles`): Role assignments to users.
11. `WorkspaceMembership` (`workspace_memberships`): Workspace access granted to roles.
12. `PermissionPolicy` (`permission_policies`): Policy binding Role $\to$ Workspace $\to$ Workbook $\to$ Worksheet.
13. `PermissionRule` (`permission_rules`): Granular rules (`VIEW`, `EDIT`, `HIDDEN`) on Column/Row/Cell dimensions.
14. `AuditLog` (`audit_logs`): Immutable audit records.
15. `SpreadsheetConnection` (`spreadsheet_connections`): Cross-sheet/workbook/workspace relationships (`REFERENCE`, `LOOKUP`, `ONE_WAY_SYNC`).

---

## 4. Key Services & Architecture

- **`WorkbookPersistenceService`** (`src/lib/persistence/services/workbook-persistence.service.ts`):
  - Composable style merging with deterministic hashing.
  - Operation journal replay on snapshot checkpoints.
  - Event-driven connection change propagation trigger.
- **`ConnectionService`** (`src/lib/connections/connection.service.ts`):
  - DFS Cycle detection.
  - Lookup evaluation & key matching.
  - Downstream change propagation with bounded depth recursion (`maxDepth: 5`).
- **`PermissionEngine`** (`src/lib/permissions/engine.ts`):
  - Strict hierarchical permission resolution.
  - Zero-leak server-side column stripping for `HIDDEN` columns.
  - Mutation authorization filter rejecting forbidden edits.
- **`ImportService` / `ExportService`** (`src/lib/import/`, `src/lib/export/`):
  - Supports `.json`, `.csv`, `.tsv`, `.xlsx`, `.xls` (BIFF8).

---

## 5. Automated Test Inventory

- `tests/master-forensic-audit.ts`: 38-point full-system invariant audit.
- `tests/spreadsheet-feature-persistence.test.ts`: 13-point Univer formatting & persistence suite.
- `tests/connections.test.ts`: 5-point spreadsheet connection & lookup suite.
- `tests/access-control.test.ts`: 10-point access control & permission enforcement suite.
- `tests/account-session.test.ts`: 3-point session invalidation & password security suite.
- `src/tests/univer-persistence.test.ts`: 10-point persistence engine test.
- `src/tests/spreadsheet-product.test.ts`: 9-point spreadsheet product test.
- `src/lib/sanity.test.ts`: 2-point sanity test.
- `tests/browser-e2e-connections.ts`: Playwright real browser connection test.
- `tests/browser-e2e-formatting.ts`: Playwright real browser formatting & reload persistence test.
- `tests/browser-e2e-import.ts`: Playwright real browser 8-format import test.
- `tests/browser-admin-ui-audit.ts`: Playwright admin panel 7-step E2E test.
- `tests/e2e-permission-enforcement.ts`: Playwright VIEW/EDIT/HIDDEN enforcement test.
- `tests/final-db-verification.ts`: Direct PostgreSQL SQL orphan & FK integrity test.
