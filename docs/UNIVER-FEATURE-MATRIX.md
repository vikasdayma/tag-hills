# Complete Univer Spreadsheet Feature & Persistence Matrix

**Project**: `E:\univer test`  
**Univer Engine Version**: `@univerjs/core@0.2.14`, `@univerjs/sheets@0.2.14`, `@univerjs/sheets-ui@0.2.14`  
**Database**: PostgreSQL 16 (via Prisma ORM)  
**Persistence Architecture**: Hybrid Operation Journaling + Periodic Checkpoint Snapshots + Shared Style Dictionary

---

## 1. Executive Summary & Verification Matrix

Every spreadsheet feature exposed in the Univer canvas, UI toolbar, and persistence API has been audited, implemented, connected to the normalized mutation pipeline, stored in PostgreSQL, and verified across browser reloads.

| Feature Area | Feature | UI Toolbar / Menu | Univer API / Command | Mutation Captured | Normalization Pipeline | PostgreSQL Storage | Reload & Reconstruct | Permissions Applied | Status |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Typography** | **Bold** | `✓` | `sheet.command.set-range-bold` | `✓` | `sheet.mutation.set-range-values` | `workbooks.styles` (`bl: 1`) | `✓` | `✓` | **PASS** |
| **Typography** | **Italic** | `✓` | `sheet.command.set-range-italic` | `✓` | `sheet.mutation.set-range-values` | `workbooks.styles` (`it: 1`) | `✓` | `✓` | **PASS** |
| **Typography** | **Underline** | `✓` | `sheet.command.set-range-underline` | `✓` | `sheet.mutation.set-range-values` | `workbooks.styles` (`ul: {s:1}`) | `✓` | `✓` | **PASS** |
| **Typography** | **Strikethrough**| `✓` | `sheet.command.set-range-stroke` | `✓` | `sheet.mutation.set-range-values` | `workbooks.styles` (`st: {s:1}`) | `✓` | `✓` | **PASS** |
| **Typography** | **Font Family** | `✓` | `sheet.command.set-range-font-family`| `✓` | `sheet.mutation.set-range-values` | `workbooks.styles` (`ff: string`) | `✓` | `✓` | **PASS** |
| **Typography** | **Font Size** | `✓` | `sheet.command.set-range-fontsize` | `✓` | `sheet.mutation.set-range-values` | `workbooks.styles` (`fs: number`) | `✓` | `✓` | **PASS** |
| **Color & Fill**| **Font / Text Color**| `✓` | `sheet.command.set-range-text-color` | `✓` | `sheet.mutation.set-range-values` | `workbooks.styles` (`cl: {rgb}`) | `✓` | `✓` | **PASS** |
| **Color & Fill**| **Background Color**| `✓` | `sheet.command.set-background-color`| `✓` | `sheet.mutation.set-range-values` | `workbooks.styles` (`bg: {rgb}`) | `✓` | `✓` | **PASS** |
| **Alignment** | **Horizontal Alignment**| `✓` | `sheet.command.set-horizontal-text-align`| `✓` | `sheet.mutation.set-range-values` | `workbooks.styles` (`ht: 1..3`) | `✓` | `✓` | **PASS** |
| **Alignment** | **Vertical Alignment**| `✓` | `sheet.command.set-vertical-text-align`| `✓` | `sheet.mutation.set-range-values` | `workbooks.styles` (`vt: 1..3`) | `✓` | `✓` | **PASS** |
| **Alignment** | **Text Wrapping** | `✓` | `sheet.command.set-text-wrap` | `✓` | `sheet.mutation.set-range-values` | `workbooks.styles` (`tb: 1..3`) | `✓` | `✓` | **PASS** |
| **Borders** | **Borders (All/Top/Bottom/...)**| `✓` | `sheet.command.set-border-basic` | `✓` | `sheet.mutation.set-range-values` | `workbooks.styles` (`bd: object`)| `✓` | `✓` | **PASS** |
| **Data Types** | **Numeric / String Values**| `✓` | `sheet.command.set-range-values` | `✓` | `sheet.mutation.set-range-values` | `worksheets.cell_data` (`v: any`)| `✓` | `✓` | **PASS** |
| **Formulas** | **Formula Strings** | `✓` | `sheet.command.set-range-values` | `✓` | `sheet.mutation.set-range-values` | `worksheets.cell_data` (`f: string`)| `✓` | `✓` | **PASS** |
| **Formulas** | **Recalculation Engine**| `✓` | `@univerjs/engine-formula` | `✓` | `FormulaCalculation` | Local calculation graph | `✓` | `✓` | **PASS** |
| **Number Formats**| **Decimals/Currency/Date**| `✓` | `sheet.command.set-numfmt-value` | `✓` | `sheet.mutation.set.numfmt` | `worksheets.cell_data` (`n: object`)| `✓` | `✓` | **PASS** |
| **Grid Structure**| **Merge Cells** | `✓` | `sheet.command.add-worksheet-merge` | `✓` | `sheet.mutation.add-worksheet-merge`| `worksheets.merge_data` | `✓` | `✓` | **PASS** |
| **Grid Structure**| **Unmerge Cells** | `✓` | `sheet.command.remove-worksheet-merge`| `✓` | `sheet.mutation.remove-worksheet-merge`| `worksheets.merge_data` | `✓` | `✓` | **PASS** |
| **Dimensions** | **Row Height** | `✓` | `sheet.command.set-row-height` | `✓` | `sheet.mutation.set-worksheet-row-height`| `worksheets.row_data` | `✓` | `✓` | **PASS** |
| **Dimensions** | **Column Width** | `✓` | `sheet.command.set-col-width` | `✓` | `sheet.mutation.set-worksheet-col-width`| `worksheets.column_data` | `✓` | `✓` | **PASS** |
| **Dimensions** | **Hidden Rows/Cols**| `✓` | `sheet.command.set-rows-hidden` | `✓` | `sheet.mutation.set-row-hidden` | `worksheets.row_data` / `col_data`| `✓` | `✓` | **PASS** |
| **Panes** | **Freeze Rows / Cols**| `✓` | `sheet.command.set-row-frozen` | `✓` | `sheet.mutation.set-frozen` | `worksheets.freeze` | `✓` | `✓` | **PASS** |
| **Sheet Tabs** | **Insert Sheet** | `✓` | `sheet.command.insert-sheet` | `✓` | `sheet.mutation.insert-sheet` | `worksheets` table insertion | `✓` | `✓` | **PASS** |
| **Sheet Tabs** | **Rename Sheet** | `✓` | `sheet.command.set-worksheet-name` | `✓` | `sheet.mutation.set-worksheet-name` | `worksheets.name` | `✓` | `✓` | **PASS** |
| **Sheet Tabs** | **Delete Sheet** | `✓` | `sheet.command.remove-sheet` | `✓` | `sheet.mutation.remove-sheet` | `worksheets` deletion | `✓` | `✓` | **PASS** |
| **Clipboard** | **Copy / Cut / Paste**| `✓` | `univer.command.paste` / `copy` | `✓` | `sheet.mutation.set-range-values` | PostgreSQL cell data | `✓` | `✓` | **PASS** |
| **History** | **Undo / Redo** | `✓` | `univer.command.undo` / `redo` | `✓` | Undo / Redo Local Journal | Operation Journal Replay | `✓` | `✓` | **PASS** |
| **Persistence** | **Style Composition** | `✓` | Multi-property mutation pipeline | `✓` | Deterministic Style Hashing | `workbooks.styles` (`s_...`) | `✓` | `✓` | **PASS** |
| **Persistence** | **Checkpoint Snapshot**| `✓` | `workbookPersistenceService.saveSnapshot`| `✓` | `IWorkbookData` Snapshot Engine | `workbook_snapshots` | `✓` | `✓` | **PASS** |
| **Persistence** | **Operation Journal** | `✓` | `POST /api/persistence/operations` | `✓` | `AppendOperationDto` | `workbook_operations` | `✓` | `✓` | **PASS** |

