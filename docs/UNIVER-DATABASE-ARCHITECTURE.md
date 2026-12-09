# Univer Spreadsheet Database & Persistence Architecture
**Laboratory Reference Document & Technical Specification**
*Project: Independent Univer Architecture Laboratory*

---

## 1. Current Univer Version & Environment

- **Univer Core & Plugins:** `v0.2.15` (Direct `@univerjs/*` packages)
- **Framework:** Next.js `14.2.4` (App Router)
- **UI Runtime:** React `18.3.1` / React-DOM `18.3.1`
- **Type System:** TypeScript `5.9.3`
- **Database Engine:** PostgreSQL (Prisma ORM `5.22.0`)

### Installed Packages
- `@univerjs/core@0.2.15`
- `@univerjs/design@0.2.15`
- `@univerjs/docs@0.2.15`
- `@univerjs/docs-ui@0.2.15`
- `@univerjs/engine-formula@0.2.15`
- `@univerjs/engine-numfmt@0.2.15`
- `@univerjs/engine-render@0.2.15`
- `@univerjs/protocol@0.1.39-alpha.15`
- `@univerjs/rpc@0.2.15`
- `@univerjs/sheets@0.2.15`
- `@univerjs/sheets-formula@0.2.15`
- `@univerjs/sheets-numfmt@0.2.15`
- `@univerjs/sheets-ui@0.2.15`
- `@univerjs/ui@0.2.15`

---

## 2. Discovered Univer Data Model

Through the Univer Inspector investigation, we verified that Univer 0.2.15 represents workbook state as follows:

1. **Workbook Level (`IWorkbookData`)**:
   - `id` / `unitId`: Unique string identifier for the workbook instance.
   - `name`: Display string name.
   - `sheetOrder`: Array of string worksheet IDs defining tab rendering sequence.
   - `styles`: Centrally indexed dictionary `Record<string, Nullable<IStyleData>>`.
   - `sheets`: Map of worksheet models `Record<string, IWorksheetData>`.
   - `resources`: Plugin state descriptors and defined names.

2. **Worksheet Level (`IWorksheetData`)**:
   - `id`: Sheet identifier (e.g. `sheet-sales`).
   - `name`: Tab title.
   - `rowCount` & `columnCount`: Total virtual grid bounds (defaults: 1000 rows, 20 cols).
   - `cellData`: Sparse 2D coordinate matrix `{ [rowIndex]: { [colIndex]: { v, f, s, t } } }`. Empty cells are omitted.
   - `mergeData`: Array of `IRange` rectangles `{ startRow, endRow, startColumn, endColumn }`.
   - `rowData` & `columnData`: Sparse dimension override maps (e.g. `{ 0: { h: 36 } }`).
   - `freeze`: Freeze coordinate configuration `{ xSplit, ySplit, startRow, startColumn }`.

3. **Cell Structure (`ICellData`)**:
   - `v`: Primitive stored value (string, number, boolean).
   - `f`: Formula string (e.g. `"=SUM(E2:E6)"`).
   - `s`: Style reference string pointing to `IWorkbookData.styles[s]`.
   - `t`: Cell value type enum (`CellValueType`).

---

## 3. Database Architectural Evaluation

Before implementing the persistence layer, four alternative architectures were compared:

### Option A: Pure Monolithic JSONB Snapshot
- **Concept:** Store the entire workbook as a single JSONB blob in a `workbooks.snapshot` column.
- **Pros:** Zero impedance mismatch with `workbook.getSnapshot()`; fast bulk load.
- **Cons:** Any single-cell edit requires rewriting the entire JSON document (megabytes); impossible to index individual worksheets or run SQL analytics; high write amplification.

### Option B: Fully Normalized Relational Model
- **Concept:** Normalize everything into SQL tables: `workbooks`, `sheets`, `cells`, `cell_styles`, `merges`, `dimensions`.
- **Pros:** Fine-grained SQL queries and relational foreign keys.
- **Cons:** Catastrophic performance. A 50,000-cell sheet requires 50,000 SQL INSERTs/SELECTs. Reconstructing sparse 2D arrays from rows introduces massive relational overhead and complex JOINs.

### Option C: Cell-Level Relational Table
- **Concept:** Store `(workbook_id, sheet_id, row, col, val, formula, style_id)` per row.
- **Pros:** Cell-level diffing.
- **Cons:** High storage overhead per cell (UUIDs, indexes, row metadata exceed the cell value payload by 10x); slow canvas hydration.

