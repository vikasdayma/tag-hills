# 📘 Enterprise Business OS & Spreadsheet Engine — Master Operating Guidebook

Welcome to the **Master Operating Guidebook** for the Cellmate Business OS & Collaborative Spreadsheet Platform. This guidebook provides complete instructions, architecture diagrams, workflow references, and troubleshooting steps for both **Administrators** and **Employees**.

---

## 📑 Table of Contents

1. [System Architecture & Core Engine](#1-system-architecture--core-engine)
2. [Administrator Handbook](#2-administrator-handbook)
   - [2.1 Workspaces & Workbooks Structure](#21-workspaces--workbooks-structure)
   - [2.2 Granular Worksheet-Level Access Control](#22-granular-worksheet-level-access-control)
   - [2.3 Visual Role & Permission Policy Builder](#23-visual-role--permission-policy-builder)
   - [2.4 Managing Employees & System Roles](#24-managing-employees--system-roles)
   - [2.5 AppScripts & Automations Engine](#25-appscripts--automations-engine)
   - [2.6 Database Snapshots & Audit Trail](#26-database-snapshots--audit-trail)
3. [Employee Handbook](#3-employee-handbook)
   - [3.1 Accessing Workspaces & Sheets](#31-accessing-workspaces--sheets)
   - [3.2 Understanding Permission Modes (🔒 View Only vs ✎ Editable)](#32-understanding-permission-modes)
   - [3.3 Notes 📝 vs Comments 💬 — Two Distinct Features](#33-notes--vs-comments--)
   - [3.4 Multi-Cell Selection & Power Tools](#34-multi-cell-selection--power-tools)
   - [3.5 Formula Writing Guide & Error Prevention](#35-formula-writing-guide--error-prevention)
   - [3.6 Exporting & Importing Data](#36-exporting--importing-data)
4. [Troubleshooting & Error Resolution](#4-troubleshooting--error-resolution)
   - [Resolving #REF! (Invalid Reference)](#resolving-ref-invalid-reference)
   - [Resolving #NAME? (Unrecognized Name)](#resolving-name-unrecognized-name)
   - [Restoring Clean Values with 1-Click Repair](#restoring-clean-values-with-1-click-repair)
5. [Keyboard Shortcuts Cheat Sheet](#5-keyboard-shortcuts-cheat-sheet)

---

## 1. System Architecture & Core Engine

The platform is designed for sub-second collaborative performance, strict data isolation, and enterprise-grade permission enforcement across spreadsheets.

```mermaid
flowchart TD
    User([👤 User / Employee / Admin]) -->|HTTPS / Next.js Edge| Middleware[🛡️ Edge Security Middleware]
    Middleware -->|Verified Session| Router{System Role?}
    Router -->|ADMIN| AdminSuite[👑 Admin Management Suite]
    Router -->|EMPLOYEE| WorkspaceGrid[📊 Workspace Grid & Authorized Sheets]

    AdminSuite --> Engine[⚙️ Permissions & Policy Engine]
    WorkspaceGrid --> Engine

    Engine --> Storage[(🐘 PostgreSQL Database)]
    Storage --> Operations[📝 Append-Only Mutation Journal]
    Storage --> Snapshots[📸 Checkpoint Snapshots]
    Storage --> CellNotes[📝 cell_notes Table]
    Storage --> CellComments[💬 workbook_cell_comments Table]

    Engine --> UniverCanvas[🖥️ Univer 0.2.15 Spreadsheet Canvas]
    UniverCanvas --> ClientCache[(⚡ Client-Side IndexedDB Cache)]
```

### Key Pillars:
- **Instant Hydration**: Client cache accelerates initial loads to < 200ms.
- **Granular Security**: Three-tiered permissions (Workspace level → Workbook level → Worksheet level → Column/Row/Cell level).
- **Data Protection**: Employees only receive authorized cells in data payloads; restricted worksheets and columns are completely stripped at the API layer.
- **Univer Admin Bypass**: Administrators have zero read-only interference, zero color corruptions, and complete editing control.

---

## 2. Administrator Handbook

### 2.1 Workspaces & Workbooks Structure
The platform organizes enterprise data in a hierarchical tree:
1. **Workspaces**: High-level departmental divisions (e.g. *Production*, *Logistics*, *Finance*).
2. **Workbooks**: Spreadsheets contained within a workspace (e.g. *Copy of Product & PO Master Sheet*).
3. **Worksheets**: Individual tabs inside a workbook (e.g. *Purchase Orders*, *Model No. Chart*).

---

### 2.2 Granular Worksheet-Level Access Control

Administrators can decide exactly which sheets inside a multi-sheet spreadsheet an employee is allowed to open.

```mermaid
graph TD
    WB[Workbook: Master Operations] --> S1[📋 Worksheet 1: Purchase Orders]
    WB --> S2[📋 Worksheet 2: Model No. Chart]
    WB --> S3[📋 Worksheet 3: Financial Summary]

    EmpA([👤 Employee A: Purchasing]) -->|Access Granted| S1
    EmpA -.->|Access Denied - Redacted| S2
    EmpA -.->|Access Denied - Redacted| S3

    EmpB([👤 Employee B: Design]) -.->|Access Denied| S1
    EmpB -->|Access Granted| S2
    EmpB -.->|Access Denied| S3

    Admin([👑 Administrator]) -->|Full Access| WB
```

#### How to Configure Sheet Access for an Employee:
1. Navigate to **Admin Dashboard** → **Employees** (`/admin/employees`).
2. Click on the employee (or click **Manage**).
3. Switch to **Tab 3: Spreadsheets** (`Assigned Spreadsheets`).
4. Select the workspace and workbook.
5. If the workbook has multiple worksheets, individual worksheet checkboxes appear:
   - Check `[✓] Purchase Orders` to grant access.
   - Uncheck `[ ] Model No. Chart` to restrict access.
6. Click **Save Workbook Assignments**.
7. *Result*: When Employee A opens the spreadsheet, unauthorized tabs do not exist in their interface or network payload.

---

### 2.3 Visual Role & Permission Policy Builder

Navigate to **Admin Dashboard** → **Roles & Permissions** → Select Role (`/admin/roles/[id]`).

#### The Interactive Worksheet Tabs Navigator:
Right below the Workspace & Workbook dropdowns, you will see the **Active Scope Navigator**:
- `[ 🌐 Entire Workbook ]`: Sets default baseline rules for all sheets.
- `[ 📋 Sheet 1 (2 cols) ]`: Configures overrides specifically for Sheet 1.
- `[ 📋 Sheet 2 (Inherited) ]`: Indicates that Sheet 2 currently inherits workbook defaults.

#### Access Levels:
| Level | Badge | Meaning |
|---|---|---|
| **EDIT** | ✎ Emerald | Fully visible and editable by users with this role. |
| **VIEW** | 🔒 Blue | Visible in read-only mode; cell values cannot be changed. |
| **HIDDEN** | 🚫 Rose | Redacted entirely from the client; column or sheet is omitted. |

#### Configuring Column Rules:
1. In the visual column grid, click any column badge (e.g., Column `H`).
2. Toggle between **EDIT**, **VIEW ONLY**, and **HIDDEN**.
3. Use the **Bulk Column Access** dropdown to set ranges (e.g. Columns `A` to `F` as `VIEW ONLY`).
4. Click **Save Policy to PostgreSQL**.

---

### 2.4 Managing Employees & System Roles
- **System Roles**:
  - `ADMIN`: Global bypass, full access to all workspaces, roles, sheets, and automations.
  - `EMPLOYEE`: Access strictly governed by assigned workspaces, roles, and worksheet policies.
- **Temporary Password Generation**: Uses cryptographically secure CSPRNG (`crypto.randomBytes`).

---

### 2.5 AppScripts & Automations Engine
For complex workflows (such as *Copy of Product & PO Master Sheet*), open the **⚡ Automations** drawer:
- **PriceList Update**: Syncs product unit prices and calculates total values automatically.
- **Model Count Aggregation**: Calculates unique model counts across all orders.
- **Duplicate Check Audit**: Flags repeated or conflicting model entries.
- **Model Chart Update**: Populates the matrix in *Model No. Chart* from order records.
- **Health Check & Error Repair**: Scans and cleans broken formulas (`#REF!`, `#NAME?`).

---

## 3. Employee Handbook

### 3.1 Accessing Workspaces & Sheets
1. Log into your account at `/login`.
2. You will be redirected instantly to your **Workspaces** overview (`/workspaces`).
3. Click on any assigned workspace to view available spreadsheets.
4. Click on a spreadsheet to launch the live interactive editor (`/workbook/[id]`).

---

### 3.2 Understanding Permission Modes
When viewing a sheet:
- **✎ Editable Columns**: Headers and cells allow normal typing and formula entry.
- **🔒 View Only Columns**: Protected by the policy engine. If you attempt to edit a read-only column, an amber toast notification appears:
  `⚠️ Cannot fill: Column F is Read-Only (VIEW ONLY).`
- **🚫 Hidden Columns**: Excluded from the sheet for security and confidentiality.

---

### 3.3 Notes 📝 vs Comments 💬 — Two Distinct Features

Google Sheets separates static labels from interactive discussions. Our platform mirrors this exact distinction:

| Feature | Notes 📝 | Comments 💬 |
|---|---|---|
| **Purpose** | Plain-text reference, data definition, or reminder. | Team discussions, asking questions, assigning action items. |
| **Replies?** | ❌ No replies (static label only). | ✅ Threaded replies supported. |
| **Resolution?** | ❌ No resolution tracking. | ✅ Mark thread as "Resolved". |
| **Shortcut** | <kbd>Shift</kbd> + <kbd>F2</kbd> | <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>M</kbd> |
| **Toolbar Button** | `📝 Note (A1)` | `💬 Comment (A1)` |
| **Instant Display** | Yellow floating sticky note card upon cell selection. | Discussion card popover / Comments sidebar drawer. |

```mermaid
graph LR
    Cell[🎯 Target Cell] --> Choice{What do you need?}
    Choice -->|Quick static context/definition| NoteCard[📝 Cell Note]
    Choice -->|Interactive discussion with replies| CommentThread[💬 Comment Thread]

    NoteCard -->|Shift + F2| Modal1[Plain-Text Sticky Modal]
    CommentThread -->|Ctrl + Alt + M| Modal2[Threaded Discussion Card]
```

#### How to Use Notes 📝:
1. Click on any cell (e.g. `J8`).
2. Press <kbd>Shift</kbd> + <kbd>F2</kbd> (or click **📝 Note** in the toolbar).
3. Type your plain-text note (e.g., `"Updated price verified by Supplier on Monday"`).
4. Press <kbd>Ctrl</kbd> + <kbd>Enter</kbd> to save.
5. Whenever anyone clicks that cell, a yellow sticky note card appears on screen displaying the note, author, and timestamp.
6. To delete, click **🗑️ Delete** inside the note card or modal.

#### How to Use Comments 💬:
1. Click on any cell.
2. Press <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>M</kbd> (or click **💬 Comment** in the toolbar).
3. Type your comment and click **Post Comment**.
4. To view all comments, click **💬 Comments** in the top toolbar to open the sidebar drawer.
5. Team members can post replies or click **Resolve** once finished.

---

### 3.4 Multi-Cell Selection & Power Tools

When you click and drag to select multiple cells, a floating pill appears at the top:

```
[ 33 cells selected ]  [ ⚡ Fill Down Ctrl+D ]  [ ⚡ Fill Right Ctrl+R ]  [ 🔤 e.g. 100 or =K8+L8 ]  [ Apply Ctrl+Enter ]  [ 🧹 Clear Errors ]
```

- **⚡ Fill Down (<kbd>Ctrl</kbd> + <kbd>D</kbd>)**: Copies the top cell's value or formula downwards across all selected rows.
- **⚡ Fill Right (<kbd>Ctrl</kbd> + <kbd>R</kbd>)**: Copies the leftmost cell's value or formula rightwards across all selected columns.
- **Quick Input & Batch Fill (<kbd>Ctrl</kbd> + <kbd>Enter</kbd>)**:
  - Type any number or text (e.g. `100` or `"Active"`) and press <kbd>Ctrl</kbd> + <kbd>Enter</kbd> to populate all selected cells immediately.
  - The mode indicator automatically displays `🔤` for values or `fx` when typing formulas starting with `=`.
- **🧹 Clear Errors**: Appears if any selected cell has `#REF!` or `#NAME?`. Clears errors with a single click.

---

### 3.5 Formula Writing Guide & Error Prevention

#### How Formulas Work:
All formulas **must start with an equals sign (`=`)**.

```
✅ Correct Formulas:
=K8+L8              (Adds cell K8 and L8)
=K8*L8              (Multiplies cell K8 and L8)
=SUM(K8:L8)         (Calculates sum of range K8 through L8)
=AVERAGE(A1:A10)    (Calculates average of range A1 to A10)
=IF(K8>0, "Yes", "No") (Conditional logic with quoted strings)

❌ Incorrect Formulas:
=K+L                (ERROR: No row numbers! Causes #NAME?)
=SUM(:)             (ERROR: Missing range boundaries! Causes #REF!)
=Approved           (ERROR: Text without quotes! Causes #NAME?)
```

#### Relative vs. Absolute References (`$`):
- **Relative (`K8`)**: When filled down to row 9, automatically shifts to `K9`.
- **Absolute (`$K$8`)**: Stays locked to cell `K8` regardless of where it is copied.
- **Mixed (`$K8`)**: Column `K` is locked, but row number shifts.

---

## 4. Troubleshooting & Error Resolution

### Resolving #REF! (Invalid Reference)
- **Why it happens**: A formula refers to a cell that does not exist or has an invalid range token (e.g. `=SUM(:)`).
- **How to fix**:
  1. Select the cell.
  2. In the formula bar, replace the invalid formula with the correct cell references (e.g., `=K8+L8`).
  3. Or select the cell range and click **🧹 Clear Errors** in the floating bar.

### Resolving #NAME? (Unrecognized Name)
- **Why it happens**: Text inside a formula was entered without quotation marks, or an unrecognized function was entered.
- **How to fix**: Wrap text in double quotes (e.g. `="Pending"` instead of `=Pending`) or check function spelling (`SUM`, `AVERAGE`, `COUNT`).

### Restoring Clean Values with 1-Click Repair
If cells accidentally became `#REF!` during mass operations:
1. Open the spreadsheet as Admin.
2. Click **⚡ Automations** in the top bar.
3. Run **Formula Health & Error Repair** to restore clean formulas and values across the entire worksheet.

---

## 5. Keyboard Shortcuts Cheat Sheet

| Action | Shortcut (Windows) | Shortcut (macOS) |
|---|---|---|
| **Add / Edit Note** | <kbd>Shift</kbd> + <kbd>F2</kbd> | <kbd>Shift</kbd> + <kbd>F2</kbd> |
| **Add Comment** | <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>M</kbd> | <kbd>Cmd</kbd> + <kbd>Option</kbd> + <kbd>M</kbd> |
| **Find in Sheet** | <kbd>Ctrl</kbd> + <kbd>F</kbd> | <kbd>Cmd</kbd> + <kbd>F</kbd> |
| **Fill Down** | <kbd>Ctrl</kbd> + <kbd>D</kbd> | <kbd>Cmd</kbd> + <kbd>D</kbd> |
| **Fill Right** | <kbd>Ctrl</kbd> + <kbd>R</kbd> | <kbd>Cmd</kbd> + <kbd>R</kbd> |
| **Batch Apply Selection** | <kbd>Ctrl</kbd> + <kbd>Enter</kbd> | <kbd>Cmd</kbd> + <kbd>Enter</kbd> |
| **Save Checkpoint** | <kbd>Ctrl</kbd> + <kbd>S</kbd> | <kbd>Cmd</kbd> + <kbd>S</kbd> |
| **Close / Dismiss** | <kbd>Esc</kbd> | <kbd>Esc</kbd> |

---

*Cellmate Business OS — Enterprise Spreadsheet Platform Documentation v2.4*