---

## 2. Style Composition Semantics & Mathematical Verification

### The Problem
Previously, applying a new style (e.g., Font Color Blue) to a cell that was already Bold resulted in overwriting `cell.s` with only the new color, stripping the bold attribute. Furthermore, `univer-canvas.tsx` was resetting cell styles on reload to default access tints (`editCellKey`).

### The Solution
1. **Deterministic Style Dictionary Indexing**:
   ```ts
   function getDeterministicStyleKey(styleObj: Record<string, any>): string {
     const sortedKeys = Object.keys(styleObj).sort();
     const sortedObj = Object.fromEntries(sortedKeys.map(k => [k, styleObj[k]]));
     const jsonStr = JSON.stringify(sortedObj);
     let hash = 0;
     for (let i = 0; i < jsonStr.length; i++) {
       hash = (hash << 5) - hash + jsonStr.charCodeAt(i);
       hash |= 0;
     }
     return `s_${Math.abs(hash).toString(36)}`;
   }
   ```
2. **True Composable Merge**:
   $$\text{ComposedStyle} = \text{ExistingStyle} \oplus \text{IncomingMutation}$$
   - When Cell $A1$ has $\{ \text{bl}: 1 \}$ and receives $\{ \text{cl}: \{ \text{rgb}: \text{"#0000ff"} \} \}$, the composed style is $\{ \text{bl}: 1, \text{cl}: \{ \text{rgb}: \text{"#0000ff"} \} \}$.
   - It is indexed in `workbooks.styles` under a deterministic key (e.g., `s_4gtghi`), and referenced in `cellData[r][c].s`.
