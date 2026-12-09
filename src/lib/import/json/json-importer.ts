import { IWorkbookData } from "../../persistence/types";
import { ImportOptions, ImportResult, SpreadsheetImporter } from "../import-types";
import { normalizeWorkbookData } from "../normalize/workbook-normalizer";

export class JsonImporter implements SpreadsheetImporter {
  import(input: Buffer | Uint8Array | string, options?: ImportOptions): ImportResult {
    let parsed: any;
    try {
      const text = Buffer.isBuffer(input)
        ? input.toString("utf8")
        : typeof input === "string"
        ? input
        : new TextDecoder().decode(input);
      parsed = JSON.parse(text);
    } catch {
      throw new Error("Invalid Univer workbook JSON.");
    }

    // Unwrap if wrapped in workbookData property
    const rawData = parsed?.workbookData || parsed;

    // Validate Univer structural signature
    if (
      !rawData ||
      typeof rawData !== "object" ||
      (!rawData.sheets && !rawData.sheetOrder && !rawData.cellData)
    ) {
      throw new Error("Invalid Univer workbook JSON.");
    }

    const defaultName =
      options?.name ||
      (options?.filename ? options.filename.replace(/\.[^/.]+$/, "") : "Imported Workbook");

    const workbookData = normalizeWorkbookData(rawData, defaultName);

    let totalRows = 0;
    let totalColumns = 0;
    let totalCells = 0;
    let totalMerges = 0;

    for (const sheet of Object.values(workbookData.sheets)) {
      totalRows += sheet.rowCount || 0;
      totalColumns += sheet.columnCount || 0;
      totalMerges += sheet.mergeData?.length || 0;
      if (sheet.cellData) {
        for (const row of Object.values(sheet.cellData)) {
          if (row) totalCells += Object.keys(row).length;
        }
      }
    }

    return {
      workbookData,
      format: "json",
      originalFilename: options?.filename,
      sheetCount: workbookData.sheetOrder.length,
      stats: {
        totalRows,
        totalColumns,
        totalCells,
        totalMerges,
        totalStyles: Object.keys(workbookData.styles || {}).length,
      },
    };
  }
}

export const jsonImporter = new JsonImporter();
