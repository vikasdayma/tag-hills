/**
 * Univer Persistence Layer - Type Definitions
 * Exact alignment with Univer 0.2.15 data models and Hybrid Architecture
 */

export interface IStyleData {
  ff?: string; // Font Family
  fs?: number; // Font Size
  it?: number; // Italic (0 | 1)
  bl?: number; // Bold (0 | 1)
  ul?: { s: number; cl?: { rgb?: string } }; // Underline
  st?: { s: number; cl?: { rgb?: string } }; // Strike-through
  ol?: { s: number; cl?: { rgb?: string } }; // Overline
  bg?: { rgb?: string }; // Background Color
  bd?: {
    t?: { s: number; cl?: { rgb?: string } };
    b?: { s: number; cl?: { rgb?: string } };
    l?: { s: number; cl?: { rgb?: string } };
    r?: { s: number; cl?: { rgb?: string } };
  }; // Borders
  cl?: { rgb?: string }; // Font Color
  va?: number; // Vertical Alignment (1: top, 2: center, 3: bottom)
  ht?: number; // Horizontal Alignment (1: left, 2: center, 3: right)
  tr?: { a?: number; v?: number }; // Text Rotation
  td?: number; // Text Direction
  tb?: number; // Text Break / Wrap (1: overflow, 2: truncate, 3: wrap)
  pd?: { t?: number; b?: number; l?: number; r?: number }; // Padding
  n?: { pattern?: string }; // Number Format
}

export interface ICellData {
  v?: string | number | boolean; // Raw value
  t?: number; // CellValueType (1: string, 2: number, 3: boolean, 4: null)
  f?: string; // Formula string e.g. "=SUM(E2:E6)"
  si?: string; // Formula ID
  s?: string | IStyleData; // Style ID reference (or inline style)
  p?: any; // Custom metadata
}

export interface IRangeData {
  startRow: number;
  endRow: number;
  startColumn: number;
  endColumn: number;
}

export interface IFreezeData {
  xSplit: number;
  ySplit: number;
  startRow: number;
  startColumn: number;
}

export interface IWorksheetData {
  id: string;
  name: string;
  rowCount: number;
  columnCount: number;
  tabColor?: string;
  hidden?: number;
  freeze?: IFreezeData;
  rowData?: Record<number, { h?: number; hd?: number }>;
  columnData?: Record<number, { w?: number; hd?: number }>;
  mergeData?: IRangeData[];
  cellData?: Record<number, Record<number, ICellData>>;
  showGridlines?: number;
  rightToLeft?: number;
}

export interface IWorkbookData {
  id: string;
  unitId?: string;
  name: string;
  appVersion: string;
  locale: string;
  sheetOrder: string[];
  styles: Record<string, NullableStyle>;
  sheets: Record<string, IWorksheetData>;
  resources?: any[];
}

export type NullableStyle = IStyleData | null;

// ==========================================
// PERSISTENCE ENTITIES & DTOs
// ==========================================

export interface WorkbookEntity {
  id: string;
  unitId: string;
  name: string;
  description: string | null;
  sheetOrder: string[];
  styles: Record<string, any>;
  appVersion: string;
  locale: string;
  currentVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorksheetEntity {
  id: string;
  workbookId: string;
  sheetId: string;
  name: string;
  position: number;
  rowCount: number;
  columnCount: number;
  hidden: number;
  tabColor: string | null;
  freeze: IFreezeData | null;
  rowData: Record<string, any> | null;
  columnData: Record<string, any> | null;
  mergeData: IRangeData[] | null;
  cellData: Record<string, any> | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SnapshotEntity {
  id: string;
  workbookId: string;
  versionNumber: number;
  snapshotData: IWorkbookData;
  sizeBytes: number;
  checksum: string;
  description: string | null;
  createdAt: Date;
}

export interface OperationEntity {
  id: string;
  workbookId: string;
  sequenceNumber: number;
  commandId: string;
  operationType: string;
  payload: any;
  baseVersion: number;
  resultingVersion: number;
  actor: string | null;
  createdAt: Date;
}

export interface VersionEntity {
  id: string;
  workbookId: string;
  versionNumber: number;
  snapshotId: string | null;
  baseOperationSeq: number | null;
  endOperationSeq: number | null;
  changeSummary: string | null;
  createdAt: Date;
}

// ==========================================
// DTOs & SERVICE INTERFACES
// ==========================================

export interface CreateWorkbookDto {
  unitId?: string;
  name: string;
  description?: string;
  initialData?: Partial<IWorkbookData>;
}

export interface SaveSnapshotDto {
  workbookId: string;
  snapshotData: IWorkbookData;
  changeSummary?: string;
  description?: string;
}

export interface AppendOperationDto {
  workbookId: string;
  commandId: string;
  operationType: 'MUTATION' | 'COMMAND' | 'OPERATION';
  payload: any;
  baseVersion: number;
  actor?: string;
}

export interface RestoreVersionDto {
  workbookId: string;
  targetVersion: number;
}

export interface DatabaseStats {
  connected: boolean;
  databaseName: string;
  workbooksCount: number;
  worksheetsCount: number;
  snapshotsCount: number;
  operationsCount: number;
  versionsCount: number;
  totalSnapshotBytes: number;
  latestOperationSeq: number;
}

export class ConcurrencyConflictError extends Error {
  constructor(public expectedVersion: number, public actualVersion: number) {
    super(
      `Concurrency conflict: Expected version ${expectedVersion}, but workbook is currently at version ${actualVersion}.`
    );
    this.name = 'ConcurrencyConflictError';
  }
}
