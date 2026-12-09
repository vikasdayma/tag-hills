export type PersistenceTier =
  | 'MUST PERSIST'
  | 'SHOULD PERSIST'
  | 'OPTIONAL'
  | 'RUNTIME ONLY'
  | 'DO NOT PERSIST'
  | 'UNKNOWN';

export type StorageClassification =
  | 'RELATIONAL'
  | 'JSON'
  | 'BLOB/SNAPSHOT'
  | 'DERIVED'
  | 'RUNTIME';

export interface PersistenceCandidate {
  itemName: string;
  tier: PersistenceTier;
  storageFormat: StorageClassification;
  univerDataModelKey: string;
  description: string;
  rationale: string;
  recommendedDbMapping: string;
}

export const PERSISTENCE_CANDIDATES: PersistenceCandidate[] = [
  {
    itemName: 'Workbook Metadata',
    tier: 'MUST PERSIST',
    storageFormat: 'RELATIONAL',
    univerDataModelKey: 'IWorkbookData (id, name, appVersion, locale, sheetOrder)',
    description: 'Core metadata identifying the workbook entity, owner, organization, and tab ordering.',
    rationale: 'Required for entity relationship queries, multi-tenancy, workspace indexing, and user access control.',
    recommendedDbMapping: 'PostgreSQL Table: `workbooks` (id UUID PRIMARY KEY, name VARCHAR, org_id UUID, sheet_order JSONB, created_at TIMESTAMPTZ)',
  },
  {
    itemName: 'Worksheet Definitions',
    tier: 'MUST PERSIST',
    storageFormat: 'RELATIONAL',
    univerDataModelKey: 'IWorksheetData (id, name, tabColor, hidden, rowCount, columnCount)',
    description: 'Worksheet tabs, custom names, ordering positions, grid dimensions, and tab accent colors.',
    rationale: 'Normalized worksheet records allow querying sheets independently and attaching sheet-level business bindings.',
    recommendedDbMapping: 'PostgreSQL Table: `sheets` (id UUID PRIMARY KEY, workbook_id UUID REFERENCES workbooks, name VARCHAR, position INT, hidden INT, tab_color VARCHAR, row_count INT, column_count INT)',
  },
  {
    itemName: 'Cell Values (Unbound / Static)',
    tier: 'MUST PERSIST',
    storageFormat: 'JSON',
    univerDataModelKey: 'ICellData.v / ICellData.t (cellData matrix)',
    description: 'Raw primitive cell values (strings, numbers, booleans) not bound to external relational database tables.',
    rationale: 'Unbound cells hold user ad-hoc calculations and annotations. Sparse 2D key matrix { row: { col: { v, t } } } is optimal as JSONB block.',
    recommendedDbMapping: 'PostgreSQL Column: `sheets.cell_data` (JSONB) or S3 Version Snapshot for large sheets',
  },
  {
    itemName: 'Cell Formulas',
    tier: 'MUST PERSIST',
    storageFormat: 'JSON',
    univerDataModelKey: 'ICellData.f (e.g. "=SUM(E2:E10)")',
    description: 'Formula strings defining calculated dependencies across cells.',
    rationale: 'Formulas must be persisted so Univer calculation engine recalculates fresh dynamic values upon load.',
    recommendedDbMapping: 'Stored directly inside cell object `ICellData.f` in `sheets.cell_data` JSONB',
  },
  {
    itemName: 'Shared Styles Table',
    tier: 'MUST PERSIST',
    storageFormat: 'JSON',
    univerDataModelKey: 'IWorkbookData.styles (Record<string, Nullable<IStyleData>>)',
    description: 'Workbook-wide style dictionary (fonts, sizes, bold, italic, fills, border patterns, text alignments).',
    rationale: 'Univer indexes formatting by style ID strings on cells (e.g. cell.s = "s1"). The styles dictionary must accompany the workbook.',
    recommendedDbMapping: 'PostgreSQL Column: `workbooks.styles` (JSONB)',
  },
  {
    itemName: 'Merged Cell Ranges',
    tier: 'MUST PERSIST',
    storageFormat: 'JSON',
    univerDataModelKey: 'IWorksheetData.mergeData (IRange[])',
    description: 'Array of merged cell rectangle coordinates: { startRow, endRow, startColumn, endColumn }.',
    rationale: 'Cell layout geometry must be reconstructed precisely so spans render identically across sessions.',
    recommendedDbMapping: 'PostgreSQL Column: `sheets.merge_data` (JSONB)',
  },
  {
    itemName: 'Custom Row Heights & Column Widths',
    tier: 'SHOULD PERSIST',
    storageFormat: 'JSON',
    univerDataModelKey: 'IWorksheetData.rowData / columnData ({ [index]: { h?: number, w?: number, hd?: number } })',
    description: 'Sparse overrides for user-adjusted column widths, row heights, and manually hidden columns/rows.',
    rationale: 'Preserves visual readability and tabular column alignments customized by users.',
    recommendedDbMapping: 'PostgreSQL Columns: `sheets.row_data` (JSONB), `sheets.column_data` (JSONB)',
  },
  {
    itemName: 'Frozen Panes Configuration',
    tier: 'SHOULD PERSIST',
    storageFormat: 'JSON',
    univerDataModelKey: 'IWorksheetData.freeze ({ xSplit, ySplit, startRow, startColumn })',
    description: 'Header freeze coordinates locking top rows or left columns during scrolling.',
    rationale: 'Preserves spreadsheet readability for large tabular datasets.',
    recommendedDbMapping: 'PostgreSQL Column: `sheets.freeze_config` (JSONB)',
  },
  {
    itemName: 'Live Business Data Connectors',
    tier: 'MUST PERSIST',
    storageFormat: 'RELATIONAL',
    univerDataModelKey: 'Business OS DataBindings (range -> postgres entity mapping)',
    description: 'Bidirectional sync rules linking spreadsheet ranges (e.g. Sheet1!A2:E50) to PostgreSQL business tables.',
    rationale: 'Core architecture requirement for live database read/write back integration.',
    recommendedDbMapping: 'PostgreSQL Table: `data_sources` (id UUID, workbook_id UUID, entity_type VARCHAR, range_mapping VARCHAR, writeback_policy VARCHAR)',
  },
  {
    itemName: 'Immutable Version Snapshots',
    tier: 'MUST PERSIST',
    storageFormat: 'BLOB/SNAPSHOT',
    univerDataModelKey: 'Full IWorkbookData JSON Snapshot',
    description: 'Point-in-time complete snapshots for version history, audit compliance, rollback, and disaster recovery.',
    rationale: 'Allows instant rollback and cold storage retrieval without replaying mutation history logs.',
    recommendedDbMapping: 'S3 / Cloud Storage Key: `workbooks/{id}/snapshots/{version}.json.gz` + DB Table `workbook_versions`',
  },
  {
    itemName: 'Cell Comments & Discussions',
    tier: 'MUST PERSIST',
    storageFormat: 'RELATIONAL',
    univerDataModelKey: 'Business OS CellComments (sheet_id, cell_ref, author, body)',
    description: 'User discussion threads and review notes anchored to specific spreadsheet cell coordinates.',
    rationale: 'Allows querying comment threads, user mentions, notification triggers, and audit logging independently.',
    recommendedDbMapping: 'PostgreSQL Table: `workbook_comments` (id UUID, sheet_id UUID, cell_ref VARCHAR, author_id UUID, body TEXT, created_at TIMESTAMPTZ)',
  },
  {
    itemName: 'Calculated Cell Display Values (v of formulas)',
    tier: 'OPTIONAL',
    storageFormat: 'DERIVED',
    univerDataModelKey: 'ICellData.v (when formula f exists)',
    description: 'The evaluated result of a formula cached at save time.',
    rationale: 'Can be re-evaluated by formula engine on boot. Storing it enables fast headless preview without running the formula engine.',
    recommendedDbMapping: 'Cached in snapshot JSON, but not normalized in relational tables',
  },
  {
    itemName: 'Current Selection & Active Cursor',
    tier: 'RUNTIME ONLY',
    storageFormat: 'RUNTIME',
    univerDataModelKey: 'SheetsSelectionsService / ISelectionWithStyle',
    description: 'Coordinates of currently focused cell and highlighted selection range.',
    rationale: 'Ephemeral client interaction state. In collaborative editing, this is broadcast via WebSockets / Redis PubSub to other peers.',
    recommendedDbMapping: 'Do NOT store in database. Broadcast via WebSocket ephemeral room state.',
  },
  {
    itemName: 'Scroll Position (scrollTop, scrollLeft)',
    tier: 'OPTIONAL',
    storageFormat: 'JSON',
    univerDataModelKey: 'IWorksheetData.scrollTop / scrollLeft',
    description: 'Pixel scroll offsets of the viewport.',
    rationale: 'Minor UX convenience to restore exact viewport position on reopen.',
    recommendedDbMapping: 'Included in worksheet JSON snapshot if available; optional.',
  },
  {
    itemName: 'Undo / Redo History Stack',
    tier: 'DO NOT PERSIST',
    storageFormat: 'RUNTIME',
    univerDataModelKey: 'LocalUndoRedoService (IUndoRedoCommandInfos[])',
    description: 'Memory stack of local undo/redo command closures and reversible mutations.',
    rationale: 'Session-specific and contains transient memory references. Persisting across browser reloads is error-prone and invalidates concurrent edits.',
    recommendedDbMapping: 'Never persist in database. Reset stack upon new session load.',
  },
  {
    itemName: 'UI State (Dialogs, Sidebars, Menus)',
    tier: 'DO NOT PERSIST',
    storageFormat: 'RUNTIME',
    univerDataModelKey: 'DesktopLayoutService / ContextMenuService',
    description: 'Active menu popovers, drawer open state, zoom controls, and theme toggles.',
    rationale: 'Client browser UI state only.',
    recommendedDbMapping: 'Local browser state / React state only.',
  },
];
