import * as XLSX from "xlsx";
import { IWorkbookData } from "../persistence/types";

export class XlsxExporter {
  export(workbookData: IWorkbookData): {
    buffer: Buffer;
    mimeType: string;
    extension: string;
  } {
    const wb = XLSX.utils.book_new();

    const sheetOrder =
      workbookData.sheetOrder && workbookData.sheetOrder.length > 0
        ? workbookData.sheetOrder
        : Object.keys(workbookData.sheets);

    for (const sheetId of sheetOrder) {
      const sheet = workbookData.sheets[sheetId];
      if (!sheet) continue;

      const ws: XLSX.WorkSheet = {};
      const cellData = sheet.cellData || {};

      let minR = 0;
      let minC = 0;
      let maxR = 0;
      let maxC = 0;
      let hasCells = false;

      for (const [rStr, rowObj] of Object.entries(cellData)) {
        const r = parseInt(rStr, 10);
        if (isNaN(r) || !rowObj) continue;

        for (const [cStr, cell] of Object.entries(rowObj)) {
          const c = parseInt(cStr, 10);
          if (isNaN(c) || !cell) continue;

          hasCells = true;
          if (r > maxR) maxR = r;
          if (c > maxC) maxC = c;

          const cellRef = XLSX.utils.encode_cell({ r, c });
          const cellObj: XLSX.CellObject = { v: "", t: "s" };

          if (cell.f) {
            cellObj.f = cell.f.replace(/^=/, "");
            cellObj.v = cell.v !== undefined ? cell.v : "";
            cellObj.t = typeof cell.v === "number" ? "n" : typeof cell.v === "boolean" ? "b" : "s";
          } else if (cell.v !== undefined) {
            cellObj.v = cell.v;
            if (typeof cell.v === "number") cellObj.t = "n";
            else if (typeof cell.v === "boolean") cellObj.t = "b";
            else cellObj.t = "s";
          }

          ws[cellRef] = cellObj;
        }
      }

      // Range
      ws["!ref"] = XLSX.utils.encode_range({
        s: { r: minR, c: minC },
        e: { r: Math.max(maxR, 0), c: Math.max(maxC, 0) },
      });

      // Merges
      if (sheet.mergeData && sheet.mergeData.length > 0) {
        ws["!merges"] = sheet.mergeData.map((m) => ({
          s: { r: m.startRow, c: m.startColumn },
          e: { r: m.endRow, c: m.endColumn },
        }));
      }

      // Row Heights
      if (sheet.rowData) {
        const rowHeights: XLSX.RowInfo[] = [];
        for (let r = 0; r <= maxR; r++) {
          const rd = sheet.rowData[r];
          if (rd && rd.h) {
            rowHeights[r] = { hpx: rd.h };
          }
        }
        if (rowHeights.length > 0) ws["!rows"] = rowHeights;
      }

      // Column Widths
      if (sheet.columnData) {
        const colWidths: XLSX.ColInfo[] = [];
        for (let c = 0; c <= maxC; c++) {
          const cd = sheet.columnData[c];
          if (cd && cd.w) {
            colWidths[c] = { wpx: cd.w };
          }
        }
        if (colWidths.length > 0) ws["!cols"] = colWidths;
      }

      const sheetName = (sheet.name || `Sheet${wb.SheetNames.length + 1}`).substring(0, 31);
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
    }

    // Ensure at least one sheet exists
    if (wb.SheetNames.length === 0) {
      const ws = XLSX.utils.aoa_to_sheet([[""]]);
      XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    }

    const outBuffer = XLSX.write(wb, {
      type: "buffer",
      bookType: "xlsx",
    });

    return {
      buffer: Buffer.isBuffer(outBuffer) ? outBuffer : Buffer.from(outBuffer),
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      extension: "xlsx",
    };
  }
}

export const xlsxExporter = new XlsxExporter();
