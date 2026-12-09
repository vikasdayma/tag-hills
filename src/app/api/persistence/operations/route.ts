import { NextRequest, NextResponse } from 'next/server';
import { workbookPersistenceService } from '@/lib/persistence/services/workbook-persistence.service';
import { operationRepository } from '@/lib/persistence/repositories/operation.repository';
import { getSessionFromRequest } from '@/lib/auth/session';
import { canAccessWorkbook } from '@/lib/permissions/engine';
import { prisma } from '@/lib/db/prisma';
import { getEffectivePermissions, resolveCell } from '@/lib/permissions/engine';
import { sanitizeCircularFormula } from '@/lib/formula-utils';

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const workbookId = searchParams.get('workbookId');
    if (!workbookId) return NextResponse.json({ success: false, error: 'workbookId query param is required' }, { status: 400 });

    const hasAccess = await canAccessWorkbook(session.sub, workbookId);
    if (!hasAccess) return NextResponse.json({ success: false, error: 'Access denied' }, { status: 403 });

    const startSeq = parseInt(searchParams.get('startSeq') || '1', 10);
    const endSeq = searchParams.get('endSeq') ? parseInt(searchParams.get('endSeq')!, 10) : undefined;
    const operations = await operationRepository.findBetweenSequences(workbookId, startSeq, endSeq);
    return NextResponse.json({ success: true, data: operations });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Failed to list operations' }, { status: 500 });
  }
}

