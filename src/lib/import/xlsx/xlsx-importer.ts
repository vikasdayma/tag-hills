import * as XLSX from "xlsx";
import { ICellData, IStyleData, IWorkbookData, IWorksheetData } from "../../persistence/types";
import { ImportOptions, ImportResult, SpreadsheetImporter } from "../import-types";
import { normalizeWorkbookData } from "../normalize/workbook-normalizer";
import { extractXlsxStyles, ParsedXlsxStyles } from "./xlsx-style-parser";

/**
 * Maps Excel Style metadata to Univer IStyleData dictionary
 */
export function convertExcelStyleToUniver(excelStyle: any): IStyleData | null {
  if (!excelStyle || typeof excelStyle !== "object") return null;

  const univerStyle: IStyleData = {};
  let hasStyle = false;

  // 1. Font properties (nested or direct)
  const font = excelStyle.font || excelStyle;
  if (font) {
    if (font.bold || font.b) {
      univerStyle.bl = 1;
      hasStyle = true;
    }
    if (font.italic || font.i) {
      univerStyle.it = 1;
      hasStyle = true;
    }
    if (font.underline || font.u) {
      univerStyle.ul = { s: 1 };
      hasStyle = true;
    }
    if (font.strike || font.s) {
      univerStyle.st = { s: 1 };
      hasStyle = true;
    }
    if (font.sz && typeof font.sz === "number") {
      univerStyle.fs = font.sz;
      hasStyle = true;
    }
    if (font.name && typeof font.name === "string") {
      univerStyle.ff = font.name;
      hasStyle = true;
    }
    if (font.color?.rgb) {
      const rgb = font.color.rgb.startsWith("#") ? font.color.rgb : `#${font.color.rgb}`;
      univerStyle.cl = { rgb };
      hasStyle = true;
    }
  }

  // 2. Fill / Background Color
  const fill = excelStyle.fill || excelStyle;
  if (fill) {
    const fg = fill.fgColor?.rgb || fill.bgColor?.rgb || fill.bg;
    if (fg && typeof fg === "string") {
      const rgb = fg.startsWith("#") ? fg : `#${fg}`;
      univerStyle.bg = { rgb };
      hasStyle = true;
    }
  }

  // 3. Alignment
  const align = excelStyle.alignment || excelStyle;
  if (align) {
    if (align.horizontal === "center" || align.horizontal === "centre") {
      univerStyle.ht = 2;
      hasStyle = true;
    } else if (align.horizontal === "right") {
      univerStyle.ht = 3;
      hasStyle = true;
    } else if (align.horizontal === "left") {
      univerStyle.ht = 1;
      hasStyle = true;
    }

    if (align.vertical === "center" || align.vertical === "middle") {
      (univerStyle as any).vt = 2;
      (univerStyle as any).va = 2;
      hasStyle = true;
    } else if (align.vertical === "top") {
      (univerStyle as any).vt = 1;
      (univerStyle as any).va = 1;
      hasStyle = true;
    } else if (align.vertical === "bottom") {
      (univerStyle as any).vt = 3;
      (univerStyle as any).va = 3;
      hasStyle = true;
    }

    if (align.wrapText) {
      univerStyle.tb = 3; // Wrap
      hasStyle = true;
    }
  }

  return hasStyle ? univerStyle : null;
}

