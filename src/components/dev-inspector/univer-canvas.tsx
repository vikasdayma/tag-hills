"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Univer,
  UniverInstanceType,
  LocaleType,
  Tools,
  ICommandService,
} from "@univerjs/core";
import { defaultTheme } from "@univerjs/design";
import { UniverDocsPlugin } from "@univerjs/docs";
import { UniverDocsUIPlugin } from "@univerjs/docs-ui";
import { UniverFormulaEnginePlugin } from "@univerjs/engine-formula";
import { UniverRenderEnginePlugin } from "@univerjs/engine-render";
import { UniverSheetsPlugin, SheetsSelectionsService } from "@univerjs/sheets";
import { UniverSheetsFormulaPlugin } from "@univerjs/sheets-formula";
import { UniverSheetsUIPlugin } from "@univerjs/sheets-ui";
import { UniverUIPlugin } from "@univerjs/ui";

// Locales
import DesignEnUS from "@univerjs/design/lib/locale/en-US.json";
import UIEnUS from "@univerjs/ui/lib/locale/en-US.json";
import DocsUIEnUS from "@univerjs/docs-ui/lib/locale/en-US.json";
import SheetsEnUS from "@univerjs/sheets/lib/locale/en-US.json";
import SheetsUIEnUS from "@univerjs/sheets-ui/lib/locale/en-US.json";
import SheetsFormulaEnUS from "@univerjs/sheets-formula/lib/locale/en-US.json";

// Univer CSS
import "@univerjs/design/lib/index.css";
import "@univerjs/ui/lib/index.css";
import "@univerjs/docs-ui/lib/index.css";
import "@univerjs/sheets-ui/lib/index.css";
import "@univerjs/sheets-formula/lib/index.css";

import { IWorkbookData } from "@/lib/persistence/types";
import {
  isPersistentMutationCommand,
  serializeMutationPayload,
} from "@/lib/persistence/serialization/mutation-serializer";
import { sanitizeCircularFormula, sanitizeWorkbookFormulas } from "@/lib/formula-utils";
import { AlertTriangle, RefreshCw, Database, Lock, Edit3, ShieldAlert, X } from "lucide-react";

export interface LiveEventLog {
  id: string;
  timestamp: string;
  type: string;
  commandId?: string;
  payload?: any;
}

export interface UniverCanvasProps {
  workbookData?: IWorkbookData | null;
  effectivePermissions?: Record<string, any>;
  isLoading?: boolean;
  loadError?: string | null;
  height?: string | number;
  onRetry?: () => void;
  onEngineReady?: (instances: {
    univer: Univer;
    workbook: any;
    commandService: any;
    selectionsService?: any;
  }) => void;
  onEventLogged?: (event: LiveEventLog) => void;
  onCellSelected?: (sheetId: string, row: number, column: number, cellRef: string, selections?: any[]) => void;
  captureEvents?: boolean;
  showPermissionBar?: boolean;
  isSystemExecutingRef?: React.MutableRefObject<boolean>;
  isAdmin?: boolean;
}

// Fallback fixture for offline tests or explicit fallback ONLY
export const SAMPLE_WORKBOOK_DATA: IWorkbookData = {
  id: "univer-inspector-workbook",
  sheetOrder: ["sheet-sales", "sheet-budgets", "sheet-empty"],
  name: "Inspector Demo Enterprise Workbook (Fallback)",
  appVersion: "0.2.15",
  locale: "enUS",
  styles: {},
  sheets: {
    "sheet-sales": {
      id: "sheet-sales",
      name: "Sales & Payroll",
      rowCount: 100,
      columnCount: 20,
      cellData: {
        0: {
          0: { v: "Employee ID" },
          1: { v: "Name" },
          2: { v: "Email" },
          3: { v: "Department" },
          4: { v: "Salary" },
          5: { v: "Status" },
        },
      },
    },
  },
};

let globalCanvasInstanceCount = 0;

