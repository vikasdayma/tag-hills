import { ICellData, IWorkbookData, IWorksheetData } from "../../persistence/types";
import { ImportOptions, ImportResult, SpreadsheetImporter } from "../import-types";

/**
 * RFC 4180 compliant CSV / TSV text tokenizer and matrix parser
 */
export function parseDelimitedText(text: string, delimiter: string = ","): string[][] {
  // Strip UTF-8 BOM if present
  let cleanText = text.replace(/^\uFEFF/, "");

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let insideQuotes = false;
  let i = 0;
  const len = cleanText.length;

  while (i < len) {
    const char = cleanText[i];
    const nextChar = i + 1 < len ? cleanText[i + 1] : "";

    if (insideQuotes) {
      if (char === '"') {
        if (nextChar === '"') {
          // Escaped quote: "" -> "
          currentField += '"';
          i += 2;
          continue;
        } else {
          // Closing quote
          insideQuotes = false;
          i++;
          continue;
        }
      } else {
        currentField += char;
        i++;
        continue;
      }
    } else {
      if (char === '"') {
        insideQuotes = true;
        i++;
        continue;
      }

      if (char === delimiter) {
        currentRow.push(currentField);
        currentField = "";
        i++;
        continue;
      }

      if (char === "\r" || char === "\n") {
        currentRow.push(currentField);
        currentField = "";
        rows.push(currentRow);
        currentRow = [];

        // Handle \r\n
        if (char === "\r" && nextChar === "\n") {
          i += 2;
        } else {
          i++;
        }
        continue;
      }

      currentField += char;
      i++;
    }
  }

  // Push final field / row
  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  // Filter out trailing completely empty rows
  while (rows.length > 0 && rows[rows.length - 1].every((cell) => cell.trim() === "")) {
    rows.pop();
  }

  return rows;
}

/**
 * Intelligent Cell Value Typing
 * - Preserves leading zeros for IDs/codes (e.g. "00123" stays string)
 * - Identifies valid numbers
 * - Detects formulas starting with '='
 */
export function convertCellValue(raw: string): ICellData {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return { v: "" };
  }

  // 1. Formula
  if (trimmed.startsWith("=") && trimmed.length > 1) {
    return {
      f: trimmed,
      v: trimmed,
      t: 1, // Univer CELL_TYPE: 1 = String/Formula, 2 = Number
    };
  }

  // 2. Preserve leading zero numbers as strings (e.g. "00123", "089", but allow single "0" or "0.5")
  if (/^0\d+/.test(trimmed)) {
    return { v: raw, t: 1 };
  }

  // 3. Numeric (Integer or Float, Positive or Negative)
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!isNaN(num) && isFinite(num)) {
      return { v: num, t: 2 };
    }
  }

  // 4. Boolean (TRUE / FALSE)
  if (trimmed.toUpperCase() === "TRUE") {
    return { v: true, t: 3 };
  }
  if (trimmed.toUpperCase() === "FALSE") {
    return { v: false, t: 3 };
  }

  // 5. Default Text
  return { v: raw, t: 1 };
}

export class CsvImporter implements SpreadsheetImporter {
  import(input: Buffer | Uint8Array | string, options?: ImportOptions): ImportResult {
    const text = Buffer.isBuffer(input)
      ? input.toString("utf8")
      : typeof input === "string"
      ? input
      : new TextDecoder().decode(input);

    const delimiter = options?.delimiter || ",";
    const matrix = parseDelimitedText(text, delimiter);

    const unitId = `wb_csv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const workbookName =
      options?.name ||
      (options?.filename ? options.filename.replace(/\.[^/.]+$/, "") : "CSV Spreadsheet");

    const cellData: Record<number, Record<number, ICellData>> = {};
    let maxCols = 1;
    let totalCells = 0;

    for (let r = 0; r < matrix.length; r++) {
      const row = matrix[r];
      if (row.length > maxCols) maxCols = row.length;
      cellData[r] = {};
      for (let c = 0; c < row.length; c++) {
        const val = row[c];
        if (val !== "") {
          cellData[r][c] = convertCellValue(val);
          totalCells++;
        }
      }
    }

    const rowCount = Math.max(matrix.length + 10, 100);
    const columnCount = Math.max(maxCols + 5, 26);

    const sheetId = "sheet-1";
    const sheetName = options?.sheetName || "Sheet1";

    const sheets: Record<string, IWorksheetData> = {
      [sheetId]: {
        id: sheetId,
        name: sheetName,
        rowCount,
        columnCount,
        cellData,
        rowData: {},
        columnData: {},
        mergeData: [],
      },
    };

    const workbookData: IWorkbookData = {
      id: unitId,
      unitId,
      name: workbookName,
      appVersion: "0.2.15",
      locale: "enUS",
      sheetOrder: [sheetId],
      styles: {},
      sheets,
      resources: [],
    };

    return {
      workbookData,
      format: delimiter === "\t" ? "tsv" : "csv",
      originalFilename: options?.filename,
      sheetCount: 1,
      stats: {
        totalRows: matrix.length,
        totalColumns: maxCols,
        totalCells,
        totalMerges: 0,
        totalStyles: 0,
      },
    };
  }
}

export const csvImporter = new CsvImporter();