export class XlsxImporter implements SpreadsheetImporter {
  async import(
    input: Buffer | Uint8Array | string | XLSX.WorkBook,
    options?: ImportOptions
  ): Promise<ImportResult> {
    let wb: XLSX.WorkBook;
    let rawBuffer: Buffer | null = null;
    let openXmlStyles: ParsedXlsxStyles | null = null;

    if (input && typeof input === "object" && "SheetNames" in input && "Sheets" in input) {
      wb = input as XLSX.WorkBook;
    } else {
      rawBuffer = Buffer.isBuffer(input)
        ? input
        : typeof input === "string"
        ? Buffer.from(input, "utf8")
        : Buffer.from(input as any);

      try {
        wb = XLSX.read(rawBuffer, {
          type: "buffer",
          cellStyles: true,
          cellNF: true,
          cellFormula: true,
          cellDates: false,
        });
      } catch (err: any) {
        throw new Error(`Failed to parse Excel workbook: ${err.message || "Invalid or corrupt file"}`);
      }

      // Extract high-fidelity styles from OpenXML archive
      try {
        openXmlStyles = await extractXlsxStyles(rawBuffer);
      } catch {
        // Fallback gracefully if not a zip (e.g. legacy XLS BIFF)
        openXmlStyles = null;
      }
    }

    if (!wb.SheetNames || wb.SheetNames.length === 0) {
      throw new Error("Excel workbook contains no readable worksheets.");
    }

    const defaultName =
      options?.name ||
      (options?.filename ? options.filename.replace(/\.[^/.]+$/, "") : "Excel Workbook");
    const unitId = `wb_xlsx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    const sheets: Record<string, IWorksheetData> = {};
    const sheetOrder: string[] = [];
    const stylesDictionary: Record<string, IStyleData> = {};
    const styleHashToId = new Map<string, string>();

    let totalRows = 0;
    let totalColumns = 0;
    let totalCells = 0;
    let totalMerges = 0;

    for (let sheetIdx = 0; sheetIdx < wb.SheetNames.length; sheetIdx++) {
      const sheetName = wb.SheetNames[sheetIdx];
      const ws = wb.Sheets[sheetName];
      if (!ws) continue;

      // Skip internal synchronization metadata / audit state sheets that contain hundreds of thousands of internal rows
      if (sheetName.startsWith("__") || sheetName.includes("Sync State") || sheetName.includes("Cellmate Sync")) {
        continue;
      }

      const sheetId = `sheet-${sheetIdx + 1}`;
      sheetOrder.push(sheetId);

      const sheetOpenXmlStyles = openXmlStyles?.sheetCellStyles.get(sheetIdx);

      // 1. Decode Sheet Range & Dimensions
      const ref = ws["!ref"] || "A1:A1";
      const range = XLSX.utils.decode_range(ref);
      const sheetMaxRows = range.e.r + 1;
      const sheetMaxCols = range.e.c + 1;

      totalRows += sheetMaxRows;
      totalColumns += sheetMaxCols;

      const rowCount = Math.max(sheetMaxRows + 20, 100);
      const columnCount = Math.max(sheetMaxCols + 10, 26);

      // 2. Decode Row Heights & Column Widths
      const rowData: Record<number, { h?: number; ah?: number; ia?: number; is?: number }> = {};
      if (ws["!rows"] && Array.isArray(ws["!rows"])) {
        ws["!rows"].forEach((r, idx) => {
          if (r) {
            const h = r.hpx || (r.hpt ? Math.round(r.hpt * 1.33) : undefined);
            if (h) rowData[idx] = { h };
          }
        });
      }

      const columnData: Record<number, { w?: number; iw?: number; is?: number }> = {};
      if (ws["!cols"] && Array.isArray(ws["!cols"])) {
        ws["!cols"].forEach((c, idx) => {
          if (c) {
            const w = c.wpx || (c.wch ? Math.round(c.wch * 8) : undefined);
            if (w) columnData[idx] = { w };
          }
        });
      }

      // 3. Decode Merged Ranges
      const mergeData: Array<{ startRow: number; endRow: number; startColumn: number; endColumn: number }> = [];
      if (ws["!merges"] && Array.isArray(ws["!merges"])) {
        for (const m of ws["!merges"]) {
          mergeData.push({
            startRow: m.s.r,
            endRow: m.e.r,
            startColumn: m.s.c,
            endColumn: m.e.c,
          });
          totalMerges++;
        }
      }

      // 4. Decode Cell Data (Values, Formulas, Styles)
      const cellData: Record<number, Record<number, ICellData>> = {};

      for (const cellKey of Object.keys(ws)) {
        if (cellKey.startsWith("!")) continue;

        let decoded;
        try {
          decoded = XLSX.utils.decode_cell(cellKey);
        } catch {
          continue;
        }

        const r = decoded.r;
        const c = decoded.c;
        const cellObj = ws[cellKey];
        if (!cellObj) continue;

        if (!cellData[r]) cellData[r] = {};

        const cell: ICellData = {};

        // Formulas
        if (cellObj.f) {
          const formulaStr = cellObj.f.startsWith("=") ? cellObj.f : `=${cellObj.f}`;
          cell.f = formulaStr;
          cell.v = cellObj.v !== undefined ? cellObj.v : formulaStr;
          cell.t = 1;
        } else if (cellObj.v !== undefined) {
          cell.v = cellObj.v;
          if (typeof cellObj.v === "number") cell.t = 2;
          else if (typeof cellObj.v === "boolean") cell.t = 3;
          else cell.t = 1;
        }

        // Styles: Priority 1 = OpenXML styles.xml, Priority 2 = SheetJS cell.s
        const cellCoordKey = cellKey.toUpperCase();
        let univerStyle: IStyleData | null = null;

        if (sheetOpenXmlStyles && sheetOpenXmlStyles.has(cellCoordKey)) {
          univerStyle = sheetOpenXmlStyles.get(cellCoordKey)!;
        } else if (cellObj.s) {
          univerStyle = convertExcelStyleToUniver(cellObj.s);
        }

        if (univerStyle && Object.keys(univerStyle).length > 0) {
          const styleJson = JSON.stringify(univerStyle);
          let styleId = styleHashToId.get(styleJson);
          if (!styleId) {
            styleId = `s_xl_${Object.keys(stylesDictionary).length + 1}_${Math.random().toString(36).substring(2, 6)}`;
            styleHashToId.set(styleJson, styleId);
            stylesDictionary[styleId] = univerStyle;
          }
          cell.s = styleId;
        }

        cellData[r][c] = cell;
        totalCells++;
      }

      sheets[sheetId] = {
        id: sheetId,
        name: sheetName,
        rowCount,
        columnCount,
        cellData,
        rowData,
        columnData,
        mergeData,
      };
    }

    const rawWorkbookData: Partial<IWorkbookData> = {
      id: unitId,
      unitId,
      name: defaultName,
      appVersion: "0.2.15",
      locale: "enUS",
      sheetOrder,
      styles: stylesDictionary,
      sheets,
    };

    const workbookData = normalizeWorkbookData(rawWorkbookData, defaultName);

    return {
      workbookData,
      format: options?.filename?.toLowerCase().endsWith(".xls") ? "xls" : "xlsx",
      originalFilename: options?.filename,
      sheetCount: sheetOrder.length,
      stats: {
        totalRows,
        totalColumns,
        totalCells,
        totalMerges,
        totalStyles: Object.keys(stylesDictionary).length,
      },
    };
  }
}

export const xlsxImporter = new XlsxImporter();
