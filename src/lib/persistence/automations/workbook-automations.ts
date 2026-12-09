/**
 * Workbook AppScripts & Automations Engine
 * 
 * Re-implements Google Apps Script business automations for:
 * 1. PriceList Auto-Update (Only for Store -> Update in PriceList)
 * 2. Model Count Auto-Calculation (Model No.s range -> No. of Models)
 * 3. Duplicate Model Range Detection (Last 5 digits overlap check, soft red highlight)
 * 4. Model Chart Cross-Sheet Auto-Highlight (Purchase Orders -> Model No. Chart)
 * 5. Search in Notes across all sheets
 * 6. Packing List (PL) Reminder Audit & Notification
 */

import { IWorkbookData } from "../types";

export interface AutomationResult {
  modified: boolean;
  changes: Array<{
    sheetId: string;
    row: number;
    col: number;
    type: "value" | "style" | "note";
    value?: any;
    style?: any;
    note?: string;
  }>;
  summary: string[];
}

export interface NoteSearchResult {
  sheetId: string;
  sheetName: string;
  row: number;
  col: number;
  cellRef: string;
  note: string;
}

export interface PackingListPendingItem {
  row: number;
  subBrand: string;
  model: string;
  orderStatus: string;
  packingList?: string;
}

export interface PackingListReminderReport {
  totalPending: number;
  grouped: Record<string, PackingListPendingItem[]>;
  date: string;
  formattedEmailBody: string;
  subject: string;
}

/**
 * Clean column header: removes prefixes like "✏️", "🔒", "🚫", and suffixes like "(Editable)", "(View Only)", "(Hidden)"
 */
export function cleanHeaderName(raw: any): string {
  if (raw === undefined || raw === null) return "";
  const str = String(raw).trim();
  return str
    .replace(/^[🔒✎✏️🚫\s]+/, "")
    .replace(/\s*\((View Only|Editable|Hidden)\)$/i, "")
    .trim();
}

/**
 * Converts 0-indexed column number to spreadsheet column letters (0 -> A, 26 -> AA)
 */
