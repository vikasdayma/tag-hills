"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  FileSpreadsheet,
  Save,
  Download,
  Database,
  Check,
  RefreshCw,
  AlertCircle,
  Clock,
  Sparkles,
  ExternalLink,
  Edit2,
  Layers,
  Upload,
  X,
  MessageSquare,
  MessageSquarePlus,
  Zap,
  Search,
  StickyNote,
  Trash2,
  BookOpen,
} from "lucide-react";

import { UniverCanvas, LiveEventLog } from "@/components/dev-inspector/univer-canvas";
import { GuidebookModal } from "@/components/workbook/guidebook-modal";
import { univerAdapter } from "@/lib/persistence/adapters/univer-adapter";
import { IWorkbookData } from "@/lib/persistence/types";
import { deepSanitizeJson } from "@/lib/persistence/serialization/mutation-serializer";
import { AccountDropdown } from "@/components/layout/account-dropdown";
import { CellCommentsDrawer, CellCommentItem } from "@/components/workbook/cell-comments-drawer";
import { CellCommentPopover } from "@/components/workbook/cell-comment-popover";
import { CellNoteModal } from "@/components/workbook/cell-note-modal";
import { getWorkbookFromClientCache, saveWorkbookToClientCache } from "@/lib/persistence/cache/client-cache";
import { colToNum, numToCol, sanitizeCircularFormula, sanitizeWorkbookFormulas } from "@/lib/formula-utils";

export interface CellNoteItem {
  id: string;
  sheetId: string;
  row: number;
  col: number;
  cellRef: string;
  content: string;
  createdBy?: string;
  authorName?: string;
  createdAt: string;
  updatedAt: string;
}
import { WorkbookAutomationsDrawer } from "@/components/workbook/workbook-automations-drawer";
import { SpreadsheetFindWidget } from "@/components/workbook/spreadsheet-find-widget";
import {
  executePriceListUpdate,
  executeModelCount,
  executeDuplicateModelCheck,
  executeModelChartUpdate,
  cleanHeaderName,
} from "@/lib/persistence/automations/workbook-automations";

function adjustFormulaReferences(formula: string, dRow: number, dCol: number): string {
  if (!formula || typeof formula !== "string" || !formula.startsWith("=")) return formula;
  if (formula.includes("#REF!") || formula.includes("#NAME?") || formula.includes("=SUM(:)")) return formula;

  // Protect literal strings in formula e.g. "Total" or "USD"
  const strings: string[] = [];
  const masked = formula.replace(/"([^"]*)"/g, (m) => {
    strings.push(m);
    return `__STR_${strings.length - 1}__`;
  });

  // Cell reference regex: matches A1, $A$1, AA10, etc.
  // Lookbehind ensures we don't match parts of alphanumeric identifiers
  // Lookahead ensures we don't match function names e.g. SUM( or MAX(
  const cellRefRegex = /(?<![A-Za-z0-9_])(\$?)([A-Za-z]{1,3})(\$?)([0-9]{1,7})(?!\w|\()/g;

  let hasRefError = false;
  const adjusted = masked.replace(cellRefRegex, (_match, colAbs, colStr, rowAbs, rowStr) => {
    let colIndex = colToNum(colStr.toUpperCase());
    let rowIndex = parseInt(rowStr, 10);

    if (!colAbs && dCol !== 0) colIndex = colIndex + dCol;
    if (!rowAbs && dRow !== 0) rowIndex = rowIndex + dRow;

    // Out-of-bounds protection: column < 0 (left of A) or row < 1 (above 1)
    if (colIndex < 0 || rowIndex < 1) {
      hasRefError = true;
      return "#REF!";
    }

    const finalCol = colAbs ? `$${colStr.toUpperCase()}` : numToCol(colIndex);
    const finalRow = rowAbs ? `$${rowStr}` : String(rowIndex);
    return finalCol + finalRow;
  });

  if (hasRefError) return "#REF!";
  return adjusted.replace(/__STR_(\d+)__/g, (_, idx) => strings[parseInt(idx, 10)]);
}

/**
 * Smart row-by-row formula generator with circular reference prevention.
 * Adapts multi-row range inputs (like =SUM(A1:B4)) into row-level formulations (=SUM(A1:B1), =SUM(A2:B2), etc.)
 * and automatically prevents self-referencing loops (e.g. in K6, =SUM(J6:L6) excludes K6 to sum J6,L6).
 */
function buildSmartRowFormula(
  inputFormula: string,
  targetRow1Based: number,
  targetColIndex: number,
  anchorRow1Based: number
): string {
  if (!inputFormula || typeof inputFormula !== "string") return inputFormula;
  let formula = inputFormula.trim();
  if (!formula.startsWith("=")) formula = `=${formula}`;
  if (formula.includes("#REF!") || formula.includes("#NAME?") || formula.includes("=SUM(:)")) return formula;

  // Protect literal strings in formula e.g. "Total" or "USD"
  const strings: string[] = [];
  const masked = formula.replace(/"([^"]*)"/g, (m) => {
    strings.push(m);
    return `__STR_${strings.length - 1}__`;
  });

  // 1. Detect range patterns like SUM(A1:B4) or SUM(J6:L6)
  const rangeRegex = /([A-Za-z]{1,3})([0-9]{1,7}):([A-Za-z]{1,3})([0-9]{1,7})/g;

  let transformed = masked.replace(rangeRegex, (_match, startColStr, startRowStr, endColStr, endRowStr) => {
    const c1 = colToNum(startColStr.toUpperCase());
    const r1 = parseInt(startRowStr, 10);
    const c2 = colToNum(endColStr.toUpperCase());
    const r2 = parseInt(endRowStr, 10);

    const minCol = Math.min(c1, c2);
    const maxCol = Math.max(c1, c2);
    const minRow = Math.min(r1, r2);
    const maxRow = Math.max(r1, r2);

    // If this was a multi-row range (e.g. A1:B4) entered across a selection,
    // adapt the range to be ROW-BY-ROW for targetRow1Based!
    const isMultiRowBlock = minRow !== maxRow;
    const curRow = isMultiRowBlock
      ? targetRow1Based
      : (targetRow1Based - anchorRow1Based + minRow);

    // CIRCULAR REFERENCE GUARD:
    // Does the range include the target cell (targetRow, targetColIndex)?
    if (curRow === targetRow1Based && targetColIndex >= minCol && targetColIndex <= maxCol) {
      // Target cell is INSIDE the range!
      // Example: target is K6 (col 10), range is J6:L6 (cols 9..11).
      // Exclude targetColIndex so it NEVER loops on itself!
      const leftCols: string[] = [];
      const rightCols: string[] = [];
      for (let c = minCol; c <= maxCol; c++) {
        if (c < targetColIndex) {
          leftCols.push(`${numToCol(c)}${curRow}`);
        } else if (c > targetColIndex) {
          rightCols.push(`${numToCol(c)}${curRow}`);
        }
      }

      const parts: string[] = [];
      if (leftCols.length === 1) parts.push(leftCols[0]);
      else if (leftCols.length > 1) parts.push(`${leftCols[0]}:${leftCols[leftCols.length - 1]}`);

      if (rightCols.length === 1) parts.push(rightCols[0]);
      else if (rightCols.length > 1) parts.push(`${rightCols[0]}:${rightCols[rightCols.length - 1]}`);

      if (parts.length === 0) return `${numToCol(Math.max(0, targetColIndex - 1))}${curRow}`;
      return parts.join(",");
    }

    return `${numToCol(minCol)}${curRow}:${numToCol(maxCol)}${curRow}`;
  });

  // 2. Adjust any individual cell references (e.g. A1+B4 -> A1+B1, A2+B2)
  const singleRefRegex = /(?<![A-Za-z0-9_:!$])(\$?)([A-Za-z]{1,3})(\$?)([0-9]{1,7})(?!\w|\(|:)/g;
  transformed = transformed.replace(singleRefRegex, (_match, colAbs, colStr, rowAbs, rowStr) => {
    const colIndex = colToNum(colStr.toUpperCase());
    const rowIndex = parseInt(rowStr, 10);
    const dRow = targetRow1Based - anchorRow1Based;

    let finalCol = colStr.toUpperCase();
    let finalRow = rowIndex;

    if (!rowAbs) {
      finalRow = rowIndex + dRow;
    }

    // Circular reference check for single cell reference: e.g. entering =K6 in K6
    if (finalRow === targetRow1Based && colIndex === targetColIndex) {
      finalCol = numToCol(Math.max(0, targetColIndex - 1));
    }

    return `${colAbs ? '$' : ''}${finalCol}${rowAbs ? '$' : ''}${finalRow}`;
  });

  return transformed.replace(/__STR_(\d+)__/g, (_, idx) => strings[parseInt(idx, 10)]);
}