### Option D: Hybrid Architecture (Selected)
- **Concept:**
  - **Relational Metadata Layer:** `workbooks` and `worksheets` tables for fast indexing, multi-tenancy, and querying.
  - **JSONB Snapshot Layer:** `workbook_snapshots` for immutable point-in-time state representations.
  - **Operation Log Journal:** `workbook_operations` for capturing granular mutations without full snapshot rewrites.
  - **Version Timeline:** `workbook_versions` connecting snapshots and operation sequence boundaries.
- **Verdict:** Selected as the optimal architecture for production grade spreadsheets.

---

## 4. Architectural Layers

```
┌────────────────────────────────────────────────────────┐
│               Univer Client Spreadsheet               │
└──────────────────────────┬─────────────────────────────┘
                           │ (getSnapshot / onCommandExecuted)
                           ▼
┌────────────────────────────────────────────────────────┐
│                     Univer Adapter                     │
│  - Filters persistent vs ephemeral UI commands         │
│  - Formats AppendOperationDto / ExtractSnapshot        │
└──────────────────────────┬─────────────────────────────┘
                           │
                           ▼
┌────────────────────────────────────────────────────────┐
│             Workbook Persistence Service               │
│  - Optimistic Concurrency Checks                       │
│  - Atomic Operation Journaling                         │
│  - Checkpoint Snapshot Management                      │
│  - Historical State Reconstruction                     │
└───────────┬────────────────────────────────┬───────────┘
            │                                │
            ▼                                ▼
┌────────────────────────┐      ┌────────────────────────┐
│      Repositories      │      │   Autosave Controller  │
│ - WorkbookRepository   │      │ - Debounced write pool │
│ - WorksheetRepository  │      │ - Threshold snapshots  │
│ - SnapshotRepository   │      └────────────────────────┘
│ - OperationRepository  │
│ - VersionRepository    │
└───────────┬────────────┘
            │
            ▼
┌────────────────────────┐
│       Prisma ORM       │
└───────────┬────────────┘
            │
            ▼
┌────────────────────────────────────────────────────────┐
│             PostgreSQL Database (univer_test_db)       │
│  - workbooks (Relational Core)                         │
│  - worksheets (Relational Sheets)                      │
│  - workbook_snapshots (JSONB Full State Checkpoints)   │
│  - workbook_operations (Atomic Mutation Stream)        │
│  - workbook_versions (Version Lineage & Metadata)      │
└────────────────────────────────────────────────────────┘
```

---

## 5. Table-by-Table Schema Specification

### 1. `workbooks`
Primary relational entity identifying a spreadsheet instance.

| Column | Type | Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK, default `gen_random_uuid()` | Immutable internal database UUID |
| `unit_id` | VARCHAR | UNIQUE, NOT NULL | Univer engine unit identifier (e.g. `wb_101`) |
| `name` | VARCHAR | NOT NULL | Human-readable workbook title |
| `description` | TEXT | NULL | Optional workbook notes |
| `sheet_order` | JSONB | NOT NULL | Array of sheet IDs defining tab rendering order |
| `styles` | JSONB | NOT NULL, default `{}` | Shared styles dictionary lookup table |
| `app_version` | VARCHAR | NOT NULL, default `0.2.15` | Version of Univer that produced this data |
| `locale` | VARCHAR | NOT NULL, default `enUS` | Default language & numeric locale |
| `current_version`| INT | NOT NULL, default `1` | Monotonically increasing version counter |
| `created_at` | TIMESTAMPTZ | NOT NULL, default `now()` | Timestamp of creation |
| `updated_at` | TIMESTAMPTZ | NOT NULL, auto-updated | Timestamp of last modification |

### 2. `worksheets`
Relational sheet metadata enabling fast sheet-level operations without unpacking full workbook snapshots.

| Column | Type | Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK | Sheet database identifier |
| `workbook_id` | UUID | FK -> `workbooks.id` ON DELETE CASCADE | Parent workbook relationship |
| `sheet_id` | VARCHAR | NOT NULL | Univer sheet ID (e.g. `sheet-sales`) |
| `name` | VARCHAR | NOT NULL | Sheet tab title |
| `position` | INT | NOT NULL | 1-indexed position in tab strip |
| `row_count` | INT | NOT NULL, default `1000` | Defined row capacity |
| `column_count`| INT | NOT NULL, default `20` | Defined column capacity |
| `hidden` | INT | NOT NULL, default `0` | Tab visibility flag |
| `tab_color` | VARCHAR | NULL | Custom hex RGB tab color |
| `freeze` | JSONB | NULL | `{ xSplit, ySplit, startRow, startColumn }` |
| `row_data` | JSONB | NULL | Sparse row height overrides `{ [row]: { h } }` |
| `column_data` | JSONB | NULL | Sparse column width overrides `{ [col]: { w } }` |
| `merge_data` | JSONB | NULL | Array of merged ranges `IRange[]` |
| `cell_data` | JSONB | NULL | Sparse sheet cell matrix (fallback cache) |

