import { IWorkbookData } from "../persistence/types";

export type SupportedSpreadsheetFormat = "xlsx" | "xls" | "csv" | "tsv" | "json" | "unsupported";

export interface FormatDetectionResult {
  format: SupportedSpreadsheetFormat;
  mimeType?: string;
  extension: string;
  isSupported: boolean;
  reason?: string;
}

export interface ImportOptions {
  filename?: string;
  name?: string;
  description?: string;
  delimiter?: string;
  encoding?: string;
  sheetName?: string;
}

export interface ImportResult {
  workbookData: IWorkbookData;
  format: SupportedSpreadsheetFormat;
  originalFilename?: string;
  sheetCount: number;
  stats: {
    totalRows: number;
    totalColumns: number;
    totalCells: number;
    totalMerges: number;
    totalStyles: number;
  };
}

export interface SpreadsheetImporter {
  import(buffer: Buffer | Uint8Array | string, options?: ImportOptions): Promise<ImportResult> | ImportResult;
}