function extractAffectedCells(payload: any): { sheetId?: string; cells: Array<{ row: number; col: number }> } {
  const sheetId = payload.subUnitId || payload.sheetId || payload.unitId || payload.params?.subUnitId || payload.params?.sheetId;
  const cells: Array<{ row: number; col: number }> = [];

  function parseA1Range(a1: string) {
    const parts = a1.split(':');
    function parseCoord(c: string) {
      const match = c.trim().match(/^([A-Za-z]+)(\d+)$/);
      if (!match) return null;
      const letters = match[1].toUpperCase();
      let col = 0;
      for (let i = 0; i < letters.length; i++) {
        col = col * 26 + (letters.charCodeAt(i) - 64);
      }
      return { row: parseInt(match[2], 10) - 1, col: col - 1 };
    }
    const start = parseCoord(parts[0]);
    if (!start) return;
    const end = parts.length > 1 ? parseCoord(parts[1]) : start;
    if (!end) return;
    for (let r = Math.min(start.row, end.row); r <= Math.max(start.row, end.row); r++) {
      for (let c = Math.min(start.col, end.col); c <= Math.max(start.col, end.col); c++) {
        cells.push({ row: r, col: c });
      }
    }
  }

  const cellValue = payload.cellValue || payload.params?.cellValue;
  if (cellValue && typeof cellValue === 'object') {
    for (const rowKey of Object.keys(cellValue)) {
      const r = parseInt(rowKey, 10);
      if (!isNaN(r)) {
        const rowObj = cellValue[rowKey];
        if (rowObj && typeof rowObj === 'object') {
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
  if (range) {
    if (typeof range === 'string') {
      parseA1Range(range);
    } else if (typeof range === 'object') {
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
  }

  const ranges = payload.ranges || payload.selections || payload.params?.ranges;
  if (Array.isArray(ranges)) {
    for (const rObj of ranges) {
      if (typeof rObj === 'string') {
        parseA1Range(rObj);
      } else if (typeof rObj === 'object' && rObj !== null) {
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

  if (payload.dimension === 'COLUMN' && payload.targetStart !== undefined && payload.targetEnd !== undefined) {
    const maxRow = Math.min(Number(payload.rowCount ?? 1000), 5000);
    for (let c = payload.targetStart; c <= payload.targetEnd; c++) {
      for (let r = 0; r < maxRow; r++) {
        cells.push({ row: r, col: c });
      }
    }
  } else if (payload.dimension === 'ROW' && payload.targetStart !== undefined && payload.targetEnd !== undefined) {
    const maxCol = Math.min(Number(payload.columnCount ?? 100), 1000);
    for (let r = payload.targetStart; r <= payload.targetEnd; r++) {
      for (let c = 0; c < maxCol; c++) {
        cells.push({ row: r, col: c });
      }
    }
  }

  return { sheetId: sheetId ? String(sheetId) : undefined, cells };
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });

    const rawBodyText = await req.text();
    // Enforce 5MB payload limit to prevent DoS/memory exhaustion
    if (rawBodyText.length > 5 * 1024 * 1024) {
      return NextResponse.json({ success: false, error: 'Operation payload exceeds 5MB limit' }, { status: 413 });
    }

    let body: any;
    try {
      body = JSON.parse(rawBodyText);
    } catch {
      return NextResponse.json({ success: false, error: 'Invalid JSON payload' }, { status: 400 });
    }

    if (!body.workbookId || !body.commandId) {
      return NextResponse.json({ success: false, error: 'workbookId and commandId are required' }, { status: 400 });
    }

    // Check basic workbook access
    const hasAccess = await canAccessWorkbook(session.sub, body.workbookId);
    if (!hasAccess) return NextResponse.json({ success: false, error: 'Access denied to workbook' }, { status: 403 });

    // Sanitize any formulas in payload to prevent circular reference loops
    if (body.payload?.cellValue && typeof body.payload.cellValue === "object") {
      for (const rStr of Object.keys(body.payload.cellValue)) {
        const r = parseInt(rStr, 10);
        const rowObj = body.payload.cellValue[rStr];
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
    if (body.payload?.value && typeof body.payload.value === "object" && body.payload.value.f) {
      const r = body.payload.range?.startRow ?? 0;
      const c = body.payload.range?.startColumn ?? 0;
      body.payload.value.f = sanitizeCircularFormula(body.payload.value.f, r, c);
    }

    // For employees: check range/cell-level edit permissions
    if (session.systemRole === 'EMPLOYEE') {
      const userRoles = await prisma.userRole.findMany({ where: { userId: session.sub }, select: { roleId: true } });
      const roleIds = userRoles.map(r => r.roleId);
      const membership = await prisma.workspaceMembership.findFirst({
        where: {
          roleId: { in: roleIds },
          workspace: { workbooks: { some: { workbookId: body.workbookId } } }
        },
        select: { workspaceId: true }
      });

      if (membership?.workspaceId) {
        // If operation was produced by automated script, AppScript, or formula engine calculation, allow update
        const isSystemOrFormulaOp =
          Boolean(body.isAutomation) ||
          Boolean(body.isFormula) ||
          Boolean(body.isSystem) ||
          Boolean(body.payload?.isAutomation) ||
          Boolean(body.payload?.isFormula) ||
          String(body.commandId || "").startsWith("formula.") ||
          String(body.actor || "").toLowerCase().includes("script") ||
          String(body.actor || "").toLowerCase().includes("automation");

        if (!isSystemOrFormulaOp) {
          const payload = body.payload || {};
          const { sheetId, cells } = extractAffectedCells(payload);

        if (cells.length > 0) {
          // Find worksheet DB record
          let worksheetRecord = null;
          if (sheetId) {
            const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sheetId);
            worksheetRecord = await prisma.worksheet.findFirst({
              where: {
                workbookId: body.workbookId,
                ...(isUuid ? { OR: [{ sheetId }, { id: sheetId }] } : { sheetId }),
              },
            });
          }

          if (!worksheetRecord) {
            worksheetRecord = await prisma.worksheet.findFirst({
              where: { workbookId: body.workbookId },
              orderBy: { position: 'asc' }
            });
          }

          if (worksheetRecord) {
            const perms = await getEffectivePermissions(
              session.sub,
              membership.workspaceId,
              body.workbookId,
              worksheetRecord.id
            );

            if (!perms) {
              return NextResponse.json({ success: false, error: 'No access to this worksheet' }, { status: 403 });
            }

            for (const { row, col } of cells) {
              const access = resolveCell(perms, row, col);
              if (access !== 'EDIT') {
                return NextResponse.json({
                  success: false,
                  error: `Operation affects read-only or hidden cells: Cell (${row}, ${col}) has access ${access}`
                }, { status: 403 });
              }
            }
          }
        }
      }
    }
    }

    const baseVersion = typeof body.baseVersion === 'number' ? body.baseVersion : 1;

    const result = await workbookPersistenceService.appendOperation({
      workbookId: body.workbookId,
      commandId: body.commandId,
      operationType: body.operationType || 'MUTATION',
      payload: body.payload || {},
      baseVersion,
      actor: session.username,
    });

    return NextResponse.json({
      success: true,
      data: result,
      operation: result.operation,
      newVersion: result.newVersion,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Failed to append operation' }, { status: 500 });
  }
}