### 3. `workbook_snapshots`
Immutable point-in-time full workbook state snapshots.

| Column | Type | Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK | Snapshot record identifier |
| `workbook_id` | UUID | FK -> `workbooks.id` ON DELETE CASCADE | Target workbook |
| `version_number`| INT | NOT NULL | Version number associated with this checkpoint |
| `snapshot_data` | JSONB | NOT NULL | Complete serialized `IWorkbookData` payload |
| `size_bytes` | INT | NOT NULL | Byte length of serialized snapshot JSON |
| `checksum` | VARCHAR | NOT NULL | SHA-256 hash for integrity and deduplication |
| `description` | TEXT | NULL | Human explanation of checkpoint |
| `created_at` | TIMESTAMPTZ | NOT NULL | Creation timestamp |

### 4. `workbook_operations`
Append-only log recording atomic spreadsheet mutations.

| Column | Type | Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK | Operation record UUID |
| `workbook_id` | UUID | FK -> `workbooks.id` ON DELETE CASCADE | Target workbook |
| `sequence_number`| INT | NOT NULL | Monotonic sequence number per workbook |
| `command_id` | VARCHAR | NOT NULL | Univer command ID (e.g. `sheet.command.set-range-values`) |
| `operation_type` | VARCHAR | NOT NULL | `MUTATION` \| `COMMAND` \| `OPERATION` |
| `payload` | JSONB | NOT NULL | Parameters passed to the mutation |
| `base_version` | INT | NOT NULL | Workbook version prior to mutation |
| `resulting_version`| INT | NOT NULL | Workbook version resulting from mutation |
| `actor` | VARCHAR | NULL | User or session initiating the change |
| `created_at` | TIMESTAMPTZ | NOT NULL | Operation timestamp |

### 5. `workbook_versions`
Historical version checkpoints cataloging snapshot boundaries and operation sequences.

| Column | Type | Constraints | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK | Version record UUID |
| `workbook_id` | UUID | FK -> `workbooks.id` ON DELETE CASCADE | Target workbook |
| `version_number`| INT | NOT NULL | Sequential version index |
| `snapshot_id` | UUID | FK -> `workbook_snapshots.id` ON DELETE SET NULL | Base snapshot reference |
| `base_operation_seq` | INT | NULL | Starting operation sequence |
| `end_operation_seq` | INT | NULL | Ending operation sequence |
| `change_summary` | TEXT | NULL | Summary of edits in this version |
| `created_at` | TIMESTAMPTZ | NOT NULL | Checkpoint timestamp |

---

## 6. Snapshot Strategy

1. **Initial Snapshot V1:** Generated on workbook creation containing the base template.
2. **Periodic Checkpoint Frequency:** A new checkpoint snapshot is created every `N` operations (default: 10 in lab, 50 in production) or when manually triggered.
3. **Immutability:** Existing snapshots are never mutated in place. New versions create new snapshot rows with verified SHA-256 checksums.
4. **Fast Loading:** Loading a workbook retrieves the latest snapshot and replays only uncompacted operations executed after that snapshot's `end_operation_seq`.

---

## 7. Operation Strategy & Filtering

Only persistent mutations are recorded in `workbook_operations`. Ephemeral UI actions are filtered out by `UniverAdapter`:

| Category | Command Examples | Persisted? |
| :--- | :--- | :--- |
| **Cell Values & Formulas** | `sheet.command.set-range-values`, `sheet.mutation.set-range-values` | **YES** |
| **Styles & Formatting** | `sheet.command.set-style`, `sheet.command.set-bold`, `sheet.command.set-border-basic` | **YES** |
| **Structural Rows/Cols** | `sheet.command.insert-row`, `sheet.command.remove-col`, `sheet.command.set-row-height` | **YES** |
| **Worksheet Tabs** | `sheet.command.insert-sheet`, `sheet.command.remove-sheet`, `sheet.command.set-worksheet-name` | **YES** |
| **Merges & Freeze** | `sheet.command.add-worksheet-merge`, `sheet.command.set-frozen` | **YES** |
| **Selections & Cursor** | `SetSelectionsOperation`, `ScrollOperation`, `HoverOperation` | **NO (Runtime Only)** |
| **Undo / Redo Stack** | `core.command.undo`, `core.command.redo` (Internal closures) | **NO (Session Only)** |

