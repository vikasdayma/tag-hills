import { NextRequest, NextResponse } from "next/server";
import { workbookPersistenceService } from "@/lib/persistence/services/workbook-persistence.service";
import { getSessionFromRequest } from "@/lib/auth/session";
import { canAccessWorkbook, getEffectivePermissions, resolveCell } from "@/lib/permissions/engine";
import { prisma } from "@/lib/db/prisma";
import { sanitizeCircularFormula } from "@/lib/formula-utils";

export const dynamic = "force-dynamic";

function extractAffectedCells(payload: any): { sheetId?: string; cells: Array<{ row: number; col: number }> } {
  const sheetId = payload.subUnitId || payload.sheetId || payload.unitId || payload.params?.subUnitId || payload.params?.sheetId;
  const cells: Array<{ row: number; col: number }> = [];

  const cellValue = payload.cellValue || payload.params?.cellValue;
  if (cellValue && typeof cellValue === "object") {
    for (const rowKey of Object.keys(cellValue)) {
      const r = parseInt(rowKey, 10);
      if (!isNaN(r)) {
        const rowObj = cellValue[rowKey];
        if (rowObj && typeof rowObj === "object") {
          for (const colKey of Object.keys(rowObj)) {
            const c = parseInt(colKey, 10);
            if (!isNaN(c)) {
              cells.push({ row: r, col: c });
            }
          }
        }
      }
    }
  }

  const range = payload.range || payload.params?.range;
  if (range && typeof range === "object") {
    const startRow = range.startRow ?? range.r0 ?? 0;
    const endRow = range.endRow ?? range.r1 ?? startRow;
    const startColumn = range.startColumn ?? range.c0 ?? 0;
    const endColumn = range.endColumn ?? range.c1 ?? startColumn;
    for (let r = startRow; r <= endRow; r++) {
      for (let c = startColumn; c <= endColumn; c++) {
        cells.push({ row: r, col: c });
      }
    }
  }

  const ranges = payload.ranges || payload.selections || payload.params?.ranges;
  if (Array.isArray(ranges)) {
    for (const rObj of ranges) {
      if (typeof rObj === "object" && rObj !== null) {
        const rangeData = rObj.range || rObj;
        const startRow = rangeData.startRow ?? rangeData.r0 ?? 0;
        const endRow = rangeData.endRow ?? rangeData.r1 ?? startRow;
        const startColumn = rangeData.startColumn ?? rangeData.c0 ?? 0;
        const endColumn = rangeData.endColumn ?? rangeData.c1 ?? startColumn;
        for (let r = startRow; r <= endRow; r++) {
          for (let c = startColumn; c <= endColumn; c++) {
            cells.push({ row: r, col: c });
          }
        }
      }
    }
  }

  const row = payload.row ?? payload.params?.row;
  const col = payload.column ?? payload.col ?? payload.params?.column ?? payload.params?.col;
  if (row !== undefined && col !== undefined) {
    cells.push({ row: Number(row), col: Number(col) });
  }

  return { sheetId: sheetId ? String(sheetId) : undefined, cells };
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }

    const rawBodyText = await req.text();
    if (rawBodyText.length > 10 * 1024 * 1024) {
      return NextResponse.json({ success: false, error: "Batch payload exceeds 10MB limit" }, { status: 413 });
    }

    let body: any;
    try {
      body = JSON.parse(rawBodyText);
    } catch {
      return NextResponse.json({ success: false, error: "Invalid JSON payload" }, { status: 400 });
    }

    const { workbookId, operations, baseVersion, clientId } = body;
    if (!workbookId || !Array.isArray(operations) || operations.length === 0) {
      return NextResponse.json({ success: false, error: "workbookId and non-empty operations array are required" }, { status: 400 });
    }

    // Check basic workbook access
    const hasAccess = await canAccessWorkbook(session.sub, workbookId);
    if (!hasAccess) {
      return NextResponse.json({ success: false, error: "Access denied to workbook" }, { status: 403 });
    }

    // Sanitize any formulas in the incoming operations to prevent circular reference loops
    for (const op of operations) {
      if (op.payload?.cellValue && typeof op.payload.cellValue === "object") {
        for (const rStr of Object.keys(op.payload.cellValue)) {
          const r = parseInt(rStr, 10);
          const rowObj = op.payload.cellValue[rStr];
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
      if (op.payload?.value && typeof op.payload.value === "object" && op.payload.value.f) {
        const r = op.payload.range?.startRow ?? 0;
        const c = op.payload.range?.startColumn ?? 0;
        op.payload.value.f = sanitizeCircularFormula(op.payload.value.f, r, c);
      }
    }

    // For employees: validate range/cell permissions across all operations
    if (session.systemRole === "EMPLOYEE") {
      const userRoles = await prisma.userRole.findMany({ where: { userId: session.sub }, select: { roleId: true } });
      const roleIds = userRoles.map(r => r.roleId);
      const membership = await prisma.workspaceMembership.findFirst({
        where: {
          roleId: { in: roleIds },
          workspace: { workbooks: { some: { workbookId } } },
        },
        select: { workspaceId: true },
      });

      if (membership?.workspaceId) {
        // Collect all affected worksheets
        const worksheets = await prisma.worksheet.findMany({
          where: { workbookId },
          select: { id: true, sheetId: true },
        });

        for (const op of operations) {
          // If operation was produced by automated script, AppScript, or formula engine calculation, allow update
          const isSystemOrFormulaOp =
            Boolean(op.isAutomation) ||
            Boolean(op.isFormula) ||
            Boolean(op.isSystem) ||
            Boolean(op.payload?.isAutomation) ||
            Boolean(op.payload?.isFormula) ||
            String(op.commandId || "").startsWith("formula.") ||
            String(op.actor || "").toLowerCase().includes("script") ||
            String(op.actor || "").toLowerCase().includes("automation");

          if (isSystemOrFormulaOp) {
            continue;
          }

          const payload = op.payload || {};
          const { sheetId, cells } = extractAffectedCells(payload);
          if (cells.length > 0) {
            const wsRecord = worksheets.find(w => w.sheetId === sheetId || w.id === sheetId) || worksheets[0];
            if (wsRecord) {
              const perms = await getEffectivePermissions(session.sub, membership.workspaceId, workbookId, wsRecord.id);
              if (!perms) {
                return NextResponse.json({ success: false, error: "No access to this worksheet" }, { status: 403 });
              }
              for (const { row, col } of cells) {
                const access = resolveCell(perms, row, col);
                if (access !== "EDIT") {
                  return NextResponse.json({
                    success: false,
                    error: `Operation affects read-only or hidden cells: Cell (${row}, ${col}) has access ${access}`,
                  }, { status: 403 });
                }
              }
            }
          }
        }
      }
    }

    const bVer = typeof baseVersion === "number" ? baseVersion : 1;

    const result = await workbookPersistenceService.appendOperationsBatch({
      workbookId,
      operations,
      baseVersion: bVer,
      actor: session.username,
      clientId,
    });

    return NextResponse.json({
      success: true,
      newVersion: result.newVersion,
      operationsCount: result.operations.length,
      data: {
        newVersion: result.newVersion,
        operationsCount: result.operations.length,
      },
    });
  } catch (err: any) {
    console.error("Batch operations error:", err);
    return NextResponse.json({ success: false, error: err.message || "Failed to append batch operations" }, { status: 500 });
  }
}
