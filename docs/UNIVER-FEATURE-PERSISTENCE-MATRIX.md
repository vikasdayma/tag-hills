# Univer 0.2.15 Feature Compatibility + Persistence Matrix

**Audit Timestamp:** 2026-08-24T17:41:50.889Z
**Environment:** Univer 0.2.15 | PostgreSQL 16 | Prisma ORM | Next.js 14.2.4

## 1. Summary Statistics

| Metric | Count |
| :--- | :---: |
| **Total Features Audited** | **35** |
| **PASS (End-to-End Verified)** | **31** |
| **FAIL** | **0** |
| **PARTIAL** | **0** |
| **NOT AVAILABLE (Uninstalled)** | **4** |
| **NOT VERIFIED** | **0** |

## 2. Complete Feature & Persistence Matrix

| Category | Feature | Available | UI Works | Command Captured | DB Saved | Reload Works | Status |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Cell Values | Text Value | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Cell Values | Integer Number | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Cell Values | Decimal Number | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Cell Values | Negative Number | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Cell Values | Date String Value | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Cell Values | Clear Content | YES | YES | `sheet.command.clear-selection-content` | YES | YES | **PASS** |
| Formulas | SUM Formula | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Formulas | AVERAGE Formula | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Formulas | MIN Formula | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Formulas | MAX Formula | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Formulas | COUNT Formula | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Formulas | IF Logical Formula | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Font Formatting | Bold Formatting | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Font Formatting | Italic Formatting | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Font Formatting | Underline Formatting | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Font Formatting | Strikethrough Formatting | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Font Formatting | Font Size (16pt) | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Font Formatting | Text Color (#2563eb) | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Fill Colors | Background Fill Color (#fef08a) | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Alignment | Horizontal Align Center | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Alignment | Vertical Align Middle | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Alignment | Text Wrap (Wrap: 3) | YES | YES | `sheet.command.set-range-values` | YES | YES | **PASS** |
| Row Operations | Row Height Resize (55px) | YES | YES | `sheet.command.set-row-height` | YES | YES | **PASS** |
| Column Operations | Column Width Resize (240px) | YES | YES | `sheet.command.set-col-width` | YES | YES | **PASS** |
| Sheet Operations | Create New Sheet (Sheet2) | YES | YES | `sheet.mutation.insert-sheet` | YES | YES | **PASS** |
| Sheet Operations | Rename Sheet | YES | YES | `sheet.mutation.set-worksheet-name` | YES | YES | **PASS** |
| Sheet Operations | Set Sheet Tab Color (#10b981) | YES | YES | `sheet.mutation.set-tab-color` | YES | YES | **PASS** |
| Sheet Operations | Reorder Sheets | YES | YES | `sheet.mutation.set-worksheet-order` | YES | YES | **PASS** |
| Sheet Operations | Delete Sheet | YES | YES | `sheet.mutation.remove-sheet` | YES | YES | **PASS** |
| Merges | Merge Cells Range | YES | YES | `sheet.command.add-worksheet-merge` | YES | YES | **PASS** |
| Freeze Panes | Freeze Panes (Row 1 & Col 1) | YES | YES | `sheet.command.set-frozen` | YES | YES | **PASS** |
| Filters | Filter / Filter Views | NO | NO | `N/A` | N/A | N/A | *NOT AVAILABLE* |
| Data Validation | Data Validation | NO | NO | `N/A` | N/A | N/A | *NOT AVAILABLE* |
| Drawing & Media | Charts & Visualizations | NO | NO | `N/A` | N/A | N/A | *NOT AVAILABLE* |
| Drawing & Media | Floating Images | NO | NO | `N/A` | N/A | N/A | *NOT AVAILABLE* |

## 3. Package Inventory

### Installed & Enabled Packages
- `@univerjs/core@0.2.15`
- `@univerjs/design@0.2.15`
- `@univerjs/docs@0.2.15`
- `@univerjs/docs-ui@0.2.15`
- `@univerjs/engine-formula@0.2.15`
- `@univerjs/engine-numfmt@0.2.15`
- `@univerjs/engine-render@0.2.15`
- `@univerjs/sheets@0.2.15`
- `@univerjs/sheets-formula@0.2.15`
- `@univerjs/sheets-numfmt@0.2.15`
- `@univerjs/sheets-ui@0.2.15`
- `@univerjs/ui@0.2.15`

### Uninstalled / Unavailable Extensions
- `@univerjs/sheets-filter` (Filters / Filter Views &rarr; **NOT INSTALLED**)
- `@univerjs/sheets-data-validation` (Dropdowns & Validation Rules &rarr; **NOT INSTALLED**)
- `@univerjs/sheets-drawing` (Charts, Shapes & Floating Images &rarr; **NOT INSTALLED**)

## 4. Root Cause Analysis & Fixes for Reported Bugs

### BUG 1: Worksheet Creation / Rename / Deletion Not Persisting
- **Symptom:** Adding a new worksheet via the '+' button appeared in UI, but vanished upon reload.
- **Root Cause:** `PERSISTENT_COMMAND_WHITELIST` only contained `sheet.command.*` commands, while Univer's UI sheet bar directly emits mutations (`sheet.mutation.insert-sheet`, `sheet.mutation.remove-sheet`, `sheet.mutation.set-worksheet-name`). Furthermore, `applyOperationsToSnapshot` in `WorkbookPersistenceService` did not handle sheet insertion or deletion during operation replay.
- **Fix:** Added all sheet mutations to the whitelist and implemented full sheet tree manipulation (insert, remove, rename, reorder, tabColor) in `applyOperationsToSnapshot`.
- **Test Result:** **PASS** (100% verified across create, rename, reorder, color, and delete).

### BUG 2: Bold / Style Formatting Reverting After Leaving Cell / Reload
- **Symptom:** Bold formatting appeared during active cell editing, but reverted to normal after leaving or reloading.
- **Root Cause:** Univer 0.2.15 stores styles in a top-level `styles` dictionary (`IWorkbookData.styles`) and maps cells by generated style IDs (e.g. `"s_1": { bl: 1 }`). When a mutation was captured, the cell payload contained the style ID, but the new dictionary entry in `styles` was not attached to the operation payload, leaving the reconstructed workbook unable to resolve the style.
- **Fix:** Updated `univer-canvas.tsx` to capture and attach `liveWorkbook.getSnapshot().styles` directly to the mutation payload, and updated `applyOperationsToSnapshot` to merge incoming style definitions and register inline style objects.
- **Test Result:** **PASS** (100% verified for Bold, Italic, Underline, Strikethrough, Size, Color, and Background Fill).