function getColumnLetter(colIndex: number): string {
  let temp = colIndex;
  let letter = "";
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

function getColumnAccess(sheetPerms: any, col: number): "VIEW" | "EDIT" | "HIDDEN" {
  if (!sheetPerms) return "EDIT";
  const colVal = sheetPerms.columns ? (sheetPerms.columns[col] ?? sheetPerms.columns[String(col)]) : undefined;
  if (colVal !== undefined) return colVal;
  return sheetPerms.defaultAccess || "EDIT";
}

function checkCellAccess(sheetPerms: any, row: number, col: number): "VIEW" | "EDIT" | "HIDDEN" {
  if (!sheetPerms) return "EDIT";
  const cellKey = `${row},${col}`;
  if (sheetPerms.cells && (sheetPerms.cells[cellKey] !== undefined)) {
    return sheetPerms.cells[cellKey];
  }
  const colVal = getColumnAccess(sheetPerms, col);
  if (sheetPerms.rows && Array.isArray(sheetPerms.rows) && sheetPerms.rows.length > 0) {
    for (const rowRule of sheetPerms.rows) {
      if (row >= rowRule.start && row <= rowRule.end) {
        if (colVal === "HIDDEN" || rowRule.access === "HIDDEN") return "HIDDEN";
        if (rowRule.access === "VIEW") return "VIEW";
        return colVal;
      }
    }
  }
  return colVal;
}

function extractCellsFromCommandParams(params: any, selectionsService?: any): { sheetId?: string; cells: Array<{ row: number; col: number }> } {
  if (!params) params = {};
  const sheetId = params.subUnitId || params.sheetId || params.unitId;
  const cells: Array<{ row: number; col: number }> = [];

  const cellValue = params.cellValue;
  if (cellValue && typeof cellValue === "object") {
    for (const rKey of Object.keys(cellValue)) {
      const r = parseInt(rKey, 10);
      if (!isNaN(r)) {
        const rowObj = cellValue[rKey];
        if (rowObj && typeof rowObj === "object") {
          for (const cKey of Object.keys(rowObj)) {
            const c = parseInt(cKey, 10);
            if (!isNaN(c)) {
              cells.push({ row: r, col: c });
            }
          }
        }
      }
    }
  }

  const range = params.range;
  if (range && typeof range === "object") {
    const startRow = range.startRow ?? 0;
    const endRow = range.endRow ?? startRow;
    const startColumn = range.startColumn ?? 0;
    const endColumn = range.endColumn ?? startColumn;
    for (let r = startRow; r <= endRow; r++) {
      for (let c = startColumn; c <= endColumn; c++) {
        cells.push({ row: r, col: c });
      }
    }
  }

  const ranges = params.ranges || params.selections;
  if (Array.isArray(ranges)) {
    for (const rObj of ranges) {
      if (typeof rObj === "object" && rObj !== null) {
        const rangeData = rObj.range || rObj;
        const startRow = rangeData.startRow ?? 0;
        const endRow = rangeData.endRow ?? startRow;
        const startColumn = rangeData.startColumn ?? 0;
        const endColumn = rangeData.endColumn ?? startColumn;
        for (let r = startRow; r <= endRow; r++) {
          for (let c = startColumn; c <= endColumn; c++) {
            cells.push({ row: r, col: c });
          }
        }
      }
    }
  }

  const row = params.row;
  const col = params.column ?? params.col;
  if (row !== undefined && col !== undefined) {
    cells.push({ row: Number(row), col: Number(col) });
  }

  // Fallback to active selections if command params didn't provide range/cells
  if (cells.length === 0 && selectionsService) {
    try {
      const activeSelections = selectionsService.getCurrentSelections?.();
      if (Array.isArray(activeSelections)) {
        for (const sel of activeSelections) {
          const rangeData = sel.range || sel;
          if (rangeData) {
            const startRow = rangeData.startRow ?? 0;
            const endRow = rangeData.endRow ?? startRow;
            const startColumn = rangeData.startColumn ?? 0;
            const endColumn = rangeData.endColumn ?? startColumn;
            for (let r = startRow; r <= endRow; r++) {
              for (let c = startColumn; c <= endColumn; c++) {
                cells.push({ row: r, col: c });
              }
            }
          }
        }
      }
    } catch {
      // Safe fallback
    }
  }

  return { sheetId: sheetId ? String(sheetId) : undefined, cells };
}

function applyPermissionStylingToWorkbook(
  workbookData: IWorkbookData,
  effectivePermissions: Record<string, any>,
  isAdmin = false
): IWorkbookData {
  if (isAdmin) return workbookData;
  if (!workbookData || !workbookData.sheets) return workbookData;

  const clone: IWorkbookData = JSON.parse(JSON.stringify(workbookData));
  const styles: Record<string, any> = clone.styles ? { ...clone.styles } : {};

  const readonlyHeaderKey = "__perm_readonly_header__";
  const editHeaderKey = "__perm_edit_header__";
  const readonlyCellKey = "__perm_readonly_cell__";
  const editCellKey = "__perm_edit_cell__";

  // 1. Red header for View Only column
  styles[readonlyHeaderKey] = {
    bg: { rgb: "#dc2626" }, // Crimson Red for View Only column header
    cl: { rgb: "#ffffff" }, // White bold text
    bl: 1, // bold
    fs: 11,
    ht: 2, // horizontal center
    vt: 2, // vertical center
  };

  // 2. Green header for Editable column
  styles[editHeaderKey] = {
    bg: { rgb: "#16a34a" }, // Vibrant Green for Editable column header
    cl: { rgb: "#ffffff" }, // White bold text
    bl: 1, // bold
    fs: 11,
    ht: 2, // horizontal center
    vt: 2, // vertical center
  };

  styles[readonlyCellKey] = {
    bg: { rgb: "#fff1f2" }, // Soft subtle rose tint for read-only data cells
    cl: { rgb: "#334155" }, // Slate-700 readable text
  };

  styles[editCellKey] = {
    bg: { rgb: "#ffffff" }, // clean white editable background
    cl: { rgb: "#0f172a" },
  };

  clone.styles = styles;

  for (const [sheetKey, sheet] of Object.entries<any>(clone.sheets)) {
    const sheetPerms =
      effectivePermissions[sheetKey] ||
      (sheet.id ? effectivePermissions[sheet.id] : null) ||
      (Object.keys(effectivePermissions).length > 0 ? Object.values(effectivePermissions)[0] : null);

    if (!sheetPerms) continue;

    const cellData = sheet.cellData || {};
    const row0 = cellData["0"] || cellData[0] || {};
    const maxCols = Math.max(sheet.columnCount || 6, Object.keys(row0).length, 6);
    const maxRows = Math.max(sheet.rowCount || 30, Object.keys(cellData).length, 15);

    if (!cellData["0"]) cellData["0"] = {};
    if (!sheet.columnData) sheet.columnData = {};

    for (let c = 0; c < maxCols; c++) {
      const colAccess = getColumnAccess(sheetPerms, c);
      const colLetter = getColumnLetter(c);

      if (colAccess === "HIDDEN") {
        // Hidden columns MUST NOT BE PRESENT ONLY in the spreadsheet
        // Collapse column width to 0 and set hidden flag hd: 1
        sheet.columnData[c] = { ...(sheet.columnData[c] || {}), hd: 1, w: 0 };
        sheet.columnData[String(c)] = { ...(sheet.columnData[String(c)] || {}), hd: 1, w: 0 };

        // Delete all cell content in this hidden column so no cells are present
        if (cellData["0"]) {
          delete cellData["0"][c];
          delete cellData["0"][String(c)];
        }
        if (cellData[0]) {
          delete cellData[0][c];
          delete cellData[0][String(c)];
        }
        for (let r = 1; r < maxRows; r++) {
          const rKey = String(r);
          if (cellData[rKey]) {
            delete cellData[rKey][c];
            delete cellData[rKey][String(c)];
          }
        }
        continue;
      }

      // 1. Header Cell in Row 0 for visible columns
      const headerCell = cellData["0"][c] || cellData["0"][String(c)] || { v: `Column ${colLetter}` };
      const rawText = (headerCell.v !== undefined && headerCell.v !== null ? String(headerCell.v) : "").trim();
      const cleanText = rawText.replace(/^[🔒✎✏️🚫\s]+/, "").replace(/\s*\((View Only|Editable|Hidden)\)$/i, "");
      const baseLabel = cleanText || `Column ${colLetter}`;

      // Clean header text: NO (View Only), (Editable), or (Hidden)
      headerCell.v = baseLabel;

      if (colAccess === "VIEW") {
        headerCell.s = readonlyHeaderKey; // RED header for View Only column
      } else {
        headerCell.s = editHeaderKey; // GREEN header for Editable column
      }
      cellData["0"][String(c)] = headerCell;

      // 2. Data Cells in Rows 1 to maxRows
      for (let r = 1; r < Math.min(maxRows, 50); r++) {
        const rKey = String(r);
        const cellAccess = checkCellAccess(sheetPerms, r, c);

        if (cellAccess === "VIEW") {
          if (!cellData[rKey]) cellData[rKey] = {};
          const currentCell = cellData[rKey][c] || cellData[rKey][String(c)] || { v: "" };
          if (!currentCell.s) {
            currentCell.s = readonlyCellKey;
          }
          cellData[rKey][String(c)] = currentCell;
        }
      }
    }
    sheet.cellData = cellData;
  }

  return clone;
}

export function UniverCanvas({
  workbookData,
  effectivePermissions = {},
  isLoading = false,
  loadError = null,
  height = "460px",
  onRetry,
  onEngineReady,
  onEventLogged,
  onCellSelected,
  captureEvents = true,
  showPermissionBar = false,
  isSystemExecutingRef,
  isAdmin = false,
}: UniverCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const univerRef = useRef<Univer | null>(null);
  const loadedWorkbookIdRef = useRef<string | null>(null);
  const isInitializingRef = useRef<boolean>(true);
  const isAdminRef = useRef<boolean>(isAdmin);
  isAdminRef.current = isAdmin;
  const [initError, setInitError] = useState<string | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  const [activeSheetId, setActiveSheetId] = useState<string>("");
  const [permissionAlert, setPermissionAlert] = useState<string | null>(null);
  const alertTimeoutRef = useRef<any>(null);

  const activeSheetIdRef = useRef<string>("");
  activeSheetIdRef.current = activeSheetId;

  const effectivePermissionsRef = useRef<Record<string, any>>(effectivePermissions);
  effectivePermissionsRef.current = effectivePermissions;

  const instanceIdRef = useRef<number>(0);
  if (instanceIdRef.current === 0) {
    instanceIdRef.current = ++globalCanvasInstanceCount;
  }
  const instanceId = instanceIdRef.current;

  const onEventLoggedRef = useRef(onEventLogged);
  onEventLoggedRef.current = onEventLogged;

  const onCellSelectedRef = useRef(onCellSelected);
  onCellSelectedRef.current = onCellSelected;

  const onEngineReadyRef = useRef(onEngineReady);
  onEngineReadyRef.current = onEngineReady;

  const captureEventsRef = useRef(captureEvents);
  captureEventsRef.current = captureEvents;

  useEffect(() => {
    if (workbookData?.sheets) {
      const firstSheetId = workbookData.sheetOrder?.[0] || Object.keys(workbookData.sheets)[0] || "";
      if (firstSheetId && activeSheetId !== firstSheetId) {
        setActiveSheetId(firstSheetId);
      }
    }
  }, [workbookData]);

  const triggerPermissionAlert = (msg: string) => {
    setPermissionAlert(msg);
    if (alertTimeoutRef.current) clearTimeout(alertTimeoutRef.current);
    alertTimeoutRef.current = setTimeout(() => {
      setPermissionAlert(null);
    }, 4000);
  };

  const permsSignature = JSON.stringify(effectivePermissions || {});

  useEffect(() => {
    if (!containerRef.current || !workbookData || isLoading) {
      return;
    }

    const targetWorkbookId = workbookData.id || workbookData.unitId || "default_unit";
    const currentSignature = `${targetWorkbookId}_${permsSignature}`;

    if (univerRef.current && loadedWorkbookIdRef.current === currentSignature) {
      return;
    }

    if (univerRef.current) {
      try {
        univerRef.current.dispose();
      } catch (e) {
        console.warn("[UNIVER DEBUG] Univer previous instance dispose notice:", e);
      }
      univerRef.current = null;
      loadedWorkbookIdRef.current = null;
    }

    // Always clear the container DOM before mounting a new Univer instance
    if (containerRef.current) {
      containerRef.current.innerHTML = "";
    }

    isInitializingRef.current = true;
    setIsMounted(false);
    setInitError(null);

    // Intercept transient getBoundingClientRect / _calcCellPositionByCell errors during canvas detach/attach
    const handleUniverInternalError = (event: ErrorEvent) => {
      const msg = event?.error?.message || event?.message || "";
      if (
        msg.includes("getBoundingClientRect") ||
        msg.includes("_calcCellPositionByCell") ||
        msg.includes("reading 'getBoundingClientRect'")
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("error", handleUniverInternalError);

    try {
      // 1. Initialize Univer core with merged locales
      const univer = new Univer({
        theme: defaultTheme,
        locale: LocaleType.EN_US,
        locales: {
          [LocaleType.EN_US]: Tools.deepMerge(
            DesignEnUS,
            UIEnUS,
            DocsUIEnUS,
            SheetsEnUS,
            SheetsUIEnUS,
            SheetsFormulaEnUS
          ),
        },
      });

      // 2. Register core plugins
      univer.registerPlugin(UniverRenderEnginePlugin);
      univer.registerPlugin(UniverUIPlugin, {
        container: containerRef.current,
        header: true,
        toolbar: true,
        footer: true,
      });
      univer.registerPlugin(UniverDocsPlugin, {
        hasScroll: false,
      });
      univer.registerPlugin(UniverDocsUIPlugin);
      univer.registerPlugin(UniverSheetsPlugin);
      univer.registerPlugin(UniverSheetsUIPlugin);
      univer.registerPlugin(UniverSheetsFormulaPlugin);
      univer.registerPlugin(UniverFormulaEnginePlugin);

      // 3. Prepare styled workbook directly with column & cell permission distinctions
      const hasPermissions = !isAdminRef.current && effectivePermissionsRef.current && Object.keys(effectivePermissionsRef.current).length > 0;
      const styledWorkbookData = hasPermissions
        ? applyPermissionStylingToWorkbook(workbookData, effectivePermissionsRef.current, isAdminRef.current)
        : workbookData;

      // 4. Sanitize all workbook formulas to prevent circular reference loops
      const cleanWorkbookData = sanitizeWorkbookFormulas(styledWorkbookData);

      // 5. Create active unit workbook directly from Database IWorkbookData
      const workbook = univer.createUnit(
        UniverInstanceType.UNIVER_SHEET,
        cleanWorkbookData
      );

      univerRef.current = univer;
      loadedWorkbookIdRef.current = currentSignature;

      // Ensure hidden columns are marked hd: 1 and w: 0 in runtime ColumnManager
      if (workbook && hasPermissions && !isAdminRef.current) {
        try {
          const sheets = (workbook as any).getWorksheets?.();
          const sheetList: Array<[string, any]> = [];
          if (sheets instanceof Map) {
            sheets.forEach((ws: any, sId: string) => sheetList.push([sId, ws]));
          } else if (sheets && typeof sheets === "object") {
            Object.entries<any>(sheets).forEach(([sId, ws]) => sheetList.push([sId, ws]));
          }

          for (const [sId, ws] of sheetList) {
            const colManager = ws.getColumnManager?.();
            const sheetPerms = effectivePermissionsRef.current[sId] || Object.values(effectivePermissionsRef.current)[0];
            if (colManager && sheetPerms) {
              const maxCols = ws.getColumnCount?.() || 50;
              for (let c = 0; c < maxCols; c++) {
                const access = getColumnAccess(sheetPerms, c);
                if (access === "HIDDEN") {
                  const colObj = colManager.getColumnOrCreate?.(c);
                  if (colObj) {
                    colObj.hd = 1;
                    colObj.w = 0;
                  }
                }
              }
            }
          }
        } catch (e) {
          console.warn("[UNIVER] ColumnManager hidden column collapse notice:", e);
        }
      }

      // 4. Access CommandService & Hook Event listeners
      const injector = (univer as any).__getInjector?.();
      const commandService = injector?.get(ICommandService);
      const selectionsService = injector?.get(SheetsSelectionsService);

      let beforeCommandDisposable: any = null;
      let commandDisposable: any = null;

      if (commandService) {
        // Intercept user manual edits before they are executed in memory or UI
        beforeCommandDisposable = commandService.beforeCommandExecuted((commandInfo: any, options: any) => {
          if (isInitializingRef.current) return;

          // UNIVERSAL CIRCULAR REFERENCE GUARD:
          // Intercept any formula modification (by Admin or Employee) to prevent self-referencing loops
          if (commandInfo?.params) {
            const p = commandInfo.params;
            if (p.value && typeof p.value === "object" && p.value.f) {
              const r = p.range?.startRow ?? 0;
              const c = p.range?.startColumn ?? 0;
              p.value.f = sanitizeCircularFormula(p.value.f, r, c);
            }
            if (p.cellValue && typeof p.cellValue === "object") {
              for (const rStr of Object.keys(p.cellValue)) {
                const r = parseInt(rStr, 10);
                const rowObj = p.cellValue[rStr];
                if (rowObj && typeof rowObj === "object") {
                  for (const cStr of Object.keys(rowObj)) {
                    const c = parseInt(cStr, 10);
                    const cell = rowObj[cStr];
                    if (cell && cell.f) {
                      cell.f = sanitizeCircularFormula(cell.f, r, c);
                    }
                  }
                }
              }
            }
          }

          if (isAdminRef.current) return;

          const cmdId = commandInfo?.id || "";

          // 1. Check if this execution is from an automated script, AppScript, remote sync, multi-fill, or internal formula calculation
          const isScriptOrAutomation =
            Boolean(options?.fromAutomation) ||
            Boolean(options?.fromScript) ||
            Boolean(options?.isAutomation) ||
            Boolean(options?.fromCollab) ||
            Boolean(options?.fromRemote) ||
            Boolean(options?.onlyLocal) ||
            Boolean(options?.isFormula) ||
            Boolean(options?.fromMultiFill) ||
            Boolean(commandInfo?.params?.isAutomation) ||
            Boolean(commandInfo?.params?.isFormula) ||
            Boolean(isSystemExecutingRef?.current);

          // If this is an automated script or formula calculation, bypass read-only restriction
          if (isScriptOrAutomation) return;

          // 2. Internal engine mutations (sheet.mutation.*) or formula engine events (formula.*) are not direct user manual edits
          if (cmdId.startsWith("formula.") || cmdId.startsWith("sheet.mutation.")) return;

          // 3. Only intercept direct user UI commands that modify cell data, values, or styling
          const isUserDirectEditCommand =
            cmdId.startsWith("sheet.command.") &&
            !cmdId.includes("scroll") &&
            !cmdId.includes("selection") &&
            !cmdId.includes("formula") &&
            !cmdId.includes("calculate") &&
            (
              cmdId.includes("set-range-values") ||
              cmdId.includes("clear-selection") ||
              cmdId.includes("auto-clear-content") ||
              cmdId.includes("set-range-style") ||
              cmdId.includes("set-style") ||
              cmdId.includes("set-bold") ||
              cmdId.includes("set-italic") ||
              cmdId.includes("set-underline") ||
              cmdId.includes("set-stroke") ||
              cmdId.includes("set-font") ||
              cmdId.includes("set-background-color") ||
              cmdId.includes("set-text-color") ||
              cmdId.includes("set-border") ||
              cmdId.includes("paste") ||
              cmdId.includes("auto-fill") ||
              cmdId.includes("refill") ||
              cmdId.includes("move-range") ||
              cmdId.includes("insert-row") ||
              cmdId.includes("remove-row") ||
              cmdId.includes("insert-col") ||
              cmdId.includes("remove-col")
            );

          if (!isUserDirectEditCommand) return;

          const params = commandInfo.params || {};
          const { sheetId, cells } = extractCellsFromCommandParams(params, selectionsService);
          const targetSheetId = sheetId || activeSheetIdRef.current;

          const sheetPerms = effectivePermissionsRef.current?.[targetSheetId];
          if (!sheetPerms) return;

          // Validate all affected cells for direct user manual edits
          for (const { row, col } of cells) {
            const access = checkCellAccess(sheetPerms, row, col);
            if (access !== "EDIT") {
              const colLetter = getColumnLetter(col);
              const message = `Column ${colLetter} is Read-Only (VIEW ONLY). You only have permission to edit columns marked with ✏️.`;
              triggerPermissionAlert(message);
              throw new Error(`PERMISSION_DENIED: Column ${colLetter}, Row ${row + 1} is read-only.`);
            }
          }
        });

        commandDisposable = commandService.onCommandExecuted((commandInfo: any, options?: any) => {
          if (isInitializingRef.current) return;

          const cmdId = commandInfo.id || "";
          const isMutation = isPersistentMutationCommand(cmdId);

          // If user is employee/non-admin, filter out mutations that touch read-only cells to avoid 403 errors
          if (!isAdminRef.current && effectivePermissionsRef.current && Object.keys(effectivePermissionsRef.current).length > 0) {
            const { sheetId, cells } = extractCellsFromCommandParams(commandInfo.params, selectionsService);
            const targetSheetId = sheetId || activeSheetIdRef.current || "";
            const sheetPerms =
              effectivePermissionsRef.current[targetSheetId] ||
              (targetSheetId ? effectivePermissionsRef.current[targetSheetId] : null) ||
              Object.values(effectivePermissionsRef.current)[0];

            if (sheetPerms && cells.length > 0) {
              const touchesReadOnly = cells.some(({ row, col }) => checkCellAccess(sheetPerms, row, col) !== "EDIT");
              if (touchesReadOnly) {
                // Drop mutation locally; do not emit or queue for server persistence
                return;
              }
            }
          }

          const sanitizedPayload = serializeMutationPayload(cmdId, commandInfo.params, workbook, selectionsService);

          // Ensure any formula serialized for persistence is sanitized against circular reference loops
          if (sanitizedPayload?.cellValue && typeof sanitizedPayload.cellValue === "object") {
            for (const rStr of Object.keys(sanitizedPayload.cellValue)) {
              const r = parseInt(rStr, 10);
              const rowObj = sanitizedPayload.cellValue[rStr];
              if (rowObj && typeof rowObj === "object") {
                for (const cStr of Object.keys(rowObj)) {
                  const c = parseInt(cStr, 10);
                  const cell = rowObj[cStr];
                  if (cell && cell.f) {
                    cell.f = sanitizeCircularFormula(cell.f, r, c);
                  }
                }
              }
            }
          }

          if (captureEventsRef.current && onEventLoggedRef.current) {
            onEventLoggedRef.current({
              id: Math.random().toString(36).substring(2, 9),
              timestamp: new Date().toLocaleTimeString(),
              type: isMutation ? "MUTATION_EXECUTED" : "COMMAND_EXECUTED",
              commandId: cmdId,
              payload: sanitizedPayload,
            });
          }
        });
      }

      let activeSheetSub: any = null;
      let selectionSub: any = null;

      if (selectionsService) {
        try {
          selectionSub = (selectionsService as any).selectionMoveEnd$?.subscribe((selections: any) => {
            const last = selections?.[0]?.range;
            if (last) {
              const r = last.startRow ?? 0;
              const c = last.startColumn ?? 0;
              const colLetter = getColumnLetter(c);
              const cellRef = `${colLetter}${r + 1}`;
              const sId = activeSheetIdRef.current || Object.keys(workbookData?.sheets || {})[0] || "sheet-1";
              if (onCellSelectedRef.current) {
                onCellSelectedRef.current(sId, r, c, cellRef, selections);
              }
            }
          });
        } catch (e) {
          console.warn("Selection listener attach warning:", e);
        }
      }

      if (workbook) {
        activeSheetSub = (workbook as any).activeSheet$?.subscribe((sheetId: string) => {
          if (sheetId) setActiveSheetId(sheetId);
          if (isInitializingRef.current) return;
          if (captureEventsRef.current && onEventLoggedRef.current) {
            onEventLoggedRef.current({
              id: Math.random().toString(36).substring(2, 9),
              timestamp: new Date().toLocaleTimeString(),
              type: "ACTIVE_SHEET_CHANGED",
              payload: { sheetId },
            });
          }
        });
      }

      setTimeout(() => {
        isInitializingRef.current = false;
        setIsMounted(true);
      }, 100);

      if (onEngineReadyRef.current) {
        onEngineReadyRef.current({ univer, workbook, commandService, selectionsService });
      }

      return () => {
        window.removeEventListener("error", handleUniverInternalError);
        if (beforeCommandDisposable?.dispose) beforeCommandDisposable.dispose();
        if (commandDisposable?.dispose) commandDisposable.dispose();
        if (activeSheetSub?.unsubscribe) activeSheetSub.unsubscribe();
        if (selectionSub?.unsubscribe) selectionSub.unsubscribe();

        if (univerRef.current) {
          try {
            univerRef.current.dispose();
          } catch (e) {
            console.warn("[UNIVER DEBUG] Univer dispose notice:", e);
          }
          univerRef.current = null;
          loadedWorkbookIdRef.current = null;
        }

        if (containerRef.current) {
          containerRef.current.innerHTML = "";
        }
      };
    } catch (err: any) {
      console.error("[UNIVER DEBUG] Univer Engine initialization error:", err);
      setInitError(err.message || String(err));
    }
  }, [workbookData?.id, isLoading, instanceId, permsSignature]);

  if (isLoading || (!workbookData && !loadError)) {
    return (
      <div
        className="relative w-full bg-slate-950 rounded-xl overflow-hidden border border-slate-800 flex flex-col items-center justify-center gap-3"
        style={{ height }}
      >
        <div className="h-8 w-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
        <div className="text-center">
          <p className="text-sm font-bold text-white flex items-center justify-center gap-2">
            <Database className="h-4 w-4 text-emerald-400" />
            Loading workbook from database...
          </p>
          <p className="text-xs text-slate-400 mt-1 font-mono">
            Retrieving reconstructed snapshot & operations from PostgreSQL
          </p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        className="relative w-full bg-rose-950/30 rounded-xl overflow-hidden border border-rose-800 p-8 flex flex-col items-center justify-center text-center gap-3"
        style={{ height }}
      >
        <AlertTriangle className="h-10 w-10 text-rose-400" />
        <h3 className="text-base font-bold text-rose-200">Failed to load workbook from database</h3>
        <p className="text-xs text-rose-300 font-mono max-w-md bg-rose-950/80 p-2.5 rounded-lg border border-rose-800">
          {loadError}
        </p>
        {onRetry && (
          <button
            onClick={onRetry}
            className="mt-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry Loading from PostgreSQL</span>
          </button>
        )}
      </div>
    );
  }

  if (initError) {
    return (
      <div
        className="p-6 bg-rose-950/40 border border-rose-800 rounded-xl text-rose-200 text-xs flex flex-col justify-center"
        style={{ height }}
      >
        <h3 className="font-bold text-sm mb-1 text-rose-300">Univer Engine Initialization Error</h3>
        <p className="font-mono">{initError}</p>
      </div>
    );
  }

  return (
    <div className="relative w-full flex flex-col bg-slate-900 border border-slate-800 shadow-inner" style={{ height }}>
      {/* Permission Alert Floating Toast */}
      {permissionAlert && (
        <div
          data-testid="permission-alert-toast"
          className="absolute top-10 left-1/2 -translate-x-1/2 z-50 bg-rose-950/95 text-rose-200 border-2 border-rose-600 px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-3 text-xs font-semibold backdrop-blur-md animate-bounce"
        >
          <ShieldAlert className="h-5 w-5 text-rose-400 shrink-0" />
          <span>{permissionAlert}</span>
          <button
            onClick={() => setPermissionAlert(null)}
            className="text-rose-400 hover:text-white p-0.5 rounded-md hover:bg-rose-900/50"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Univer Canvas Mount Point */}
      <div className="flex-1 w-full relative overflow-hidden bg-slate-100">
        <div ref={containerRef} className="w-full h-full" />
        {!isMounted && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80 backdrop-blur-xs">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <div className="h-4 w-4 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
              Mounting Univer Canvas with PostgreSQL State...
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