function checkCellAccessLocal(sheetPerms: any, row: number, col: number): "VIEW" | "EDIT" | "HIDDEN" {
  if (!sheetPerms) return "EDIT";
  const cellKey = `${row},${col}`;
  if (sheetPerms.cells && sheetPerms.cells[cellKey] !== undefined) {
    return sheetPerms.cells[cellKey];
  }
  const colVal = sheetPerms.columns
    ? (sheetPerms.columns[col] ?? sheetPerms.columns[String(col)] ?? sheetPerms.defaultAccess ?? "EDIT")
    : (sheetPerms.defaultAccess || "EDIT");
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

export default function WorkbookEditorPage() {
  const routeParams = useParams();
  const id = (routeParams?.id || "") as string;
  const router = useRouter();

  const [workbook, setWorkbook] = useState<any>(null);
  const [workbookData, setWorkbookData] = useState<IWorkbookData | null>(null);
  const isTargetAutomationWorkbook =
    Boolean(workbook?.name?.toLowerCase().includes("copy of product & po master sheet")) ||
    id === "e2aed694-6b0c-4051-9735-73b6439d8dfe";
  const [effectivePermissions, setEffectivePermissions] = useState<Record<string, any>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Title Editing State
  const [title, setTitle] = useState<string>("Untitled spreadsheet");
  const [isEditingTitle, setIsEditingTitle] = useState<boolean>(false);
  const [isSavingTitle, setIsSavingTitle] = useState<boolean>(false);

  // Autosave & Persistence State
  const [autosaveStatus, setAutosaveStatus] = useState<"saved" | "saving" | "idle" | "error">("saved");
  const [liveInstances, setLiveInstances] = useState<any>(null);
  const [isSavingSnapshot, setIsSavingSnapshot] = useState<boolean>(false);
  const [snapshotSuccessMsg, setSnapshotSuccessMsg] = useState<string | null>(null);
  const currentVersionRef = useRef<number>(1);
  const opQueueRef = useRef<Array<{ commandId: string; payload: any; isAutomation?: boolean; isFormula?: boolean }>>([]);
  const isFlushingRef = useRef<boolean>(false);
  const flushTimerRef = useRef<any>(null);
  const retryTimerRef = useRef<any>(null);
  const retryCountRef = useRef<number>(0);
  const clientIdRef = useRef<string>(Math.random().toString(36).substring(2, 9));
  const isRemoteMutationRef = useRef<boolean>(false);

  // Import & Export State in Studio
  const [showImportModal, setShowImportModal] = useState<boolean>(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);

  // Cell Comments & Notes State
  const [comments, setComments] = useState<CellCommentItem[]>([]);
  const [isCommentsDrawerOpen, setIsCommentsDrawerOpen] = useState<boolean>(false);
  const [isCommentPopoverOpen, setIsCommentPopoverOpen] = useState<boolean>(false);
  const [notes, setNotes] = useState<CellNoteItem[]>([]);
  const [isNoteModalOpen, setIsNoteModalOpen] = useState<boolean>(false);
  const [dismissedNoteRef, setDismissedNoteRef] = useState<string | null>(null);
  const [isAutomationsDrawerOpen, setIsAutomationsDrawerOpen] = useState<boolean>(false);
  const [isGuidebookOpen, setIsGuidebookOpen] = useState<boolean>(false);
  const isAutomatingRef = useRef<boolean>(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isFindOpen, setIsFindOpen] = useState<boolean>(false);
  const [currentSelections, setCurrentSelections] = useState<any[]>([]);
  const [multiCellCount, setMultiCellCount] = useState<number>(0);
  const [quickFormulaInput, setQuickFormulaInput] = useState<string>("");
  const [quickFillSuccess, setQuickFillSuccess] = useState<string | null>(null);
  const [permissionWarning, setPermissionWarning] = useState<string | null>(null);
  const effectivePermissionsRef = useRef(effectivePermissions);
  effectivePermissionsRef.current = effectivePermissions;

  const [activeCellCoord, setActiveCellCoord] = useState<{
    sheetId: string;
    row: number;
    column: number;
    cellRef: string;
  }>({
    sheetId: "sheet-1",
    row: 0,
    column: 0,
    cellRef: "A1",
  });

  // Multi-cell formula and value fill engine
  const fillSelection = useCallback(
    (direction: "DOWN" | "RIGHT" | "ALL", explicitFormulaOrValue?: string) => {
      if (!liveInstances?.commandService || !liveInstances?.workbook || !liveInstances?.selectionsService) return;

      const selectionsService = liveInstances.selectionsService;
      const selections = selectionsService.getCurrentSelections?.();
      if (!selections || selections.length === 0) return;

      const currentSheet = liveInstances.workbook.getActiveSheet?.();
      if (!currentSheet) return;
      const subUnitId = currentSheet.getSheetId();

      const targetSheetPerms = effectivePermissionsRef.current?.[subUnitId];

      const matrix: Record<string, Record<string, any>> = {};
      let totalCellsUpdated = 0;

      for (const sel of selections) {
        const range = sel.range || sel;
        if (!range) continue;
        const startRow = range.startRow ?? 0;
        const endRow = range.endRow ?? startRow;
        const startCol = range.startColumn ?? 0;
        const endCol = range.endColumn ?? startCol;

        // Check permissions for all target cells in selection (employees only, admins bypass)
        const isAdminUser = currentUser?.systemRole === "ADMIN";
        if (!isAdminUser && targetSheetPerms) {
          for (let r = startRow; r <= endRow; r++) {
            for (let c = startCol; c <= endCol; c++) {
              const access = checkCellAccessLocal(targetSheetPerms, r, c);
              if (access !== "EDIT") {
                const colLetter = String.fromCharCode(65 + (c % 26));
                setPermissionWarning(`Cannot fill: Column ${colLetter} is Read-Only (VIEW ONLY).`);
                setTimeout(() => setPermissionWarning(null), 3000);
                return;
              }
            }
          }
        }

        if (direction === "DOWN") {
          for (let c = startCol; c <= endCol; c++) {
            const topCell = currentSheet.getCellRaw?.(startRow, c) || currentSheet.getCell?.(startRow, c);
            // Skip propagating corrupted #REF! or #NAME? errors
            if (
              topCell?.v === "#REF!" ||
              topCell?.v === "#NAME?" ||
              (typeof topCell?.f === "string" &&
                (topCell.f.includes("#REF!") ||
                  topCell.f.includes("=SUM(:)") ||
                  topCell.f.includes("#NAME?")))
            ) {
              continue;
            }

            const isExplicitFormula = explicitFormulaOrValue !== undefined && explicitFormulaOrValue.trim().startsWith("=");
            const formula = isExplicitFormula
              ? explicitFormulaOrValue.trim()
              : (topCell?.f ? (topCell.f.startsWith("=") ? topCell.f : `=${topCell.f}`) : null);
            const rawVal = explicitFormulaOrValue !== undefined ? explicitFormulaOrValue : topCell?.v;

            for (let r = startRow + 1; r <= endRow; r++) {
              if (!matrix[r]) matrix[r] = {};
              if (formula) {
                const adjustedF = buildSmartRowFormula(formula, r + 1, c, startRow + 1);
                if (adjustedF === "#REF!") {
                  matrix[r][c] = { v: "#REF!", f: null };
                } else {
                  matrix[r][c] = { f: adjustedF, v: null };
                }
              } else {
                const numVal = rawVal !== undefined && rawVal !== "" && typeof rawVal !== "boolean" && !isNaN(Number(rawVal)) ? Number(rawVal) : rawVal;
                matrix[r][c] = { v: numVal !== undefined ? numVal : "", f: null };
              }
              if (topCell?.s && !formula) {
                matrix[r][c].s = topCell.s;
              }
              totalCellsUpdated++;
            }
          }
        } else if (direction === "RIGHT") {
          for (let r = startRow; r <= endRow; r++) {
            const leftCell = currentSheet.getCellRaw?.(r, startCol) || currentSheet.getCell?.(r, startCol);
            // Skip propagating corrupted #REF! or #NAME? errors
            if (
              leftCell?.v === "#REF!" ||
              leftCell?.v === "#NAME?" ||
              (typeof leftCell?.f === "string" &&
                (leftCell.f.includes("#REF!") ||
                  leftCell.f.includes("=SUM(:)") ||
                  leftCell.f.includes("#NAME?")))
            ) {
              continue;
            }

            const isExplicitFormula = explicitFormulaOrValue !== undefined && explicitFormulaOrValue.trim().startsWith("=");
            const formula = isExplicitFormula
              ? explicitFormulaOrValue.trim()
              : (leftCell?.f ? (leftCell.f.startsWith("=") ? leftCell.f : `=${leftCell.f}`) : null);
            const rawVal = explicitFormulaOrValue !== undefined ? explicitFormulaOrValue : leftCell?.v;

            for (let c = startCol + 1; c <= endCol; c++) {
              if (!matrix[r]) matrix[r] = {};
              const dCol = c - startCol;
              if (formula) {
                const adjustedF = adjustFormulaReferences(formula, 0, dCol);
                const smartF = buildSmartRowFormula(adjustedF, r + 1, c, r + 1);
                if (smartF === "#REF!") {
                  matrix[r][c] = { v: "#REF!", f: null };
                } else {
                  matrix[r][c] = { f: smartF, v: null };
                }
              } else {
                const numVal = rawVal !== undefined && rawVal !== "" && typeof rawVal !== "boolean" && !isNaN(Number(rawVal)) ? Number(rawVal) : rawVal;
                matrix[r][c] = { v: numVal !== undefined ? numVal : "", f: null };
              }
              if (leftCell?.s && !formula) {
                matrix[r][c].s = leftCell.s;
              }
              totalCellsUpdated++;
            }
          }
        } else if (direction === "ALL") {
          const primary = sel.primary || { actualRow: startRow, actualColumn: startCol };
          const anchorRow = primary.actualRow ?? startRow;
          const anchorCol = primary.actualColumn ?? startCol;

          const anchorCell = currentSheet.getCellRaw?.(anchorRow, anchorCol) || currentSheet.getCell?.(anchorRow, anchorCol);
          const isExplicit = explicitFormulaOrValue !== undefined;

          // Skip propagating errors if not an explicit new input
          if (
            !isExplicit &&
            (anchorCell?.v === "#REF!" ||
              anchorCell?.v === "#NAME?" ||
              (typeof anchorCell?.f === "string" &&
                (anchorCell.f.includes("#REF!") ||
                  anchorCell.f.includes("=SUM(:)") ||
                  anchorCell.f.includes("#NAME?"))))
          ) {
            continue;
          }

          const isExplicitFormula = isExplicit && explicitFormulaOrValue.trim().startsWith("=");
          
          const formula = isExplicitFormula
            ? explicitFormulaOrValue.trim()
            : (!isExplicit && anchorCell?.f ? (anchorCell.f.startsWith("=") ? anchorCell.f : `=${anchorCell.f}`) : null);
          const rawVal = isExplicit ? explicitFormulaOrValue : anchorCell?.v;

          // Smart Target Column Detection:
          // If the user selected multiple columns (e.g. A..C) and provided an explicit formula,
          // identify the target result column so we NEVER overwrite the input data columns (A and B)!
          let targetCols: number[] = [];
          if (startCol === endCol) {
            targetCols = [startCol];
          } else if (isExplicitFormula && formula) {
            const referencedCols = new Set<number>();
            const colMatches = formula.match(/[A-Za-z]{1,3}(?=[0-9])/g) || [];
            for (const cm of colMatches) {
              const cNum = colToNum(cm.toUpperCase());
              if (cNum >= 0) referencedCols.add(cNum);
            }

            for (let c = startCol; c <= endCol; c++) {
              if (!referencedCols.has(c)) {
                targetCols.push(c);
              }
            }
            if (targetCols.length === 0) {
              targetCols = [endCol];
            }
          } else {
            for (let c = startCol; c <= endCol; c++) targetCols.push(c);
          }

          for (let r = startRow; r <= endRow; r++) {
            for (const c of targetCols) {
              if (r === anchorRow && c === anchorCol && !isExplicit) continue;
              if (!matrix[r]) matrix[r] = {};

              if (formula) {
                const adjustedF = buildSmartRowFormula(formula, r + 1, c, anchorRow + 1);
                if (adjustedF === "#REF!") {
                  matrix[r][c] = { v: "#REF!", f: null };
                } else {
                  matrix[r][c] = { f: adjustedF, v: null };
                }
              } else {
                const numVal = rawVal !== undefined && rawVal !== "" && typeof rawVal !== "boolean" && !isNaN(Number(rawVal)) ? Number(rawVal) : rawVal;
                matrix[r][c] = { v: numVal !== undefined ? numVal : "", f: null };
              }
              if (anchorCell?.s && !formula) {
                matrix[r][c].s = anchorCell.s;
              }
              totalCellsUpdated++;
            }
          }
        }
      }

      if (totalCellsUpdated > 0 && Object.keys(matrix).length > 0) {
        liveInstances.commandService.executeCommand(
          "sheet.command.set-range-values",
          {
            subUnitId,
            cellValue: matrix,
          },
          {
            isFormula: true,
            fromMultiFill: true,
          }
        );
        setQuickFillSuccess(`Applied across ${totalCellsUpdated} cells`);
        setTimeout(() => setQuickFillSuccess(null), 2500);
      }
    },
    [liveInstances, currentSelections, currentUser]
  );

  // 1-Click Clear Errors from Selected Range (#REF!, #NAME?, #VALUE!)
  const clearSelectionErrors = useCallback(() => {
    if (!liveInstances?.commandService || !liveInstances?.workbook) return;
    const currentSheet = liveInstances.workbook.getActiveSheet?.();
    if (!currentSheet) return;
    const subUnitId = currentSheet.getSheetId();
    const selections = currentSelections.length > 0 ? currentSelections : null;
    if (!selections || selections.length === 0) return;

    const matrix: Record<string, Record<string, any>> = {};
    let clearedCount = 0;

    for (const sel of selections) {
      const range = sel.range || sel;
      if (!range) continue;
      const startRow = range.startRow ?? 0;
      const endRow = range.endRow ?? startRow;
      const startCol = range.startColumn ?? 0;
      const endCol = range.endColumn ?? startCol;

      for (let r = startRow; r <= endRow; r++) {
        for (let c = startCol; c <= endCol; c++) {
          const cell = currentSheet.getCellRaw?.(r, c) || currentSheet.getCell?.(r, c);
          if (
            cell?.v === "#REF!" ||
            cell?.v === "#NAME?" ||
            cell?.v === "#VALUE!" ||
            (typeof cell?.f === "string" && (cell.f.includes("#REF!") || cell.f.includes("=SUM(:)")))
          ) {
            if (!matrix[r]) matrix[r] = {};
            matrix[r][c] = { v: "", f: null };
            clearedCount++;
          }
        }
      }
    }

    if (clearedCount > 0) {
      liveInstances.commandService.executeCommand(
        "sheet.command.set-range-values",
        {
          subUnitId,
          cellValue: matrix,
        },
        { fromMultiFill: true }
      );
      setQuickFillSuccess(`Cleared ${clearedCount} error cell(s)`);
      setTimeout(() => setQuickFillSuccess(null), 2500);
    } else {
      setQuickFillSuccess("No #REF! or #NAME? errors in selection");
      setTimeout(() => setQuickFillSuccess(null), 2000);
    }
  }, [liveInstances, currentSelections]);

  // Global Keyboard Shortcuts (Ctrl+F find, Ctrl+Enter multi-fill, Ctrl+D fill down, Ctrl+R fill right)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Find: Ctrl + F / Cmd + F
      if ((e.ctrlKey || e.metaKey) && (e.key === "f" || e.key === "F")) {
        e.preventDefault();
        setIsFindOpen(true);
        return;
      }

      // Multi-Cell Selection Fill: Ctrl + Enter / Cmd + Enter
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        const activeEl = document.activeElement as HTMLElement | null;
        let typedText: string | undefined = undefined;
        if (activeEl && (activeEl.isContentEditable || activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA")) {
          typedText = activeEl.innerText || (activeEl as HTMLInputElement).value;
          activeEl.blur();
        }
        setTimeout(() => {
          fillSelection("ALL", typedText);
        }, 50);
        return;
      }

      // Fill Down: Ctrl + D / Cmd + D
      if ((e.ctrlKey || e.metaKey) && (e.key === "d" || e.key === "D")) {
        e.preventDefault();
        fillSelection("DOWN");
        return;
      }

      // Fill Right: Ctrl + R / Cmd + R
      if ((e.ctrlKey || e.metaKey) && (e.key === "r" || e.key === "R")) {
        e.preventDefault();
        fillSelection("RIGHT");
        return;
      }

      // Add / Edit Note: Shift + F2 (Google Sheets standard)
      if (e.shiftKey && e.key === "F2") {
        e.preventDefault();
        setIsNoteModalOpen(true);
        return;
      }

      // Add Comment: Ctrl + Alt + M / Cmd + Option + M (Google Sheets standard)
      if ((e.ctrlKey || e.metaKey) && e.altKey && (e.key === "m" || e.key === "M")) {
        e.preventDefault();
        setIsCommentPopoverOpen(true);
        return;
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [fillSelection]);

  // Fetch comments from PostgreSQL
  const fetchComments = useCallback(async () => {
    if (!id) return;
    try {
      const res = await fetch(`/api/persistence/workbooks/${id}/comments`);
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setComments(json.data);
      }
    } catch (err) {
      console.warn("Failed to fetch comments:", err);
    }
  }, [id]);

  // Fetch static cell notes from PostgreSQL
  const fetchNotes = useCallback(async () => {
    if (!id) return;
    try {
      const res = await fetch(`/api/persistence/workbooks/${id}/notes`);
      const json = await res.json();
      if (json.success && Array.isArray(json.notes)) {
        setNotes(json.notes);
      }
    } catch (err) {
      console.warn("Failed to fetch notes:", err);
    }
  }, [id]);

  // Static Cell Note Creation & Update Handler
  const handleSaveNote = async (content: string) => {
    if (!id) return;
    try {
      const res = await fetch(`/api/persistence/workbooks/${id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sheetId: activeCellCoord.sheetId,
          row: activeCellCoord.row,
          col: activeCellCoord.column,
          cellRef: activeCellCoord.cellRef,
          content,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to save note");
      }
      await fetchNotes();
    } catch (err: any) {
      console.error("Failed to save note:", err);
      alert(err.message || "Failed to save note");
    }
  };

  // Static Cell Note Deletion Handler
  const handleDeleteNote = async () => {
    if (!id) return;
    try {
      const res = await fetch(`/api/persistence/workbooks/${id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sheetId: activeCellCoord.sheetId,
          row: activeCellCoord.row,
          col: activeCellCoord.column,
          cellRef: activeCellCoord.cellRef,
          content: "",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to delete note");
      }
      await fetchNotes();
    } catch (err: any) {
      console.error("Failed to delete note:", err);
      alert(err.message || "Failed to delete note");
    }
  };

  // Fetch current authenticated user
  const fetchCurrentUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me");
      const json = await res.json();
      if (json.user) setCurrentUser(json.user);
    } catch (e) {
      console.warn("Failed to fetch current user:", e);
    }
  }, []);

  // Cell Selection Callback from Univer Canvas (now tracking multi-cell selection)
  const handleCellSelected = useCallback(
    (sheetId: string, row: number, column: number, cellRef: string, selections?: any[]) => {
      setActiveCellCoord({ sheetId, row, column, cellRef });
      setDismissedNoteRef(null);
      if (Array.isArray(selections)) {
        setCurrentSelections(selections);
        let cellCount = 0;
        for (const sel of selections) {
          const range = sel.range || sel;
          if (range) {
            const rCount = (range.endRow ?? range.startRow ?? 0) - (range.startRow ?? 0) + 1;
            const cCount = (range.endColumn ?? range.startColumn ?? 0) - (range.startColumn ?? 0) + 1;
            cellCount += Math.max(1, rCount * cCount);
          }
        }
        setMultiCellCount(cellCount > 1 ? cellCount : 0);
      } else {
        setMultiCellCount(0);
      }
    },
    []
  );

  // Comment Creation Handler
  const handleCreateComment = async (content: string) => {
    if (!id || !content.trim()) return;
    try {
      const res = await fetch(`/api/persistence/workbooks/${id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sheetId: activeCellCoord.sheetId,
          row: activeCellCoord.row,
          column: activeCellCoord.column,
          cellRef: activeCellCoord.cellRef,
          content: content.trim(),
        }),
      });

      let json: any = null;
      try {
        const text = await res.text();
        json = text ? JSON.parse(text) : null;
      } catch (parseErr) {
        throw new Error(`Server returned HTTP ${res.status} (${res.statusText || "Empty response"})`);
      }

      if (!res.ok || !json?.success) {
        throw new Error(json?.error || `HTTP ${res.status}: Failed to save comment`);
      }
      await fetchComments();
      setIsCommentsDrawerOpen(true);
    } catch (err: any) {
      console.error("Failed to post comment:", err);
      throw err;
    }
  };

  // Reply to Comment Thread
  const handleAddReply = async (parentId: string, content: string) => {
    if (!id || !content.trim()) return;
    try {
      const res = await fetch(`/api/persistence/workbooks/${id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parentId, content: content.trim() }),
      });
      let json: any = null;
      try {
        const text = await res.text();
        json = text ? JSON.parse(text) : null;
      } catch {
        // non-JSON response (e.g. 502 during deploy) — silently ignore
      }
      if (json?.success) {
        await fetchComments();
      }
    } catch (err) {
      console.error("Failed to reply:", err);
    }
  };

  // Toggle Resolve Comment Thread
  const handleToggleResolve = async (commentId: string, currentResolved: boolean) => {
    if (!id) return;
    try {
      const res = await fetch(`/api/persistence/workbooks/${id}/comments`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ commentId, resolved: !currentResolved }),
      });
      const json = await res.json();
      if (json.success) {
        await fetchComments();
      }
    } catch (err) {
      console.error("Failed to toggle resolve:", err);
    }
  };

  // Delete Comment Thread
  const handleDeleteComment = async (commentId: string) => {
    if (!id) return;
    try {
      const res = await fetch(`/api/persistence/workbooks/${id}/comments?commentId=${commentId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (json.success) {
        await fetchComments();
      }
    } catch (err) {
      console.error("Failed to delete comment:", err);
    }
  };

  // Fetch reconstructed workbook from PostgreSQL with client-side cache acceleration
  const fetchWorkbook = useCallback(async (isInitial = false) => {
    if (!id) return;
    if (isInitial && !workbookData) {
      // 1. Instant load from IndexedDB / sessionStorage cache if available (< 200ms)
      try {
        const cached = await getWorkbookFromClientCache(id);
        if (cached && cached.reconstructedData) {
          const cleanCachedData = sanitizeWorkbookFormulas(cached.reconstructedData);
          setWorkbook(cached.workbook);
          setWorkbookData(cleanCachedData);
          setEffectivePermissions(cached.effectivePermissions || {});
          setTitle(cached.workbook?.name || "Untitled spreadsheet");
          currentVersionRef.current = cached.effectiveVersion || cached.workbook?.currentVersion || 1;
          const firstSheetId = cleanCachedData.sheetOrder?.[0] || Object.keys(cleanCachedData.sheets || {})[0] || "sheet-1";
          setActiveCellCoord(prev => ({ ...prev, sheetId: firstSheetId }));
          if (cached.comments) setComments(cached.comments);
          if (cached.notes) setNotes(cached.notes);
          if (cached.currentUser) setCurrentUser(cached.currentUser);
          setIsLoading(false);
        }
      } catch (e) {
        console.warn("Client cache read error:", e);
      }
    }

    setLoadError(null);
    try {
      // 2. Fetch fresh data from server (bundled single request)
      const res = await fetch(`/api/persistence/workbooks/${id}`);
      const json = await res.json();

      if (json.success && json.data?.reconstructedData) {
        const cleanServerData = sanitizeWorkbookFormulas(json.data.reconstructedData);
        const serverVersion = json.data.effectiveVersion || json.data.workbook.currentVersion || 1;
        // If we already loaded from client cache with this exact version, keep the mounted canvas stable!
        if (workbookData && currentVersionRef.current === serverVersion) {
          if (json.data.comments) setComments(json.data.comments);
          if (json.data.notes) setNotes(json.data.notes);
          if (json.data.currentUser) setCurrentUser(json.data.currentUser);
          return;
        }

        setWorkbook(json.data.workbook);
        setWorkbookData(cleanServerData);
        setEffectivePermissions(json.data.effectivePermissions || {});
        setTitle(json.data.workbook.name || "Untitled spreadsheet");
        currentVersionRef.current = serverVersion;
        const firstSheetId = cleanServerData.sheetOrder?.[0] || Object.keys(cleanServerData.sheets || {})[0] || "sheet-1";
        setActiveCellCoord(prev => ({ ...prev, sheetId: firstSheetId }));

        if (json.data.comments) {
          setComments(json.data.comments);
        }
        if (json.data.notes) {
          setNotes(json.data.notes);
        }
        if (json.data.currentUser) {
          setCurrentUser(json.data.currentUser);
        }

        // Cache fresh data in client storage for future instant loads
        saveWorkbookToClientCache(id, json.data).catch(() => {});
      } else {
        if (!workbookData) {
          setLoadError(json.error || "Workbook could not be found or loaded");
        }
      }
    } catch (err: any) {
      if (!workbookData) {
        setLoadError(err.message || "Failed to communicate with PostgreSQL database");
      }
    } finally {
      setIsLoading(false);
    }
  }, [id, workbookData]);

  useEffect(() => {
    fetchCurrentUser();
    fetchWorkbook(true);
  }, [id, fetchCurrentUser]);

  // Rename Title Handler
  const handleTitleSubmit = async () => {
    setIsEditingTitle(false);
    if (!title.trim()) {
      setTitle(workbook?.name || "Untitled spreadsheet");
      return;
    }
    if (title === workbook?.name) return;

    setIsSavingTitle(true);
    try {
      const res = await fetch(`/api/persistence/workbooks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: title.trim() }),
      });
      const json = await res.json();
      if (json.success) {
        setWorkbook((prev: any) => ({ ...prev, name: title.trim() }));
      } else {
        setTitle(workbook?.name || "Untitled spreadsheet");
      }
    } catch (err) {
      console.error("Failed to rename workbook:", err);
      setTitle(workbook?.name || "Untitled spreadsheet");
    } finally {
      setIsSavingTitle(false);
    }
  };

  // Engine Ready Hook
  const handleEngineReady = useCallback((instances: any) => {
    setLiveInstances(instances);
  }, []);

  // Batch operations flush to PostgreSQL (single round-trip, < 80ms)
  const flushOperationsQueue = useCallback(async () => {
    if (isFlushingRef.current || opQueueRef.current.length === 0) return;
    isFlushingRef.current = true;
    setAutosaveStatus("saving");

    // Drain queued operations in one atomic slice
    const opsToFlush = opQueueRef.current.splice(0, opQueueRef.current.length);
    let hasError = false;

    try {
      const res = await fetch("/api/persistence/operations/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workbookId: id,
          operations: opsToFlush.map((op) => ({
            commandId: op.commandId,
            operationType: op.commandId,
            payload: op.payload,
            isAutomation: op.isAutomation,
            isFormula: op.isFormula,
          })),
          baseVersion: currentVersionRef.current,
          clientId: clientIdRef.current,
        }),
      });

      if (!res.ok) {
        const status = res.status;
        let errMsg = `Server responded with status ${status}`;
        try {
          const errData = await res.json();
          if (errData?.error) errMsg = `${errMsg}: ${errData.error}`;
        } catch {}
        const errorObj = new Error(errMsg);
        (errorObj as any).status = status;
        throw errorObj;
      }

      const json = await res.json();
      if (!json.success) {
        throw new Error(json.error || "Batch save rejected by server");
      }

      const newVer = json.data?.newVersion ?? json.newVersion;
      if (newVer !== undefined) {
        currentVersionRef.current = newVer;
      }
      retryCountRef.current = 0;
      setAutosaveStatus("saved");
    } catch (err: any) {
      hasError = true;
      const status = err?.status;
      const isClientPolicyError = status === 400 || status === 401 || status === 403 || status === 404 || status === 422;

      if (isClientPolicyError) {
        console.warn(`Autosave notice: Operation permanently rejected with status ${status} (${err?.message || err}). Dropping operations from queue to prevent retry loop.`);
        setAutosaveStatus("error");
        // DO NOT re-queue opsToFlush into opQueueRef! Dropping prevents 403 infinite loops and 429 rate limit storms.
        return;
      }

      console.warn("Autosave network/server notice - re-queueing operations for backoff retry:", err?.message || err);
      // Preserve operations in queue so zero data is lost
      opQueueRef.current.unshift(...opsToFlush);
      setAutosaveStatus("error");

      retryCountRef.current += 1;

      // Smart exponential backoff with randomized jitter to protect Render backend
      let backoffMs = 2500;
      if (status === 429) {
        // Rate limited: Give Render reverse proxy 15-40 seconds to clear limits
        backoffMs = Math.min(15000 + (retryCountRef.current * 5000), 40000);
      } else if (status === 502 || status === 503) {
        // Reverse proxy / bad gateway / cold boot: 15-45 seconds
        backoffMs = Math.min(15000 + (retryCountRef.current * 5000), 45000);
      } else {
        // General network error or 500
        backoffMs = Math.min(2000 * Math.pow(1.5, Math.min(retryCountRef.current, 6)), 15000);
      }
      backoffMs += Math.floor(Math.random() * 400);

      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
      }
      retryTimerRef.current = setTimeout(() => {
        retryTimerRef.current = null;
        if (opQueueRef.current.length > 0) {
          flushOperationsQueue();
        }
      }, backoffMs);
    } finally {
      isFlushingRef.current = false;
      // CRITICAL: Only trigger immediate flush if the in-flight request was SUCCESSFUL
      // and new operations were queued while the request was in-flight.
      // If there was an error, retry is handled exclusively by the scheduled backoff timer.
      if (!hasError && opQueueRef.current.length > 0) {
        flushOperationsQueue();
      }
    }
  }, [id]);

  // Run onEdit Business Automations (PriceList, Model Count, Duplicate Range, Model Chart Highlight)
  const runAutomationsOnMutation = useCallback(
    (log: LiveEventLog) => {
      if (isAutomatingRef.current || isRemoteMutationRef.current) return;
      if (!isTargetAutomationWorkbook) return;
      if (!liveInstances?.commandService || !workbookData?.sheets) return;

      const cmdId = log.commandId || "";
      if (cmdId !== "sheet.mutation.set-range-values" && cmdId !== "sheet.command.set-range-values") {
        return;
      }

      const payload = log.payload;
      if (!payload) return;

      const subUnitId = payload.subUnitId || payload.sheetId || Object.keys(workbookData.sheets)[0];
      const sheet = workbookData.sheets[subUnitId];
      if (!sheet) return;

      const sheetName = (sheet.name || "").trim().toLowerCase();
      // Check if Purchase Orders sheet was edited
      if (sheetName !== "purchase orders" && subUnitId !== "sheet-1") {
        return;
      }

      // Extract edited cell positions from cellValue
      const cellValue = payload.cellValue || {};
      const editedRows: number[] = [];
      const editedCols: Set<number> = new Set();

      for (const [rStr, rObj] of Object.entries<any>(cellValue)) {
        const r = parseInt(rStr, 10);
        if (r > 0 && rObj) {
          editedRows.push(r);
          for (const cStr of Object.keys(rObj)) {
            const c = parseInt(cStr, 10);
            if (!isNaN(c)) editedCols.add(c);
          }
        }
      }

      if (editedRows.length === 0) return;

      // Find column indexes of trigger columns
      const row0: Record<string, any> = sheet.cellData?.["0"] || sheet.cellData?.[0] || {};
      let colOnlyForStore: number = -1;
      let colModelNos: number = -1;
      let colSubBrand: number = -1;

      for (let c = 0; c < 60; c++) {
        const cell = row0[String(c)] || row0[c];
        if (cell && cell.v) {
          const clean = cleanHeaderName(cell.v).toLowerCase();
          if (clean === "only for store") colOnlyForStore = c;
          if (clean === "model no.s" || clean === "model no" || clean === "models") colModelNos = c;
          if (clean === "sub brand") colSubBrand = c;
        }
      }

      const touchesStore = colOnlyForStore !== -1 && editedCols.has(colOnlyForStore);
      const touchesModel = colModelNos !== -1 && editedCols.has(colModelNos);
      const touchesSubBrand = colSubBrand !== -1 && editedCols.has(colSubBrand);

      if (!touchesStore && !touchesModel && !touchesSubBrand) return;

      // Create a working clone of the sheet with applied edits
      const currentSheetClone = JSON.parse(JSON.stringify(sheet));
      if (!currentSheetClone.cellData) currentSheetClone.cellData = {};
      for (const [rStr, rObj] of Object.entries<any>(cellValue)) {
        if (!currentSheetClone.cellData[rStr]) currentSheetClone.cellData[rStr] = {};
        for (const [cStr, cObj] of Object.entries<any>(rObj)) {
          currentSheetClone.cellData[rStr][cStr] = {
            ...(currentSheetClone.cellData[rStr][cStr] || {}),
            ...cObj,
          };
        }
      }

      isAutomatingRef.current = true;
      try {
        // 1. handlePriceListUpdate
        if (touchesStore) {
          const plRes = executePriceListUpdate(currentSheetClone, editedRows);
          for (const ch of plRes.changes) {
            liveInstances.commandService.executeCommand(
              "sheet.command.set-range-values",
              {
                subUnitId,
                cellValue: {
                  [String(ch.row)]: {
                    [String(ch.col)]: { v: ch.value },
                  },
                },
              },
              { fromAutomation: true, fromScript: true, isAutomation: true }
            );
          }
        }

        // 2. handleModelCount & 3. handleDuplicateModels
        if (touchesModel) {
          const mcRes = executeModelCount(currentSheetClone, editedRows);
          for (const ch of mcRes.changes) {
            liveInstances.commandService.executeCommand(
              "sheet.command.set-range-values",
              {
                subUnitId,
                cellValue: {
                  [String(ch.row)]: {
                    [String(ch.col)]: { v: ch.value },
                  },
                },
              },
              { fromAutomation: true, fromScript: true, isAutomation: true }
            );
          }

          const dupRes = executeDuplicateModelCheck(currentSheetClone);
          for (const ch of dupRes.changes) {
            if (ch.bg) {
              liveInstances.commandService.executeCommand(
                "sheet.command.set-range-values",
                {
                  subUnitId,
                  cellValue: {
                    [String(ch.row)]: {
                      [String(ch.col)]: {
                        s: { bg: { rgb: ch.bg } },
                      },
                    },
                  },
                },
                { fromAutomation: true, fromScript: true, isAutomation: true }
              );
            }
          }
        }

        // 4. handleModelChartUpdate
        if (touchesModel || touchesSubBrand) {
          let chartSheetId = "";
          let chartSheet = null;
          for (const [k, s] of Object.entries<any>(workbookData.sheets)) {
            const name = (s.name || "").toLowerCase();
            if (name === "model no. chart" || name === "model no chart" || k === "sheet-3") {
              chartSheetId = k;
              chartSheet = s;
              break;
            }
          }

          if (chartSheet) {
            const chartRes = executeModelChartUpdate(currentSheetClone, chartSheet, editedRows);
            for (const ch of chartRes.chartHighlights) {
              if (ch.bg) {
                liveInstances.commandService.executeCommand(
                  "sheet.command.set-range-values",
                  {
                    subUnitId: chartSheetId,
                    cellValue: {
                      [String(ch.row)]: {
                        [String(ch.col)]: {
                          s: { bg: { rgb: ch.bg } },
                        },
                      },
                    },
                  },
                  { fromAutomation: true, fromScript: true, isAutomation: true }
                );
              }
            }
          }
        }
      } catch (autoErr) {
        console.warn("Automation execution warning:", autoErr);
      } finally {
        setTimeout(() => {
          isAutomatingRef.current = false;
        }, 60);
      }
    },
    [liveInstances, workbookData]
  );

  // Event Log & Auto-Mutation Persistence Handler
  const handleEventLogged = useCallback(
    (log: LiveEventLog) => {
      // Prevent echoing remote mutations or recursive automation executions back to server
      if (isRemoteMutationRef.current || isAutomatingRef.current) return;

      // Only queue genuine workbook mutations (skip selection, editor focus, cursor moves)
      if (log.type === "MUTATION_EXECUTED" && log.commandId) {
        const safePayload = deepSanitizeJson(log.payload) || {};
        const isFormulaOp =
          log.commandId.startsWith("formula.") ||
          Boolean(log.payload?.isFormula) ||
          log.commandId.includes("formula");

        opQueueRef.current.push({
          commandId: log.commandId,
          payload: safePayload,
          isAutomation: Boolean(isAutomatingRef.current),
          isFormula: isFormulaOp,
        });

        // If we are currently in exponential backoff, do NOT interrupt the backoff timer.
        // The queued operations will be flushed safely together once the backoff timer fires.
        if (retryTimerRef.current) {
          runAutomationsOnMutation(log);
          return;
        }

        // Debounce flush by 60ms for smooth editing without blocking typing
        if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
        flushTimerRef.current = setTimeout(() => {
          flushOperationsQueue();
        }, 60);

        // Run client-side AppScript triggers
        runAutomationsOnMutation(log);
      }
    },
    [flushOperationsQueue, runAutomationsOnMutation]
  );

  // Execute a single remote operation in Univer engine safely
  const executeRemoteOperation = useCallback(
    (op: { commandId: string; payload: any; version?: number }) => {
      if (!liveInstances?.commandService || !op?.commandId) return;
      try {
        isRemoteMutationRef.current = true;
        let cmd = op.commandId;
        let p = op.payload;
        if (cmd === "sheet.command.set-range-style") {
          cmd = "sheet.command.set-range-values";
          if (p?.range && p?.value) {
            p = {
              subUnitId: p.subUnitId,
              cellValue: {
                [String(p.range.startRow)]: {
                  [String(p.range.startColumn)]: { s: p.value },
                },
              },
            };
          }
        }
        liveInstances.commandService.executeCommand(cmd, p, {
          fromRemote: true,
          fromCollab: true,
        });
        if (op.version && op.version > currentVersionRef.current) {
          currentVersionRef.current = op.version;
        }
      } catch (err) {
        // Silently skip any unregistered legacy commands during remote replay
      } finally {
        setTimeout(() => {
          isRemoteMutationRef.current = false;
        }, 50);
      }
    },
    [liveInstances]
  );

  // Execute a batch of remote operations in Univer engine safely
  const executeRemoteOperationsBatch = useCallback(
    (ops: Array<{ commandId: string; payload: any; version?: number }>, newVersion?: number) => {
      if (!liveInstances?.commandService || !Array.isArray(ops) || ops.length === 0) return;
      try {
        isRemoteMutationRef.current = true;
        for (const op of ops) {
          if (op?.commandId) {
            let cmd = op.commandId;
            let p = op.payload;
            if (cmd === "sheet.command.set-range-style") {
              cmd = "sheet.command.set-range-values";
              if (p?.range && p?.value) {
                p = {
                  subUnitId: p.subUnitId,
                  cellValue: {
                    [String(p.range.startRow)]: {
                      [String(p.range.startColumn)]: { s: p.value },
                    },
                  },
                };
              }
            }
            try {
              liveInstances.commandService.executeCommand(cmd, p, {
                fromRemote: true,
                fromCollab: true,
              });
            } catch {
              // Ignore unsupported remote mutation during batch replay
            }
          }
        }
        if (newVersion && newVersion > currentVersionRef.current) {
          currentVersionRef.current = newVersion;
        }
      } catch (err) {
        // Silently suppress batch replay errors
      } finally {
        setTimeout(() => {
          isRemoteMutationRef.current = false;
        }, 50);
      }
    },
    [liveInstances]
  );

  // Live Refresh permissions & reconstructed data from server
  const refreshPermissionsAndData = useCallback(async () => {
    if (!id) return;
    try {
      const res = await fetch(`/api/persistence/workbooks/${id}`);
      const json = await res.json();
      if (json.success && json.data) {
        if (json.data.effectivePermissions) {
          setEffectivePermissions(json.data.effectivePermissions);
        }
        if (json.data.reconstructedData) {
          setWorkbookData(sanitizeWorkbookFormulas(json.data.reconstructedData));
        }
        if (json.data.effectiveVersion) {
          currentVersionRef.current = json.data.effectiveVersion;
        }
      }
    } catch (err) {
      console.warn("[LiveSync] Failed to refresh permissions/data:", err);
    }
  }, [id]);

  // Real-time synchronization via SSE and background delta catch-up
  useEffect(() => {
    if (!id || !liveInstances) return;
    let eventSource: EventSource | null = null;
    let isMounted = true;
    let retryTimer: any = null;
    let sseRetryCount = 0;
    let lastSyncErrorTime = 0;

    const connectSSE = () => {
      if (!isMounted) return;
      try {
        const streamUrl = `/api/persistence/workbooks/${id}/live?clientId=${clientIdRef.current}`;
        eventSource = new EventSource(streamUrl);

        eventSource.onmessage = (event) => {
          if (!isMounted || !event.data) return;
          sseRetryCount = 0; // Reset backoff counter on successful receipt
          try {
            const data = JSON.parse(event.data);
            if (data.type === "INIT" || data.type === "CONNECTED") {
              const incomingVer = data.version || data.currentVersion;
              if (incomingVer && incomingVer > currentVersionRef.current) {
                currentVersionRef.current = incomingVer;
              }
            } else if (data.type === "OPERATION") {
              if (data.clientId !== clientIdRef.current && data.operation) {
                executeRemoteOperation(data.operation);
              }
            } else if (data.type === "BATCH_OPERATIONS") {
              if (data.clientId !== clientIdRef.current && Array.isArray(data.operations)) {
                executeRemoteOperationsBatch(data.operations, data.version || data.newVersion);
              }
            } else if (data.type === "PERMISSIONS_UPDATED" || data.type === "PERMISSIONS_CHANGED") {
              refreshPermissionsAndData();
            }
          } catch (e) {
            console.warn("[LiveSync] Message parse error:", e);
          }
        };

        eventSource.onerror = () => {
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
          if (isMounted) {
            sseRetryCount += 1;
            // Progressive backoff (8s -> 13s -> 18s -> up to 35s max) with random jitter to protect Render proxy
            const backoffMs = Math.min(8000 + (sseRetryCount * 5000) + Math.floor(Math.random() * 2000), 35000);
            retryTimer = setTimeout(connectSSE, backoffMs);
          }
        };
      } catch (err) {
        console.warn("[LiveSync] EventSource connection error:", err);
        if (isMounted) {
          sseRetryCount += 1;
          const backoffMs = Math.min(8000 + (sseRetryCount * 5000) + Math.floor(Math.random() * 2000), 35000);
          retryTimer = setTimeout(connectSSE, backoffMs);
        }
      }
    };

    connectSSE();

    // Secondary safety-net: Delta sync catch-up every 8s (or relaxed if SSE is active)
    const deltaSyncInterval = setInterval(async () => {
      if (!isMounted || isFlushingRef.current || opQueueRef.current.length > 0 || retryTimerRef.current) return;
      // If recent network/server error occurred (429/502/503), hold off delta sync for 25s cooldown
      if (Date.now() - lastSyncErrorTime < 25000) return;

      // When SSE is healthy and open, reduce polling frequency to save backend resources
      if (eventSource && eventSource.readyState === 1 && Math.random() > 0.3) {
        return;
      }
      try {
        const res = await fetch(`/api/persistence/workbooks/${id}/sync?sinceVersion=${currentVersionRef.current}`);
        if (!res.ok) {
          if (res.status === 429 || res.status === 502 || res.status === 503) {
            lastSyncErrorTime = Date.now();
          }
          return;
        }
        const json = await res.json();
        const incomingOps = json.data?.operations || json.operations;
        const incomingVer = json.data?.currentVersion ?? json.currentVersion;
        if (json.success && Array.isArray(incomingOps) && incomingOps.length > 0) {
          executeRemoteOperationsBatch(incomingOps, incomingVer);
        }
      } catch {
        // Delta sync silent ignore
      }
    }, 8000);

    return () => {
      isMounted = false;
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
      if (retryTimer) clearTimeout(retryTimer);
      clearInterval(deltaSyncInterval);
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, [id, liveInstances, executeRemoteOperation, executeRemoteOperationsBatch, refreshPermissionsAndData]);

  // Manual Checkpoint Snapshot Handler
  const handleCreateSnapshot = async () => {
    setIsSavingSnapshot(true);
    try {
      let snapshotData: any = workbookData;
      if (liveInstances?.workbook) {
        try {
          snapshotData = univerAdapter.extractSnapshot(liveInstances.workbook);
        } catch (e) {
          console.warn("Falling back to active snapshot:", e);
        }
      }

      // Clean UI icons from snapshot before saving
      if (snapshotData?.sheets) {
        for (const sheet of Object.values<any>(snapshotData.sheets)) {
          if (sheet?.cellData?.['0']) {
            for (const cell of Object.values<any>(sheet.cellData['0'])) {
              if (cell && typeof cell.v === 'string') {
                cell.v = cell.v.replace(/^[🔒✎🚫\s]+/, '');
              }
            }
          }
        }
      }

      const res = await fetch("/api/persistence/snapshots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workbookId: id,
          snapshotData,
          changeSummary: `Editor checkpoint at ${new Date().toLocaleTimeString()}`,
        }),
      });

      if (res.ok) {
        setSnapshotSuccessMsg("Checkpoint saved!");
        setTimeout(() => setSnapshotSuccessMsg(null), 3000);
      }
    } catch (err) {
      console.error("Failed to save snapshot:", err);
    } finally {
      setIsSavingSnapshot(false);
    }
  };

  const handleStudioImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) return;
    setIsImporting(true);
    setImportError(null);
    try {
      const formData = new FormData();
      formData.append("file", importFile);
      const res = await fetch("/api/persistence/workbooks/import", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (res.ok && json.success && json.data?.workbook?.id) {
        setShowImportModal(false);
        setImportFile(null);
        // Redirect to new imported workbook directly
        router.push(`/workbook/${json.data.workbook.id}`);
      } else {
        setImportError(json.error || "Failed to import spreadsheet file");
      }
    } catch (err: any) {
      setImportError(err.message || "Network error while importing file");
    } finally {
      setIsImporting(false);
    }
  };

  const activeNote = notes.find(
    (n) =>
      (n.sheetId === activeCellCoord.sheetId || !n.sheetId) &&
      Number(n.row) === Number(activeCellCoord.row) &&
      Number(n.col) === Number(activeCellCoord.column)
  );

  const activeCellComments = comments.filter(
    (c) =>
      (c.sheetId === activeCellCoord.sheetId || !c.sheetId) &&
      Number(c.row) === Number(activeCellCoord.row) &&
      Number(c.column) === Number(activeCellCoord.column) &&
      !c.resolved
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-[#faf8ff] text-[#131b2e] overflow-hidden font-sans select-none antialiased">
      {/* Editor Top Navigation Header */}
      <header className="h-14 bg-white/95 border-b border-[#e2e7ff] px-4 flex items-center justify-between shrink-0 z-20 shadow-sm backdrop-blur-xl">
        {/* Left: Back & Title */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              if (window.history.length > 1) {
                router.back();
              } else if (currentUser?.systemRole === "ADMIN") {
                router.push("/admin/workbooks");
              } else {
                router.push("/workspaces");
              }
            }}
            className="p-2 rounded-lg bg-white hover:bg-[#f2f3ff] text-[#505f76] hover:text-[#131b2e] border border-[#c3c6d7] transition-colors shadow-sm"
            title="Go back to previous page"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="h-7 w-7 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center font-bold">
            <FileSpreadsheet className="h-4 w-4" />
          </div>

          <div className="flex items-center gap-2">
            {isEditingTitle ? (
              <input
                type="text"
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={handleTitleSubmit}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleTitleSubmit();
                  if (e.key === "Escape") {
                    setTitle(workbook?.name || "Untitled spreadsheet");
                    setIsEditingTitle(false);
                  }
                }}
                className="px-2.5 py-1 text-sm font-bold bg-white border border-[#004ac6] rounded-lg text-[#131b2e] focus:outline-none min-w-[200px]"
              />
            ) : (
              <button
                onClick={() => setIsEditingTitle(true)}
                className="group flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-[#f2f3ff] text-left transition-colors"
                title="Click to rename"
              >
                <span className="text-sm font-bold text-[#131b2e] tracking-tight">{title}</span>
                <Edit2 className="h-3 w-3 text-[#737686] opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
            )}

            {/* Autosave status indicator */}
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#faf8ff] border border-[#e2e7ff] text-[11px] font-mono text-[#505f76] ml-2">
              {autosaveStatus === "saving" ? (
                <>
                  <RefreshCw className="h-3 w-3 text-[#004ac6] animate-spin" />
                  <span className="text-[#004ac6] font-semibold">Saving...</span>
                </>
              ) : autosaveStatus === "saved" ? (
                <>
                  <Check className="h-3 w-3 text-emerald-600" />
                  <span className="text-emerald-700 font-semibold">Saved to PostgreSQL</span>
                </>
              ) : (
                <>
                  <AlertCircle className="h-3 w-3 text-rose-600" />
                  <span className="text-rose-700 font-semibold">Save failed</span>
                </>
              )}
            </div>

            {/* Access Mode Legend */}
            <div className="flex items-center gap-2 text-[11px] bg-[#f2f3ff] px-2.5 py-0.5 rounded-md border border-[#c3c6d7]/60 font-mono text-[#505f76]">
              <span className="flex items-center gap-1">
                <span className="text-[#004ac6] font-bold">🔒</span> View Only
              </span>
              <span className="text-[#c3c6d7]">|</span>
              <span className="flex items-center gap-1">
                <span className="text-emerald-700 font-bold">✎</span> Editable
              </span>
            </div>

            {/* Active Cell Info with Note / Comment status */}
            <div className="hidden md:flex items-center gap-1.5 text-[11px] bg-white px-2.5 py-0.5 rounded-md border border-[#c3c6d7] font-mono text-[#131b2e] shadow-2xs">
              <span className="font-bold text-[#004ac6]">{activeCellCoord.cellRef}</span>
              {activeNote && (
                <button
                  type="button"
                  onClick={() => setIsNoteModalOpen(true)}
                  className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 font-semibold hover:bg-amber-200 transition-colors flex items-center gap-1 text-[10px]"
                  title={`Cell ${activeCellCoord.cellRef} has a static note. Click to view/edit (Shift+F2)`}
                >
                  <span>📝 Note</span>
                </button>
              )}
              {activeCellComments.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsCommentsDrawerOpen(true)}
                  className="px-1.5 py-0.2 rounded bg-blue-100 text-blue-900 font-semibold hover:bg-blue-200 transition-colors flex items-center gap-1 text-[10px]"
                  title={`Cell ${activeCellCoord.cellRef} has ${activeCellComments.length} active discussion comment(s)`}
                >
                  <span>💬 {activeCellComments.length}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2">
          {snapshotSuccessMsg && (
            <span className="text-xs font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg animate-in fade-in">
              {snapshotSuccessMsg}
            </span>
          )}

          {/* Find in Sheet Button */}
          <button
            onClick={() => setIsFindOpen((prev) => !prev)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm ${
              isFindOpen
                ? "bg-[#004ac6] text-white border-[#004ac6]"
                : "bg-white hover:bg-[#f2f3ff] border-[#c3c6d7] text-[#131b2e]"
            }`}
            title="Find inside sheet (Ctrl + F)"
          >
            <Search className={`h-3.5 w-3.5 ${isFindOpen ? "text-white" : "text-[#737686]"}`} />
            <span className="hidden sm:inline">Find</span>
            <span
              className={`text-[10px] font-mono px-1 py-0.2 rounded border ${
                isFindOpen
                  ? "border-white/30 text-white/90 bg-[#003da6]"
                  : "border-[#c3c6d7] text-[#737686] bg-[#faf8ff]"
              }`}
            >
              Ctrl+F
            </span>
          </button>

          {/* Automations & AppScripts Button (only for Copy of Product & PO Master Sheet) */}
          {isTargetAutomationWorkbook && (
            <button
              onClick={() => setIsAutomationsDrawerOpen((prev) => !prev)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm ${
                isAutomationsDrawerOpen
                  ? "bg-amber-500 text-white border-amber-600"
                  : "bg-white hover:bg-[#f2f3ff] border-[#c3c6d7] text-[#131b2e]"
              }`}
              title="Open AppScripts & Automations"
            >
              <Zap className={`h-3.5 w-3.5 ${isAutomationsDrawerOpen ? "text-white" : "text-amber-600"}`} />
              <span className="hidden sm:inline">Automations</span>
            </button>
          )}

          {/* Checkpoint Button */}
          <button
            onClick={handleCreateSnapshot}
            disabled={isSavingSnapshot || !workbookData}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#f2f3ff] border border-[#c3c6d7] text-xs font-semibold text-[#131b2e] flex items-center gap-1.5 transition-colors disabled:opacity-50 shadow-sm"
            title="Create Checkpoint Snapshot in PostgreSQL"
          >
            <Save className={`h-3.5 w-3.5 ${isSavingSnapshot ? "animate-spin text-[#004ac6]" : "text-[#737686]"}`} />
            <span className="hidden sm:inline">{isSavingSnapshot ? "Checkpointing..." : "Checkpoint"}</span>
          </button>

          {/* Add / Edit Note Button (Static Plain-Text Annotation) */}
          <button
            onClick={() => setIsNoteModalOpen(true)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm ${
              activeNote
                ? "bg-amber-100 hover:bg-amber-200 border-amber-300 text-amber-950 font-bold"
                : "bg-white hover:bg-[#f2f3ff] border-[#c3c6d7] text-[#131b2e]"
            }`}
            title={`Add / Edit Note for Cell ${activeCellCoord.cellRef} (Shift+F2) - Static plain-text annotation without replies`}
          >
            <StickyNote className={`h-3.5 w-3.5 ${activeNote ? "text-amber-700 fill-amber-300" : "text-amber-600"}`} />
            <span className="hidden sm:inline">
              {activeNote ? `Edit Note (${activeCellCoord.cellRef})` : `Note (${activeCellCoord.cellRef})`}
            </span>
            {activeNote && (
              <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-pulse" />
            )}
          </button>

          {/* Add Comment Button (Interactive Discussion Thread) */}
          <button
            onClick={() => setIsCommentPopoverOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#f2f3ff] border border-[#c3c6d7] text-xs font-semibold text-[#131b2e] flex items-center gap-1.5 transition-colors shadow-sm"
            title={`Add Comment Thread to Cell ${activeCellCoord.cellRef} (Ctrl+Alt+M) - Interactive team discussion & task assignment`}
          >
            <MessageSquarePlus className="h-3.5 w-3.5 text-[#004ac6]" />
            <span className="hidden sm:inline">Comment ({activeCellCoord.cellRef})</span>
          </button>

          {/* Toggle Comments Drawer */}
          <button
            onClick={() => setIsCommentsDrawerOpen((prev) => !prev)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm ${
              isCommentsDrawerOpen
                ? "bg-[#004ac6] text-white border-[#004ac6]"
                : "bg-white hover:bg-[#f2f3ff] border-[#c3c6d7] text-[#131b2e]"
            }`}
            title="Open Comments & Discussion Sidebar"
          >
            <MessageSquare className={`h-3.5 w-3.5 ${isCommentsDrawerOpen ? "text-white" : "text-[#004ac6]"}`} />
            <span className="hidden sm:inline">Comments</span>
            {comments.filter((c) => !c.resolved).length > 0 && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  isCommentsDrawerOpen ? "bg-white text-[#004ac6]" : "bg-[#004ac6] text-white"
                }`}
              >
                {comments.filter((c) => !c.resolved).length}
              </span>
            )}
          </button>

          {/* Import Button */}
          <button
            onClick={() => setShowImportModal(true)}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#f2f3ff] border border-[#c3c6d7] text-xs font-semibold text-[#131b2e] flex items-center gap-1.5 transition-colors shadow-sm"
            title="Import Excel / CSV / JSON spreadsheet"
          >
            <Upload className="h-3.5 w-3.5 text-[#004ac6]" />
            <span className="hidden sm:inline">Import</span>
          </button>

          {/* Multi-Format Export Dropdown */}
          <div className="relative group">
            <button
              type="button"
              onClick={() => setIsExportOpen(prev => !prev)}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#f2f3ff] border border-[#c3c6d7] text-xs font-semibold text-[#131b2e] flex items-center gap-1.5 transition-colors shadow-sm"
              title="Export spreadsheet"
            >
              <Download className="h-3.5 w-3.5 text-[#004ac6]" />
              <span className="hidden sm:inline">Export</span>
            </button>
            <div className={`absolute right-0 top-full mt-1 w-48 rounded-xl bg-white border border-[#e2e7ff] p-1.5 shadow-xl z-50 ${
              isExportOpen ? "block" : "hidden group-hover:block group-focus-within:block"
            }`}>
              <a
                href={`/api/persistence/workbooks/${id}/export?format=xlsx`}
                download
                onClick={() => setIsExportOpen(false)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-[#131b2e] hover:bg-[#f2f3ff] transition-colors"
              >
                <div className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>Excel (.xlsx)</span>
              </a>
              <a
                href={`/api/persistence/workbooks/${id}/export?format=csv`}
                download
                onClick={() => setIsExportOpen(false)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-[#131b2e] hover:bg-[#f2f3ff] transition-colors"
              >
                <div className="h-2 w-2 rounded-full bg-blue-500" />
                <span>CSV Active Sheet (.csv)</span>
              </a>
              <a
                href={`/api/persistence/workbooks/${id}/export?format=json`}
                download
                onClick={() => setIsExportOpen(false)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-[#131b2e] hover:bg-[#f2f3ff] transition-colors"
              >
                <div className="h-2 w-2 rounded-full bg-purple-500" />
                <span>Univer JSON (.json)</span>
              </a>
            </div>
          </div>

          {/* Guidebook Modal Button */}
          <button
            onClick={() => setIsGuidebookOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#f2f3ff] border border-[#c3c6d7] text-xs font-semibold text-[#131b2e] flex items-center gap-1.5 transition-colors shadow-sm"
            title="Open Master Enterprise Guidebook & Shortcuts"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#004ac6]" />
            <span className="hidden sm:inline">Guidebook</span>
          </button>

          {/* Account Dropdown in Studio Header */}
          <AccountDropdown />
        </div>
      </header>

      {/* Main Canvas Area */}
      <main className="flex-1 w-full bg-white overflow-hidden relative">
        {loadError ? (
          <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center gap-4 bg-[#faf8ff]">
            <div className="h-12 w-12 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 flex items-center justify-center">
              <AlertCircle className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#131b2e]">Workbook couldn&apos;t be opened</h2>
              <p className="text-xs text-rose-700 font-mono mt-1 max-w-md">{loadError}</p>
            </div>
            <div className="flex items-center gap-3 mt-2">
              <button
                onClick={() => fetchWorkbook()}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white flex items-center gap-1.5 shadow-sm"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
              <button
                onClick={() => {
                  if (window.history.length > 1) {
                    router.back();
                  } else if (currentUser?.systemRole === "ADMIN") {
                    router.push("/admin/workbooks");
                  } else {
                    router.push("/workspaces");
                  }
                }}
                className="px-4 py-2 rounded-lg bg-white border border-[#c3c6d7] text-xs font-semibold text-[#505f76] hover:bg-[#f2f3ff] shadow-sm"
              >
                Go Back
              </button>
            </div>
          </div>
        ) : (
          <>
            <SpreadsheetFindWidget
              isOpen={isFindOpen}
              onClose={() => setIsFindOpen(false)}
              workbookData={workbookData}
              activeSheetId={activeCellCoord.sheetId}
              liveInstances={liveInstances}
              onJumpToCell={handleCellSelected}
            />
            <UniverCanvas
              workbookData={workbookData}
              effectivePermissions={effectivePermissions}
              isLoading={isLoading}
              loadError={loadError}
              height="calc(100vh - 56px)"
              onRetry={() => fetchWorkbook()}
              onEngineReady={handleEngineReady}
              onEventLogged={handleEventLogged}
              onCellSelected={handleCellSelected}
              captureEvents={true}
              showPermissionBar={false}
              isSystemExecutingRef={isAutomatingRef}
              isAdmin={currentUser?.systemRole === "ADMIN"}
            />

            {/* Multi-Cell Quick-Action Floating Bar */}
            {multiCellCount > 1 && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 bg-[#1e222d]/95 backdrop-blur border border-indigo-500/40 shadow-2xl rounded-full px-4 py-1.5 flex items-center gap-3 text-xs text-white animate-in fade-in slide-in-from-top-2 duration-200">
                <div className="flex items-center gap-1.5 font-medium text-indigo-300">
                  <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
                  <span>{multiCellCount} cells selected</span>
                </div>

                <div className="h-4 w-px bg-white/20" />

                <button
                  type="button"
                  onClick={() => fillSelection("DOWN")}
                  title="Fill top cell formula/value down (Ctrl + D)"
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-600/90 hover:bg-indigo-600 text-white font-medium transition-all shadow-sm active:scale-95"
                >
                  <span>⚡ Fill Down</span>
                  <kbd className="text-[10px] opacity-80 bg-black/40 px-1 py-0.2 rounded font-mono">Ctrl+D</kbd>
                </button>

                <button
                  type="button"
                  onClick={() => fillSelection("RIGHT")}
                  title="Fill leftmost cell formula/value right (Ctrl + R)"
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-700/90 hover:bg-slate-700 text-white font-medium transition-all shadow-sm active:scale-95"
                >
                  <span>⚡ Fill Right</span>
                  <kbd className="text-[10px] opacity-80 bg-black/40 px-1 py-0.2 rounded font-mono">Ctrl+R</kbd>
                </button>

                <div className="h-4 w-px bg-white/20" />

                <div className="flex items-center gap-1.5">
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      placeholder="e.g. 100 or =K8+L8"
                      value={quickFormulaInput}
                      onChange={(e) => setQuickFormulaInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          if (quickFormulaInput.trim()) {
                            fillSelection("ALL", quickFormulaInput.trim());
                            setQuickFormulaInput("");
                          }
                        }
                      }}
                      className="w-48 bg-slate-900/90 border border-slate-700 rounded-lg pl-8 pr-2.5 py-1 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 font-mono"
                    />
                    <span className="absolute left-2 text-[10px] font-bold font-mono text-indigo-400 select-none">
                      {quickFormulaInput.trim().startsWith("=") ? "fx" : "🔤"}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (quickFormulaInput.trim()) {
                        fillSelection("ALL", quickFormulaInput.trim());
                        setQuickFormulaInput("");
                      }
                    }}
                    disabled={!quickFormulaInput.trim()}
                    className="px-2.5 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white font-medium transition-all text-xs active:scale-95"
                    title="Fill all selected cells (Ctrl+Enter)"
                  >
                    Apply (Ctrl+Enter)
                  </button>

                  <button
                    type="button"
                    onClick={clearSelectionErrors}
                    className="px-2.5 py-1 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white font-medium transition-all text-xs active:scale-95 flex items-center gap-1 shadow-sm"
                    title="Clear any #REF! or #NAME? errors from selected cells"
                  >
                    <span>🧹 Clear Errors</span>
                  </button>
                </div>
              </div>
            )}

            {/* Quick Fill Success Feedback Toast */}
            {quickFillSuccess && (
              <div className="absolute top-14 left-1/2 -translate-x-1/2 z-40 bg-emerald-600/95 text-white text-xs font-medium px-4 py-1.5 rounded-full shadow-lg flex items-center gap-1.5 animate-in fade-in slide-in-from-top-1 duration-150">
                <span>✓</span>
                <span>{quickFillSuccess}</span>
              </div>
            )}

            {/* Permission Warning Toast */}
            {permissionWarning && (
              <div className="absolute top-14 left-1/2 -translate-x-1/2 z-40 bg-amber-600/95 text-white text-xs font-medium px-4 py-1.5 rounded-full shadow-lg flex items-center gap-1.5 animate-in fade-in slide-in-from-top-1 duration-150">
                <span>⚠️</span>
                <span>{permissionWarning}</span>
              </div>
            )}

            {/* Floating Cell Note Sticky Card (Google Sheets instant note display on cell focus) */}
            {activeNote && dismissedNoteRef !== activeNote.cellRef && (
              <aside
                aria-label="Cell Note"
                className="absolute bottom-6 right-6 z-30 w-80 bg-[#fffef0] border-2 border-amber-300 rounded-2xl shadow-2xl p-4 animate-in fade-in zoom-in-95 duration-150"
              >
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-amber-200/80">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-amber-200 text-amber-900 flex items-center justify-center font-bold text-xs shadow-xs">
                      📝
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-extrabold text-amber-950 uppercase tracking-wider">Cell Note</span>
                        <span className="px-1.5 py-0.2 rounded bg-amber-200/80 text-amber-950 font-mono text-[11px] font-bold">
                          {activeNote.cellRef}
                        </span>
                      </div>
                      <p className="text-[10px] text-amber-800/80 mt-0.5">
                        By {activeNote.authorName || "Unknown"}
                        {activeNote.updatedAt ? ` • ${new Date(activeNote.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDismissedNoteRef(activeNote.cellRef)}
                    className="text-amber-800/60 hover:text-amber-950 p-1 rounded-md hover:bg-amber-200/50 transition-colors"
                    title="Dismiss note card (Shift+F2 to edit)"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="py-2.5 text-xs text-amber-950 whitespace-pre-wrap font-sans leading-relaxed max-h-48 overflow-y-auto selection:bg-amber-200">
                  {activeNote.content}
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-amber-200/60 text-[11px]">
                  <button
                    type="button"
                    onClick={handleDeleteNote}
                    className="text-rose-700 hover:text-rose-900 font-semibold flex items-center gap-1 transition-colors"
                    title="Delete Note"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Delete</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsNoteModalOpen(true)}
                    className="px-2.5 py-1 rounded-lg bg-amber-300 hover:bg-amber-400 text-amber-950 font-bold transition-colors flex items-center gap-1 shadow-xs"
                  >
                    <span>✎ Edit Note</span>
                  </button>
                </div>
              </aside>
            )}
          </>
        )}
      </main>

      {/* Cell Note Modal (Shift + F2) */}
      <CellNoteModal
        isOpen={isNoteModalOpen}
        onClose={() => setIsNoteModalOpen(false)}
        cellRef={activeCellCoord.cellRef}
        row={activeCellCoord.row}
        column={activeCellCoord.column}
        sheetId={activeCellCoord.sheetId}
        initialNote={activeNote?.content || ""}
        onSaveNote={handleSaveNote}
        onDeleteNote={handleDeleteNote}
      />

      {/* Cell Comment Inline Popover */}
      <CellCommentPopover
        isOpen={isCommentPopoverOpen}
        onClose={() => setIsCommentPopoverOpen(false)}
        cellRef={activeCellCoord.cellRef}
        row={activeCellCoord.row}
        column={activeCellCoord.column}
        sheetId={activeCellCoord.sheetId}
        workbookId={id}
        onSubmitComment={handleCreateComment}
      />

      {/* Cell Comments Sidebar Drawer */}
      <CellCommentsDrawer
        isOpen={isCommentsDrawerOpen}
        onClose={() => setIsCommentsDrawerOpen(false)}
        comments={comments}
        workbookId={id}
        activeSheetId={activeCellCoord.sheetId}
        currentUserId={currentUser?.id}
        onAddReply={handleAddReply}
        onToggleResolve={handleToggleResolve}
        onDeleteComment={handleDeleteComment}
        onSelectCell={(sId, r, c) => {
          // Convert 0-indexed column number to spreadsheet letter (A, B, ... Z, AA, AB, ...)
          let colLetter = "";
          let n = c + 1;
          while (n > 0) {
            const rem = (n - 1) % 26;
            colLetter = String.fromCharCode(65 + rem) + colLetter;
            n = Math.floor((n - 1) / 26);
          }
          setActiveCellCoord({ sheetId: sId, row: r, column: c, cellRef: `${colLetter}${r + 1}` });
        }}
      />

      {/* Workbook Automations & AppScripts Drawer (only for Copy of Product & PO Master Sheet) */}
      {isTargetAutomationWorkbook && (
        <WorkbookAutomationsDrawer
          isOpen={isAutomationsDrawerOpen}
          onClose={() => setIsAutomationsDrawerOpen(false)}
          workbookId={id}
          activeSheetId={activeCellCoord.sheetId}
          isAdmin={currentUser?.systemRole === "ADMIN"}
          onSelectCell={(sId, r, c) => {
            let colLetter = "";
            let n = c + 1;
            while (n > 0) {
              const rem = (n - 1) % 26;
              colLetter = String.fromCharCode(65 + rem) + colLetter;
              n = Math.floor((n - 1) / 26);
            }
            setActiveCellCoord({ sheetId: sId, row: r, column: c, cellRef: `${colLetter}${r + 1}` });
          }}
          onRunComplete={() => {
            fetchWorkbook(false);
          }}
        />
      )}

      {/* Enterprise Guidebook Modal */}
      <GuidebookModal
        isOpen={isGuidebookOpen}
        onClose={() => setIsGuidebookOpen(false)}
      />

      {/* Studio Import Spreadsheet Modal */}
      {showImportModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white border border-[#e2e7ff] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#e2e7ff] text-[#004ac6] flex items-center justify-center">
                  <Upload className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#131b2e]">Import Spreadsheet</h2>
                  <p className="text-[11px] text-[#505f76]">Import .xlsx, .xls, .csv, or .json file</p>
                </div>
              </div>
              <button onClick={() => setShowImportModal(false)} className="text-[#737686] hover:text-[#131b2e]">
                <X className="h-4 w-4" />
              </button>
            </div>

            {importError && (
              <div className="p-2.5 rounded-lg text-xs bg-rose-50 border border-rose-200 text-rose-700 font-mono">
                {importError}
              </div>
            )}

            <form onSubmit={handleStudioImport} className="space-y-4">
              <div className="border-2 border-dashed border-[#c3c6d7] hover:border-[#004ac6] rounded-xl p-6 text-center cursor-pointer transition-colors bg-[#f8f9ff]">
                <input
                  type="file"
                  id="studio-spreadsheet-file"
                  accept=".xlsx,.xls,.csv,.tsv,.json"
                  onChange={e => {
                    if (e.target.files && e.target.files[0]) {
                      setImportFile(e.target.files[0]);
                      setImportError(null);
                    }
                  }}
                  className="hidden"
                />
                <label htmlFor="studio-spreadsheet-file" className="cursor-pointer block">
                  <FileSpreadsheet className="h-8 w-8 text-[#004ac6] mx-auto mb-2" />
                  {importFile ? (
                    <div>
                      <p className="text-xs font-bold text-[#131b2e]">{importFile.name}</p>
                      <p className="text-[11px] text-emerald-600 font-medium mt-0.5">
                        {(importFile.size / 1024).toFixed(1)} KB — Ready to open
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p className="text-xs font-semibold text-[#131b2e]">Choose an Excel (.xlsx/.xls) or CSV file</p>
                      <p className="text-[11px] text-[#737686] mt-0.5">Preserves all cell styles, background colors, fonts, and formulas</p>
                    </div>
                  )}
                </label>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowImportModal(false);
                    setImportFile(null);
                    setImportError(null);
                  }}
                  className="flex-1 bg-[#f2f3ff] hover:bg-[#e2e7ff] text-[#505f76] py-2 rounded-lg text-xs font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!importFile || isImporting}
                  className="flex-1 bg-[#2563eb] hover:bg-[#1d4ed8] text-white py-2 rounded-lg text-xs font-semibold disabled:opacity-50 transition-all shadow-sm flex items-center justify-center gap-1.5"
                >
                  {isImporting ? "Importing..." : "Open Spreadsheet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