export function columnToLetter(col: number): string {
  let letter = "";
  let c = col + 1;
  while (c > 0) {
    const rem = (c - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    c = Math.floor((c - 1) / 26);
  }
  return letter;
}

/**
 * Returns a random soft pastel color for range highlighting in Model No. Chart
 */
export function getRandomPastelColor(): string {
  const colors = ["#d9ead3", "#cfe2f3", "#fce5cd", "#ead1dc", "#fff2cc", "#d0e0e3", "#e6f4ea", "#fce8e6"];
  return colors[Math.floor(Math.random() * colors.length)];
}

/**
 * Maps headers from Row 0 of a sheet: cleanName -> columnIndex
 */
export function getSheetHeaderMap(sheet: any): { headerToCol: Map<string, number>; colToHeader: Map<number, string> } {
  const headerToCol = new Map<string, number>();
  const colToHeader = new Map<number, string>();

  const cellData = sheet?.cellData || {};
  const row0 = cellData["0"] || cellData[0] || {};

  const colCount = Math.max(sheet?.columnCount || 0, Object.keys(row0).length, 60);

  for (let c = 0; c < colCount; c++) {
    const cell = row0[String(c)] || row0[c];
    if (cell && cell.v !== undefined && cell.v !== null) {
      const clean = cleanHeaderName(cell.v).toLowerCase();
      if (clean) {
        headerToCol.set(clean, c);
        colToHeader.set(c, cleanHeaderName(cell.v));
      }
    }
  }

  return { headerToCol, colToHeader };
}

/**
 * Extracts model codes from a string (single model or range e.g. "THC03001-THC03012")
 */
export function extractModelsFromValue(value: any): string[] {
  if (!value || typeof value !== "string") return [];
  const val = value.trim();
  if (!val) return [];

  if (val.includes("-")) {
    const parts = val.split("-");
    if (parts.length === 2) {
      const startNum = parseInt(parts[0].slice(-5), 10);
      const endNum = parseInt(parts[1].slice(-5), 10);
      const prefix = parts[0].slice(0, -5);

      if (!isNaN(startNum) && !isNaN(endNum) && endNum >= startNum) {
        const models: string[] = [];
        for (let i = startNum; i <= endNum; i++) {
          models.push(prefix + i.toString().padStart(5, "0"));
        }
        return models;
      }
    }
  }

  return [val];
}

/**
 * 1. handlePriceListUpdate
 * Auto-updates "Update in PriceList" based on "Only for Store".
 * - YES -> "Not Required"
 * - NO -> "Pending"
 * - Blank/other -> clears cell ("")
 */
export function executePriceListUpdate(
  sheet: any,
  editedRows?: number[]
): { changes: Array<{ row: number; col: number; value: string }>; count: number } {
  const { headerToCol } = getSheetHeaderMap(sheet);
  const colOnlyForStore = headerToCol.get("only for store");
  const colUpdateInPriceList = headerToCol.get("update in pricelist");

  if (colOnlyForStore === undefined || colUpdateInPriceList === undefined) {
    return { changes: [], count: 0 };
  }

  const cellData = sheet.cellData || {};
  const changes: Array<{ row: number; col: number; value: string }> = [];

  const rowsToProcess = editedRows && editedRows.length > 0
    ? editedRows
    : Object.keys(cellData).map(r => parseInt(r, 10)).filter(r => r > 0);

  for (const r of rowsToProcess) {
    if (r <= 0) continue;
    const rowObj = cellData[String(r)] || cellData[r] || {};
    const storeCell = rowObj[String(colOnlyForStore)] || rowObj[colOnlyForStore];
    const storeVal = (storeCell?.v !== undefined && storeCell?.v !== null ? String(storeCell.v) : "").trim().toUpperCase();

    let targetVal = "";
    if (storeVal === "YES") {
      targetVal = "Not Required";
    } else if (storeVal === "NO") {
      targetVal = "Pending";
    } else {
      targetVal = "";
    }

    const currentTargetCell = rowObj[String(colUpdateInPriceList)] || rowObj[colUpdateInPriceList];
    const currentTargetVal = currentTargetCell?.v !== undefined && currentTargetCell?.v !== null ? String(currentTargetCell.v) : "";

    if (currentTargetVal !== targetVal) {
      changes.push({ row: r, col: colUpdateInPriceList, value: targetVal });
    }
  }

  return { changes, count: changes.length };
}

/**
 * 2. handleModelCount
 * Calculates number of models from "Model No.s" column using last 3 digits into "No. of Models".
 * - Single model -> 1
 * - Range (e.g. THQ17001-THQ17004) -> 4
 * - If range is invalid (end < start) -> "Invalid Range"
 */
export function executeModelCount(
  sheet: any,
  editedRows?: number[]
): { changes: Array<{ row: number; col: number; value: any }>; count: number } {
  const { headerToCol } = getSheetHeaderMap(sheet);
  const colModelNos = headerToCol.get("model no.s") ?? headerToCol.get("model no") ?? headerToCol.get("models");
  const colNoOfModels = headerToCol.get("no. of models") ?? headerToCol.get("model count");

  if (colModelNos === undefined || colNoOfModels === undefined) {
    return { changes: [], count: 0 };
  }

  const cellData = sheet.cellData || {};
  const changes: Array<{ row: number; col: number; value: any }> = [];

  const rowsToProcess = editedRows && editedRows.length > 0
    ? editedRows
    : Object.keys(cellData).map(r => parseInt(r, 10)).filter(r => r > 0);

  for (const r of rowsToProcess) {
    if (r <= 0) continue;
    const rowObj = cellData[String(r)] || cellData[r] || {};
    const modelCell = rowObj[String(colModelNos)] || rowObj[colModelNos];
    const modelVal = (modelCell?.v !== undefined && modelCell?.v !== null ? String(modelCell.v) : "").trim();

    let countOutput: any = "";

    if (modelVal) {
      if (modelVal.includes("-")) {
        const parts = modelVal.split("-");
        if (parts.length === 2) {
          const startNum = parseInt(parts[0].slice(-3), 10);
          const endNum = parseInt(parts[1].slice(-3), 10);

          if (isNaN(startNum) || isNaN(endNum)) {
            countOutput = "";
          } else if (endNum < startNum) {
            countOutput = "Invalid Range";
          } else {
            countOutput = endNum - startNum + 1;
          }
        }
      } else {
        countOutput = 1;
      }
    }

    const currentCountCell = rowObj[String(colNoOfModels)] || rowObj[colNoOfModels];
    const currentCountVal = currentCountCell?.v !== undefined && currentCountCell?.v !== null ? currentCountCell.v : "";

    if (String(currentCountVal) !== String(countOutput)) {
      changes.push({ row: r, col: colNoOfModels, value: countOutput });
    }
  }

  return { changes, count: changes.length };
}

/**
 * 3. handleDuplicateModels
 * Detect duplicate model ranges based on last 5 digits only.
 * Flags overlapping ranges with soft red background (#ffcccc).
 * Clears background when not overlapping.
 */
export function executeDuplicateModelCheck(
  sheet: any
): {
  duplicateRows: number[];
  allCheckedRows: number[];
  changes: Array<{ row: number; col: number; bg: string | null }>;
  colModelNos: number;
} {
  const { headerToCol } = getSheetHeaderMap(sheet);
  const colModelNos = headerToCol.get("model no.s") ?? headerToCol.get("model no") ?? headerToCol.get("models");

  if (colModelNos === undefined) {
    return { duplicateRows: [], allCheckedRows: [], changes: [], colModelNos: -1 };
  }

  const cellData = sheet.cellData || {};
  const rowIndices = Object.keys(cellData)
    .map(r => parseInt(r, 10))
    .filter(r => r > 0)
    .sort((a, b) => a - b);

  const parsedRanges: Array<{ row: number; start: number; end: number } | null> = [];

  for (const r of rowIndices) {
    const rowObj = cellData[String(r)] || cellData[r] || {};
    const modelCell = rowObj[String(colModelNos)] || rowObj[colModelNos];
    const val = (modelCell?.v !== undefined && modelCell?.v !== null ? String(modelCell.v) : "").trim();

    if (!val) {
      parsedRanges.push(null);
      continue;
    }

    let start: number, end: number;
    if (val.includes("-")) {
      const parts = val.split("-");
      if (parts.length !== 2) {
        parsedRanges.push(null);
        continue;
      }
      start = parseInt(parts[0].slice(-5), 10);
      end = parseInt(parts[1].slice(-5), 10);
      if (isNaN(start) || isNaN(end)) {
        parsedRanges.push(null);
        continue;
      }
    } else {
      start = parseInt(val.slice(-5), 10);
      end = start;
      if (isNaN(start)) {
        parsedRanges.push(null);
        continue;
      }
    }

    parsedRanges.push({ row: r, start, end });
  }

  const duplicateRowSet = new Set<number>();

  for (let i = 0; i < parsedRanges.length; i++) {
    const r1 = parsedRanges[i];
    if (!r1) continue;

    for (let j = i + 1; j < parsedRanges.length; j++) {
      const r2 = parsedRanges[j];
      if (!r2) continue;

      // Check range overlap: !(r1.end < r2.start || r2.end < r1.start)
      if (!(r1.end < r2.start || r2.end < r1.start)) {
        duplicateRowSet.add(r1.row);
        duplicateRowSet.add(r2.row);
      }
    }
  }

  const duplicateRows = Array.from(duplicateRowSet).sort((a, b) => a - b);
  const changes: Array<{ row: number; col: number; bg: string | null }> = [];

  for (const item of parsedRanges) {
    if (!item) continue;
    const isDup = duplicateRowSet.has(item.row);
    changes.push({
      row: item.row,
      col: colModelNos,
      bg: isDup ? "#ffcccc" : null,
    });
  }

  return {
    duplicateRows,
    allCheckedRows: parsedRanges.filter(Boolean).map(p => p!.row),
    changes,
    colModelNos,
  };
}

/**
 * 4. handleModelChartUpdate
 * Cross-sheet sync: Highlights matching cells in "Model No. Chart"
 * and attaches auto-script notes to the first matched cell and the PO sheet.
 */
export function executeModelChartUpdate(
  poSheet: any,
  chartSheet: any,
  editedRows?: number[]
): {
  chartHighlights: Array<{ row: number; col: number; bg: string | null; note?: string }>;
  poNotes: Array<{ row: number; col: number; note: string }>;
  highlightCount: number;
} {
  const { headerToCol: poHeaders } = getSheetHeaderMap(poSheet);
  const colModelNos = poHeaders.get("model no.s") ?? poHeaders.get("model no") ?? poHeaders.get("models");
  const colSubBrand = poHeaders.get("sub brand");

  if (colModelNos === undefined || colSubBrand === undefined || !chartSheet) {
    return { chartHighlights: [], poNotes: [], highlightCount: 0 };
  }

  const poCellData = poSheet.cellData || {};
  const chartCellData = chartSheet.cellData || {};

  const rowsToProcess = editedRows && editedRows.length > 0
    ? editedRows
    : Object.keys(poCellData).map(r => parseInt(r, 10)).filter(r => r > 0);

  const chartHighlights: Array<{ row: number; col: number; bg: string | null; note?: string }> = [];
  const poNotes: Array<{ row: number; col: number; note: string }> = [];
  let highlightCount = 0;

  // Build index of all cell values in chartSheet
  const chartValueMap = new Map<string, Array<{ row: number; col: number }>>();
  for (const [rStr, rObj] of Object.entries<any>(chartCellData)) {
    const r = parseInt(rStr, 10);
    if (r <= 0 || !rObj) continue;
    for (const [cStr, cell] of Object.entries<any>(rObj)) {
      const c = parseInt(cStr, 10);
      if (cell && cell.v !== undefined && cell.v !== null) {
        const val = String(cell.v).trim();
        if (val) {
          const list = chartValueMap.get(val) || [];
          list.push({ row: r, col: c });
          chartValueMap.set(val, list);
        }
      }
    }
  }

  const nowStr = new Date().toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  for (const r of rowsToProcess) {
    if (r <= 0) continue;
    const rowObj = poCellData[String(r)] || poCellData[r] || {};
    const modelCell = rowObj[String(colModelNos)] || rowObj[colModelNos];
    const subBrandCell = rowObj[String(colSubBrand)] || rowObj[colSubBrand];

    const modelVal = (modelCell?.v !== undefined && modelCell?.v !== null ? String(modelCell.v) : "").trim();
    const subBrand = (subBrandCell?.v !== undefined && subBrandCell?.v !== null ? String(subBrandCell.v) : "").trim();

    if (!modelVal || !subBrand) continue;

    const models = extractModelsFromValue(modelVal);
    if (models.length === 0) continue;

    const rangeColor = getRandomPastelColor();
    const matchedCoords: string[] = [];
    let isFirstMatch = true;

    for (const m of models) {
      const hits = chartValueMap.get(m);
      if (hits && hits.length > 0) {
        for (const hit of hits) {
          const cellRef = `${columnToLetter(hit.col)}${hit.row + 1}`;
          matchedCoords.push(cellRef);
          highlightCount++;

          if (isFirstMatch) {
            chartHighlights.push({
              row: hit.row,
              col: hit.col,
              bg: rangeColor,
              note: `${subBrand} - ${nowStr}\nModels: ${models.length}\n(by auto script)`,
            });
            isFirstMatch = false;
          } else {
            chartHighlights.push({
              row: hit.row,
              col: hit.col,
              bg: rangeColor,
            });
          }
        }
      }
    }

    // Update verification note in K column (Model No.s) of PO sheet
    const cellListStr = matchedCoords.length > 0 ? "Cells: " + matchedCoords.join(", ") : "No cells found in chart";
    poNotes.push({
      row: r,
      col: colModelNos,
      note: `Highlight done by auto script\n${nowStr}\n${cellListStr}`,
    });
  }

  return { chartHighlights, poNotes, highlightCount };
}

/**
 * 5. Search in Notes across all sheets in the workbook
 */
export function searchNotesInWorkbook(
  workbookData: IWorkbookData,
  searchQuery: string = "(by auto script)"
): NoteSearchResult[] {
  const query = searchQuery.trim().toLowerCase();
  const results: NoteSearchResult[] = [];

  if (!workbookData || !workbookData.sheets) return results;

  for (const [sheetKey, sheet] of Object.entries<any>(workbookData.sheets)) {
    const sheetName = sheet.name || sheetKey;
    const cellData = sheet.cellData || {};

    for (const [rStr, rObj] of Object.entries<any>(cellData)) {
      const r = parseInt(rStr, 10);
      if (!rObj) continue;

      for (const [cStr, cell] of Object.entries<any>(rObj)) {
        const c = parseInt(cStr, 10);
        if (!cell) continue;

        // Notes can be in cell.note, cell.comment, or custom properties
        const note = (cell.note || cell.comment || cell.custom?.note || "").trim();
        if (note && (!query || note.toLowerCase().includes(query))) {
          results.push({
            sheetId: sheetKey,
            sheetName,
            row: r,
            col: c,
            cellRef: `${columnToLetter(c)}${r + 1}`,
            note,
          });
        }
      }
    }
  }

  return results;
}

/**
 * 6. reminder for PL (Packing List Reminder)
 * Daily audit for orders where Order Status is Ready to Dispatch / Partially Dispatched / Fully Dispatched
 * AND Packing List link is still empty.
 */
export function checkPackingListReminders(
  workbookName: string,
  poSheet: any
): PackingListReminderReport {
  const reminderStatuses = [
    "Ready to Dispatch",
    "Partially Dispatched",
    "Fully Dispatched",
  ];

  const grouped: Record<string, PackingListPendingItem[]> = {
    "Ready to Dispatch": [],
    "Partially Dispatched": [],
    "Fully Dispatched": [],
  };

  const { headerToCol } = getSheetHeaderMap(poSheet);
  const colOrderStatus = headerToCol.get("order status");
  const colPackingList = headerToCol.get("packing list") ?? headerToCol.get("pl");
  const colSubBrand = headerToCol.get("sub brand");
  const colModel = headerToCol.get("model no.s") ?? headerToCol.get("model no") ?? headerToCol.get("models");

  if (colOrderStatus === undefined || colPackingList === undefined || colSubBrand === undefined) {
    return {
      totalPending: 0,
      grouped,
      date: new Date().toLocaleDateString("en-GB"),
      formattedEmailBody: "Columns not found.",
      subject: "Packing List Reminder",
    };
  }

  const cellData = poSheet?.cellData || {};
  let totalPending = 0;

  for (const [rStr, rObj] of Object.entries<any>(cellData)) {
    const r = parseInt(rStr, 10);
    if (r <= 0 || !rObj) continue;

    const statusCell = rObj[String(colOrderStatus)] || rObj[colOrderStatus];
    const plCell = rObj[String(colPackingList)] || rObj[colPackingList];
    const subBrandCell = rObj[String(colSubBrand)] || rObj[colSubBrand];
    const modelCell = colModel !== undefined ? (rObj[String(colModel)] || rObj[colModel]) : null;

    const orderStatus = (statusCell?.v !== undefined && statusCell?.v !== null ? String(statusCell.v) : "").trim();
    const packingList = (plCell?.v !== undefined && plCell?.v !== null ? String(plCell.v) : "").trim();
    const subBrand = (subBrandCell?.v !== undefined && subBrandCell?.v !== null ? String(subBrandCell.v) : "").trim();
    const model = (modelCell?.v !== undefined && modelCell?.v !== null ? String(modelCell.v) : "").trim() || "—";

    const matchedStatus = reminderStatuses.find(s => s.toLowerCase() === orderStatus.toLowerCase());

    if (matchedStatus && !packingList && subBrand) {
      grouped[matchedStatus].push({
        row: r + 1, // 1-indexed for human readability
        subBrand,
        model,
        orderStatus: matchedStatus,
      });
      totalPending++;
    }
  }

  const today = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  let emailBody = `Hello,\n\n`;
  emailBody += `The following orders require your attention for Packing List.\n\n`;
  emailBody += `Date: ${today}\n`;
  emailBody += `Sheet: ${workbookName}\n\n`;

  reminderStatuses.forEach(status => {
    const items = grouped[status] || [];
    if (items.length === 0) return;

    emailBody += `─────────────────────────────\n`;
    emailBody += `${status.toUpperCase()} (${items.length})\n`;
    emailBody += `─────────────────────────────\n`;

    items.forEach((item, index) => {
      emailBody += `${index + 1}. Sub Brand : ${item.subBrand}\n`;
      emailBody += `   Model No. : ${item.model}\n`;
      emailBody += `   Row       : ${item.row}\n\n`;
    });
  });

  emailBody += `─────────────────────────────\n`;
  emailBody += `Total orders: ${totalPending}\n\n`;
  emailBody += `This reminder stops automatically once the Packing List link is added.\n\n`;
  emailBody += `— Cellmate Auto Reminder`;

  const subject = `Packing List Reminder — ${totalPending} order${totalPending > 1 ? "s" : ""} pending (${today})`;

  return {
    totalPending,
    grouped,
    date: today,
    formattedEmailBody: emailBody,
    subject,
  };
}

/**
 * Executes all 4 core automations across a full workbook
 */
export function runAllAutomationsOnWorkbook(workbookData: IWorkbookData): AutomationResult {
  const result: AutomationResult = {
    modified: false,
    changes: [],
    summary: [],
  };

  if (!workbookData?.sheets) return result;

  // Locate "Purchase Orders" and "Model No. Chart" sheets
  let poSheetId = "";
  let poSheet: any = null;
  let chartSheetId = "";
  let chartSheet: any = null;

  for (const [k, s] of Object.entries<any>(workbookData.sheets)) {
    const name = (s.name || "").trim().toLowerCase();
    if (name === "purchase orders" || k === "sheet-1") {
      poSheetId = k;
      poSheet = s;
    } else if (name === "model no. chart" || name === "model no chart" || k === "sheet-3") {
      chartSheetId = k;
      chartSheet = s;
    }
  }

  if (!poSheet) return result;

  // 1. PriceList Update
  const priceListResult = executePriceListUpdate(poSheet);
  if (priceListResult.count > 0) {
    result.modified = true;
    for (const c of priceListResult.changes) {
      result.changes.push({
        sheetId: poSheetId,
        row: c.row,
        col: c.col,
        type: "value",
        value: c.value,
      });
    }
    result.summary.push(`Updated ${priceListResult.count} PriceList cell(s)`);
  }

  // 2. Model Count
  const modelCountResult = executeModelCount(poSheet);
  if (modelCountResult.count > 0) {
    result.modified = true;
    for (const c of modelCountResult.changes) {
      result.changes.push({
        sheetId: poSheetId,
        row: c.row,
        col: c.col,
        type: "value",
        value: c.value,
      });
    }
    result.summary.push(`Calculated ${modelCountResult.count} Model Count cell(s)`);
  }

  // 3. Duplicate Models Check
  const dupResult = executeDuplicateModelCheck(poSheet);
  if (dupResult.duplicateRows.length > 0) {
    result.modified = true;
    for (const c of dupResult.changes) {
      if (c.bg) {
        result.changes.push({
          sheetId: poSheetId,
          row: c.row,
          col: c.col,
          type: "style",
          style: { bg: { rgb: c.bg } },
        });
      }
    }
    result.summary.push(`Flagged ${dupResult.duplicateRows.length} duplicate model range(s) in red`);
  }

  // 4. Model Chart Cross-Sheet Update
  if (chartSheet) {
    const chartResult = executeModelChartUpdate(poSheet, chartSheet);
    if (chartResult.highlightCount > 0) {
      result.modified = true;
      for (const ch of chartResult.chartHighlights) {
        result.changes.push({
          sheetId: chartSheetId,
          row: ch.row,
          col: ch.col,
          type: "style",
          style: ch.bg ? { bg: { rgb: ch.bg } } : null,
          note: ch.note,
        });
      }
      for (const pn of chartResult.poNotes) {
        result.changes.push({
          sheetId: poSheetId,
          row: pn.row,
          col: pn.col,
          type: "note",
          note: pn.note,
        });
      }
      result.summary.push(`Highlighted ${chartResult.highlightCount} cell(s) in Model No. Chart`);
    }
  }

  return result;
}
