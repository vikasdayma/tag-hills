import { IWorkbookData } from "../persistence/types";
import { jsonExporter } from "./json-exporter";
import { xlsxExporter } from "./xlsx-exporter";
import { csvExporter } from "./csv-exporter";
import { workbookPersistenceService } from "../persistence/services/workbook-persistence.service";

export type SupportedExportFormat = "xlsx" | "csv" | "json";

export interface ExportResult {
  buffer: Buffer;
  mimeType: string;
  filename: string;
}

export class ExportService {
  /**
   * Export reconstructed workbook by database ID or unitId
   */
  async exportWorkbook(
    idOrUnitId: string,
    format: SupportedExportFormat = "xlsx",
    options?: { sheetId?: string }
  ): Promise<ExportResult> {
    const loaded = await workbookPersistenceService.loadWorkbook(idOrUnitId);
    if (!loaded.reconstructedData) {
      throw new Error(`Failed to load and reconstruct workbook ${idOrUnitId}`);
    }

    const baseName = (loaded.workbook.name || "spreadsheet").replace(/[/\\?%*:|"<>]/g, "-").trim();

    return this.exportData(loaded.reconstructedData, format, {
      ...options,
      baseName,
    });
  }

  /**
   * Export direct IWorkbookData instance
   */
  exportData(
    workbookData: IWorkbookData,
    format: SupportedExportFormat = "xlsx",
    options?: { sheetId?: string; baseName?: string }
  ): ExportResult {
    const baseName = (options?.baseName || workbookData.name || "spreadsheet").replace(/[/\\?%*:|"<>]/g, "-").trim();

    switch (format) {
      case "xlsx": {
        const res = xlsxExporter.export(workbookData);
        return {
          buffer: res.buffer,
          mimeType: res.mimeType,
          filename: `${baseName}.xlsx`,
        };
      }
      case "csv": {
        const res = csvExporter.export(workbookData, options?.sheetId);
        const sheetSuffix = workbookData.sheetOrder.length > 1 ? `_${res.sheetName}` : "";
        return {
          buffer: res.buffer,
          mimeType: res.mimeType,
          filename: `${baseName}${sheetSuffix}.csv`,
        };
      }
      case "json": {
        const res = jsonExporter.export(workbookData);
        return {
          buffer: res.buffer,
          mimeType: res.mimeType,
          filename: `${baseName}.json`,
        };
      }
      default:
        throw new Error(`Unsupported export format: ${format}`);
    }
  }
}

export const exportService = new ExportService();
