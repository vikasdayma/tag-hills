# Univer Spreadsheet Access Control & Admin System Architecture

## 1. Executive Summary

This document describes the architectural design and implementation of the independent Admin Panel and Fine-Grained Spreadsheet Access Control System for the Univer Spreadsheet platform.

The system enforces strict multi-tenant access control from workspace level down to individual spreadsheet cells, with a server-authoritative security model where unauthorized data is **never sent to the client browser**.

---

## 2. Core Concepts & Relationship Model

The access control model follows a normalized relational structure:

```
[User (Admin / Employee)]
       │ (M:N via UserRole)
       ▼
    [Role]
       │ (M:N via WorkspaceMembership)
       ▼
  [Workspace]
       │ (1:N via WorkspaceWorkbook)
       ▼
   [Workbook] (Existing Univer relational root)
       │ (1:N)
       ▼
  [Worksheet]
       │
       ▼
[PermissionPolicy] (Role + Workspace + Workbook + Worksheet)
       │ (1:N)
       ▼
[PermissionRule] (Dimension: COLUMN | ROW | CELL -> Access: VIEW | EDIT | HIDDEN)
```

---

## 3. Security Model & Precedence Rules

### 3.1 Three Access Levels
1. **EDIT**: The user can view cell data, calculate formulas, and submit mutation operations to update cell content.
2. **VIEW**: The user can see cell data and formatted output, but direct mutation operations return HTTP 403.
3. **HIDDEN**: The cell data and formulas are completely removed on the server before the `IWorkbookData` payload is transmitted to the client. The grid layout coordinates are preserved to prevent layout destruction.

### 3.2 Precedence Hierarchy (Most Specific Wins)
When resolving cell-level permissions for a given worksheet:

```
CELL Exception Rule
       ↓ (if not matched)
ROW Range Rule
       ↓ (if not matched)
COLUMN Range Rule
       ↓ (if not matched)
WORKSHEET Default Access
       ↓ (if not matched)
WORKSPACE Default Access
       ↓ (if not matched)
ROLE Default Access (HIDDEN)
```

### 3.3 Multiple Roles Resolution (Most Restrictive Wins)
If an employee is assigned multiple roles that conflict on a specific cell or column, the system enforces **Most Restrictive Wins**:

```
HIDDEN > VIEW > EDIT
```

*Example:* If Role A grants `EDIT` on Column C, but Role B designates Column C as `HIDDEN`, the user's effective access on Column C is **`HIDDEN`**.

---

## 4. Authentication Architecture

- **Session Type:** Stateless JWT signed with HMAC-SHA256 using `jose`.
- **Storage:** Secure `HttpOnly`, `SameSite=Lax` cookie named `session-token`.
- **LocalStorage Usage:** **Strictly Forbidden** for security tokens.
- **Password Security:** Salted hashes using `bcryptjs` with a cost factor of 12. Plaintext passwords are never stored in the database or exposed in responses.
- **First Admin Bootstrap:** Automatic initialization from environment variables (`ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`) if no admin user exists.

---

## 5. API Route Matrix

### 5.1 Authentication Routes
- `POST /api/auth/login` — Authenticates credentials, logs audit event, sets `HttpOnly` cookie.
- `POST /api/auth/logout` — Clears session cookie and records audit log.
- `GET  /api/auth/me` — Returns current authenticated user profile and system role.

### 5.2 Admin Management Routes (Requires ADMIN Role)
- `GET/POST   /api/admin/employees` — List and create employee accounts.
- `GET/PUT/DELETE /api/admin/employees/[id]` — Retrieve, update, or deactivate employee.
- `POST       /api/admin/employees/[id]/roles` — Assign role to employee.
- `DELETE     /api/admin/employees/[id]/roles/[roleId]` — Revoke role from employee.
- `POST       /api/admin/employees/[id]/reset-password` — Generate temporary password.
- `GET        /api/admin/employees/[id]/effective-access` — Inspect calculated effective workspaces.
- `GET/POST   /api/admin/roles` — List and create roles.
- `GET/PUT/DELETE /api/admin/roles/[id]` — Role details and management.
- `GET/POST   /api/admin/roles/[id]/permissions` — Query and save fine-grained permission policies.
- `GET/POST   /api/admin/workspaces` — Workspace management.
- `GET/PUT/DELETE /api/admin/workspaces/[id]` — Workspace details.
- `POST/DELETE /api/admin/workspaces/[id]/workbooks` — Assign/unassign workbooks to workspace.
- `POST/DELETE /api/admin/workspaces/[id]/roles` — Grant/revoke role membership to workspace.
- `GET        /api/admin/dashboard/stats` — Real-time system telemetry and audit summary.
- `GET        /api/admin/audit` — Searchable audit logs with actor and action filters.

### 5.3 Persistence Routes (Enforces Fine-Grained Authorization)
- `GET  /api/persistence/workbooks` — Lists only workbooks the employee is authorized to access (Admins see all).
- `GET  /api/persistence/workbooks/[id]` — Loads workbook with **server-side filtering** applied via `filterWorkbookData`.
- `POST /api/persistence/operations` — Validates `canEditCell` before persisting any mutation. Returns HTTP 403 on unauthorized edits.

---

## 6. Audit Logging
Every security-sensitive operation is logged in PostgreSQL (`AuditLog` table) including:
- User logins and logouts
- Employee creations, updates, deactivations, and password resets
- Role assignments and revocations
- Workspace assignments and permission policy changes

---

## 7. Verification & Test Suite
The implementation includes a complete automated test suite in `tests/access-control.test.ts` covering:
1. Admin Bootstrap & JWT Session Token Integrity
2. Invalid & Tampered Token Rejection
3. Password Hashing, Verification & Temp Password Generation
4. Employee & Role Creation with Relations
5. Multi-Workspace Isolation & Workbook Assignment
6. Hierarchical Precedence Resolution (CELL > ROW > COLUMN > Worksheet Default)
7. Multiple Roles Most-Restrictive-Wins Resolution
8. Server-Side Data Filtering (Zero unauthorized data leak)
9. Server-Side Operation Authorization (`canEditCell` enforcement)
10. Audit Logging Persistence & Retrieval