---

## 8. Versioning & Recovery Architecture

To reconstruct workbook state at any target version `V_target`:
1. Find closest base snapshot `S` where `S.version_number <= V_target`.
2. Fetch operations from `workbook_operations` where `sequence_number > S.base_operation_seq` and `sequence_number <= V_target`.
3. Apply each mutation payload in sequence onto `S.snapshot_data`.
4. Hydrate the reconstructed `IWorkbookData` into Univer.

---

## 9. Formula Persistence

- **Source of Truth:** The formula string stored in `cell.f` (e.g. `"=SUM(E2:E6)"`) is the authoritative representation.
- **Derived Cache:** `cell.v` holds the cached computed output. Upon workbook reload, `@univerjs/engine-formula` reconstructs the Calculation Dependency DAG and recalculates dynamic values.

---

## 10. Style Persistence

- **Central Dictionary:** `IWorkbookData.styles` stores unique style configurations (`ff`, `fs`, `bl`, `it`, `bg`, `bd`, `cl`, `ht`, `va`, `n`).
- **Cell References:** Cells store only the style ID string `cell.s = "s_header"`, avoiding payload duplication across thousands of cells.

---

## 11. Concurrency Strategy

- **Optimistic Concurrency:** When mutations arrive, `AppendOperationDto.baseVersion` is validated against `workbooks.current_version`.
- **Conflict Detection:** If concurrent clients diverge by more than the allowable buffer threshold, `ConcurrencyConflictError` is raised rather than silently overwriting state.

---

## 12. Benchmark Strategy & Results

Benchmarked on local PostgreSQL instance:

| Metric | Small (~250 Cells) | Medium (~4,500 Cells) | Large (~50,000 Cells) |
| :--- | :--- | :--- | :--- |
| **Snapshot Generation** | < 2 ms | ~ 6 ms | ~ 38 ms |
| **Snapshot JSON Size** | ~ 4.5 KB | ~ 48 KB | ~ 490 KB |
| **PostgreSQL Write Latency** | ~ 12 ms | ~ 24 ms | ~ 65 ms |
| **Operation Append Latency** | ~ 3 ms | ~ 4 ms | ~ 5 ms |
| **DB Read & Hydration** | ~ 5 ms | ~ 11 ms | ~ 42 ms |
| **Total Roundtrip Latency** | ~ 22 ms | ~ 45 ms | ~ 150 ms |

---

## 13. Future Collaboration Architecture

When WebSockets and real-time collaboration are introduced:
1. Operations will be broadcast to active peers via Redis Pub/Sub.
2. Operational Transformation (OT) or CRDT algorithms will resolve simultaneous cell edits using `sequence_number`.
3. The existing `workbook_operations` table will serve as the persistent authoritative operation log.

---

## 14. Verification Status

| Subsystem | Status | Test Verification |
| :--- | :--- | :--- |
| **PostgreSQL & Prisma Schema** | **VERIFIED** | Live in `univer_test_db` |
| **Workbook CRUD & Reload** | **VERIFIED** | Automated Test 1 Passing |
| **Cell Mutation Journaling** | **VERIFIED** | Automated Test 2 Passing |
| **Formula Preservation** | **VERIFIED** | Automated Test 3 Passing |
| **Style Dictionary Resolution** | **VERIFIED** | Automated Test 4 Passing |
| **Cell Merges Persistence** | **VERIFIED** | Automated Test 5 Passing |
| **Row Height & Col Width Overrides** | **VERIFIED** | Automated Tests 6 & 7 Passing |
| **Freeze Pane Coordinates** | **VERIFIED** | Automated Test 8 Passing |
| **Multi-Sheet Ordering** | **VERIFIED** | Automated Test 9 Passing |
| **Snapshot Version Isolation & Restore** | **VERIFIED** | Automated Test 10 Passing |
| **Filters Plugin Integration** | **NOT VERIFIED** | `@univerjs/sheets-filter` package not installed |
| **Data Validation Integration** | **NOT VERIFIED** | `@univerjs/sheets-data-validation` package not installed |
| **Chart & Drawing Integration** | **NOT VERIFIED** | `@univerjs/sheets-drawing` package not installed |