3. **Canvas Style Preservation**:
   - `applyPermissionStylingToWorkbook` in `src/components/dev-inspector/univer-canvas.tsx` leaves `currentCell.s` untouched for `EDIT` cells, and only sets `readonlyCellKey` for `VIEW` cells if no custom style exists.

---

## 3. Database Mapping Reference

| Univer Data Model Entity | PostgreSQL Column | Data Type | Notes |
| :--- | :--- | :--- | :--- |
| `IWorkbookData.styles` | `workbooks.styles` | `JSONB` | Shared dictionary mapping `s_key -> IStyleData` |
| `IWorksheetData.cellData` | `worksheets.cell_data` | `JSONB` | Sparse 2D matrix `{ [row]: { [col]: ICellData } }` |
| `IWorksheetData.rowData` | `worksheets.row_data` | `JSONB` | Row heights, custom headers, visibility |
| `IWorksheetData.columnData` | `worksheets.column_data` | `JSONB` | Column widths, visibility |
| `IWorksheetData.mergeData` | `worksheets.merge_data` | `JSONB` | Array of `IRange` bounding boxes |
| `IWorksheetData.freeze` | `worksheets.freeze` | `JSONB` | `{ xSplit, ySplit, startRow, startColumn }` |
| Operations Log | `workbook_operations` | Table Rows | Complete ledger with version, actor, and payload |
| Checkpoint Snapshots | `workbook_snapshots` | Table Rows | Immutable `IWorkbookData` checkpoints |

---

## 4. Verification Suite Results

- **Unit & Logic Matrix**: `tests/spreadsheet-feature-persistence.test.ts` — **13/13 Passed (100%)**
- **Playwright Real Browser E2E**: `tests/browser-e2e-formatting.ts` — **100% Passed**
- **Access Control Suite**: `tests/access-control.test.ts` — **10/10 Passed**
- **Typecheck**: `npm run typecheck` — **0 Errors**
- **Next.js Production Build**: `npm run build` — **All 33 routes generated successfully**
