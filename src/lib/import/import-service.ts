import { detectSpreadsheetFormat } from "./format-detector";
import { ImportOptions, ImportResult } from "./import-types";
import { jsonImporter } from "./json/json-importer";
import { csvImporter } from "./csv/csv-importer";
import { tsvImporter } from "./tsv/tsv-importer";
import { xlsxImporter } from "./xlsx/xlsx-importer";
import { xlsImporter } from "./xls/xls-importer";
import { workbookPersistenceService } from "../persistence/services/workbook-persistence.service";
import { WorkbookEntity } from "../persistence/types";

export class ImportService {
  /**
   * Parse uploaded file buffer into canonical IWorkbookData
   */
  async parseFile(
    buffer: Buffer | Uint8Array | string,
    filename: string,
    options?: ImportOptions
  ): Promise<ImportResult> {
    const rawBuffer = typeof buffer === "string" ? Buffer.from(buffer, "utf8") : Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
    const detection = detectSpreadsheetFormat(filename, rawBuffer);

    if (!detection.isSupported || detection.format === "unsupported") {
      throw new Error(detection.reason || `Unsupported spreadsheet format (${filename}). Supported: .xlsx, .xls, .csv, .tsv, .json`);
    }

    const opts: ImportOptions = {
      ...options,
      filename,
      name: options?.name || filename.replace(/\.[^/.]+$/, ""),
    };

    switch (detection.format) {
      case "json":
        return jsonImporter.import(rawBuffer, opts);
      case "csv":
        return csvImporter.import(rawBuffer, opts);
      case "tsv":
        return tsvImporter.import(rawBuffer, opts);
      case "xlsx":
        return await xlsxImporter.import(rawBuffer, opts);
      case "xls":
        return await xlsImporter.import(rawBuffer, opts);
      default:
        throw new Error(`Unsupported spreadsheet format: ${detection.format}`);
    }
  }

  /**
   * Full end-to-end import: Parse file + Persist to PostgreSQL database
   */
  async importAndPersist(
    buffer: Buffer | Uint8Array | string,
    filename: string,
    options?: ImportOptions
  ): Promise<{
    workbook: WorkbookEntity;
    importResult: ImportResult;
  }> {
    const importResult = await this.parseFile(buffer, filename, options);

    const created = await workbookPersistenceService.importWorkbook(
      importResult.workbookData,
      {
        name: importResult.workbookData.name,
        description: options?.description || `Imported from ${filename} (${importResult.format.toUpperCase()}) on ${new Date().toLocaleDateString()}`,
      }
    );

    return {
      workbook: created.workbook,
      importResult,
    };
  }
}

export const importService = new ImportService();
