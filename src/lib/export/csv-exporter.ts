import { IWorkbookData, IWorksheetData } from "../persistence/types";

/**
 * Escape a CSV value according to RFC 4180
 */
function escapeCsvValue(val: any): string {
  if (val === undefined || val === null) return "";
  const str = String(val);
  if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export class CsvExporter {
  exportSheet(worksheet: IWorksheetData): {
    buffer: Buffer;
    mimeType: string;
    extension: string;
  } {
    const cellData = worksheet.cellData || {};
    const rowKeys = Object.keys(cellData).map((k) => parseInt(k, 10)).filter((k) => !isNaN(k)).sort((a, b) => a - b);

    if (rowKeys.length === 0) {
      return {
        buffer: Buffer.from("", "utf8"),
        mimeType: "text/csv",
        extension: "csv",
      };
    }

    const maxRow = Math.max(...rowKeys);
    let maxCol = 0;

    for (const r of rowKeys) {
      const row = cellData[r];
      if (row) {
        for (const cStr of Object.keys(row)) {
          const c = parseInt(cStr, 10);
          if (!isNaN(c) && c > maxCol) maxCol = c;
        }
      }
    }

    const lines: string[] = [];

    for (let r = 0; r <= maxRow; r++) {
      const rowCells = cellData[r] || {};
      const rowValues: string[] = [];
      for (let c = 0; c <= maxCol; c++) {
        const cell = rowCells[c];
        const val = cell?.v !== undefined ? cell.v : cell?.f !== undefined ? cell.f : "";
        rowValues.push(escapeCsvValue(val));
      }
      lines.push(rowValues.join(","));
    }

    const csvContent = lines.join("\r\n");

    return {
      buffer: Buffer.from(csvContent, "utf8"),
      mimeType: "text/csv",
      extension: "csv",
    };
  }

  export(workbookData: IWorkbookData, sheetId?: string): {
    buffer: Buffer;
    mimeType: string;
    extension: string;
    sheetName: string;
  } {
    const targetSheetId =
      sheetId ||
      (workbookData.sheetOrder && workbookData.sheetOrder[0]) ||
      Object.keys(workbookData.sheets)[0];

    const worksheet = workbookData.sheets[targetSheetId];
    if (!worksheet) {
      throw new Error(`Sheet ${targetSheetId} not found in workbook.`);
    }

    const res = this.exportSheet(worksheet);
    return {
      ...res,
      sheetName: worksheet.name || "Sheet1",
    };
  }
}

export const csvExporter = new CsvExporter();
