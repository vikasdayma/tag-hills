import { prisma } from "@/lib/db/prisma";
import type { AccessLevel, EffectivePermissions, WorkspaceAccess } from "./types";

const RESTRICTIVENESS: Record<AccessLevel, number> = {
  EDIT: 0,
  VIEW: 1,
  HIDDEN: 2,
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function resolveWorkbookUuid(idOrUnitId: string): Promise<string | null> {
  if (!idOrUnitId) return null;
  if (UUID_REGEX.test(idOrUnitId)) return idOrUnitId;
  const wb = await prisma.workbook.findFirst({
    where: { unitId: idOrUnitId },
    select: { id: true },
  });
  return wb?.id || idOrUnitId;
}

function mostRestrictive(a: AccessLevel, b: AccessLevel): AccessLevel {
  return RESTRICTIVENESS[a] >= RESTRICTIVENESS[b] ? a : b;
}

function isWorksheetAccessible(perms: EffectivePermissions | null): boolean {
  if (!perms) return false;
  if (perms.defaultAccess !== "HIDDEN") return true;
  // Has explicit column access
  if (Object.values(perms.columns).some(a => a !== "HIDDEN")) return true;
  // Has explicit row access
  if (perms.rows.some(r => r.access !== "HIDDEN")) return true;
  // Has explicit cell access
  if (Object.values(perms.cells).some(a => a !== "HIDDEN")) return true;
  return false;
}

export async function getAccessibleWorkspaces(userId: string): Promise<WorkspaceAccess[]> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { systemRole: true } });
  if (!user) return [];

  if (user.systemRole === "ADMIN") {
    const workspaces = await prisma.workspace.findMany({
      where: { status: "ACTIVE" },
      include: {
        workbooks: {
          include: {
            workbook: { include: { worksheets: { select: { id: true, sheetId: true, name: true } } } },
          },
          orderBy: { position: "asc" },
        },
      },
    });

    const result: WorkspaceAccess[] = [];
    for (const ws of workspaces) {
      if (!ws.workbooks || ws.workbooks.length === 0) {
        result.push({
          workspaceId: ws.id,
          workspaceName: ws.name,
          workbookId: "",
          workbookName: "No workbooks assigned",
          worksheetAccess: [],
        });
        continue;
      }
      for (const wwb of ws.workbooks) {
        if (!wwb.workbook) continue;
        result.push({
          workspaceId: ws.id,
          workspaceName: ws.name,
          workbookId: wwb.workbook.id,
          workbookName: wwb.displayName || wwb.workbook.name,
          worksheetAccess: (wwb.workbook.worksheets || []).map((sh: any) => ({
            worksheetId: sh.id,
            sheetId: sh.sheetId,
            name: sh.name,
            hasAccess: true,
          })),
        });
      }
    }
    return result;
  }

  // Employee resolution
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    select: { roleId: true },
  });
  const roleIds = userRoles.map(r => r.roleId);
  if (roleIds.length === 0) return [];

  const memberships = await prisma.workspaceMembership.findMany({
    where: { roleId: { in: roleIds } },
    include: {
      workspace: {
        include: {
          workbooks: {
            include: {
              workbook: { include: { worksheets: { select: { id: true, sheetId: true, name: true } } } },
            },
            orderBy: { position: "asc" },
          },
        },
      },
    },
  });

  const seen = new Set<string>();
  const workspaces = memberships
    .map(m => m.workspace)
    .filter(ws => {
      if (seen.has(ws.id)) return false;
      seen.add(ws.id);
      return ws.status === "ACTIVE";
    });

  const userAssignments = await prisma.userWorkbookAssignment.findMany({
    where: { userId },
    select: { workspaceId: true, workbookId: true, allowedWorksheetIds: true },
  });
  const assignmentsByWorkspace = new Map<string, Set<string>>();
  const allowedSheetsByWorkbook = new Map<string, Set<string>>();
  for (const ua of userAssignments) {
    if (!assignmentsByWorkspace.has(ua.workspaceId)) {
      assignmentsByWorkspace.set(ua.workspaceId, new Set());
    }
    assignmentsByWorkspace.get(ua.workspaceId)!.add(ua.workbookId);
    if (Array.isArray(ua.allowedWorksheetIds) && ua.allowedWorksheetIds.length > 0) {
      allowedSheetsByWorkbook.set(ua.workbookId, new Set(ua.allowedWorksheetIds));
    }
  }

  const result: WorkspaceAccess[] = [];

  for (const ws of workspaces) {
    const assignedWbSet = assignmentsByWorkspace.get(ws.id);
    const targetWorkbooks = assignedWbSet
      ? (ws.workbooks || []).filter(wwb => wwb.workbook && assignedWbSet.has(wwb.workbook.id))
      : ws.workbooks || [];

    if (targetWorkbooks.length === 0) continue;

    // Batch query: load ALL permission policies for this user's roles in this workspace once
    const allWorkspacePolicies = await prisma.permissionPolicy.findMany({
      where: {
        roleId: { in: roleIds },
        workspaceId: ws.id,
      },
      include: { rules: true },
      orderBy: { createdAt: "asc" },
    });

    for (const wwb of targetWorkbooks) {
      if (!wwb.workbook) continue;

      const allowedWorksheets: Array<{
        worksheetId: string;
        sheetId: string;
        name: string;
        hasAccess: boolean;
      }> = [];

      const directAllowedSheetSet = allowedSheetsByWorkbook.get(wwb.workbook.id);

      for (const sh of wwb.workbook.worksheets || []) {
        if (directAllowedSheetSet && directAllowedSheetSet.size > 0) {
          if (!directAllowedSheetSet.has(sh.id) && !directAllowedSheetSet.has(sh.sheetId)) {
            continue;
          }
        }
        const perms = resolvePermissionsFromPolicies(
          allWorkspacePolicies,
          wwb.workbook.id,
          sh.id
        );
        if (isWorksheetAccessible(perms)) {
          allowedWorksheets.push({
            worksheetId: sh.id,
            sheetId: sh.sheetId,
            name: sh.name,
            hasAccess: true,
          });
        }
      }

      // Only expose the workbook in the workspace if at least one worksheet is accessible
      if (allowedWorksheets.length > 0) {
        result.push({
          workspaceId: ws.id,
          workspaceName: ws.name,
          workbookId: wwb.workbook.id,
          workbookName: wwb.displayName || wwb.workbook.name,
          worksheetAccess: allowedWorksheets,
        });
      }
    }
  }

  return result;
}

/**
 * Pure helper to compute EffectivePermissions from an already-loaded array of policies
 * without issuing any database queries.
 */
export function resolvePermissionsFromPolicies(
  policies: any[],
  workbookId: string,
  worksheetDbId: string
): EffectivePermissions {
  const relevantPolicies = policies.filter(
    (p) =>
      (p.workbookId === null && p.worksheetId === null) ||
      (p.workbookId === workbookId && p.worksheetId === null) ||
      (p.workbookId === workbookId && p.worksheetId === worksheetDbId)
  );

  if (relevantPolicies.length === 0) {
    return {
      workbookId,
      worksheetId: worksheetDbId,
      defaultAccess: "EDIT",
      columns: {},
      rows: [],
      cells: {},
    };
  }

  const getScore = (p: any) => (p.worksheetId ? 3 : p.workbookId ? 2 : 1);
  const maxScore = Math.max(...relevantPolicies.map(getScore));
  const activePolicies = relevantPolicies.filter((p) => getScore(p) === maxScore);

  let defaultAccess: AccessLevel | null = null;
  const columns: Record<number, AccessLevel> = {};
  const rowRules: Array<{ start: number; end: number; access: AccessLevel }> = [];
  const cells: Record<string, AccessLevel> = {};

  for (const policy of activePolicies) {
    const policyDefault = policy.defaultAccess as AccessLevel;
    if (defaultAccess === null) {
      defaultAccess = policyDefault;
    } else {
      defaultAccess = mostRestrictive(defaultAccess, policyDefault);
    }

    for (const rule of policy.rules) {
      const access = rule.access as AccessLevel;
      if (rule.dimension === "COLUMN") {
        for (let col = rule.targetStart; col <= rule.targetEnd; col++) {
          if (columns[col] === undefined) {
            columns[col] = access;
          } else {
            columns[col] = mostRestrictive(columns[col], access);
          }
        }
      } else if (rule.dimension === "ROW") {
        rowRules.push({ start: rule.targetStart, end: rule.targetEnd, access });
      } else if (rule.dimension === "CELL") {
        const key = `${rule.targetStart},${rule.targetEnd}`;
        if (cells[key] === undefined) {
          cells[key] = access;
        } else {
          cells[key] = mostRestrictive(cells[key], access);
        }
      }
    }
  }

  return {
    workbookId,
    worksheetId: worksheetDbId,
    defaultAccess: defaultAccess || "HIDDEN",
    columns,
    rows: rowRules,
    cells,
  };
}

export async function getEffectivePermissions(
  userId: string,
  workspaceId: string,
  workbookId: string,
  worksheetDbId: string
): Promise<EffectivePermissions | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { systemRole: true } });
  if (!user) return null;

  if (user.systemRole === "ADMIN") {
    return {
      workbookId,
      worksheetId: worksheetDbId,
      defaultAccess: "EDIT",
      columns: {},
      rows: [],
      cells: {},
    };
  }

  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    select: { roleId: true },
  });
  const roleIds = userRoles.map(r => r.roleId);
  if (roleIds.length === 0) return null;

  const hasMembership = await prisma.workspaceMembership.findFirst({
    where: { roleId: { in: roleIds }, workspaceId },
  });
  if (!hasMembership) return null;

  const policies = await prisma.permissionPolicy.findMany({
    where: {
      roleId: { in: roleIds },
      workspaceId,
      OR: [
        { workbookId: null, worksheetId: null },
        { workbookId, worksheetId: null },
        { workbookId, worksheetId: worksheetDbId },
      ],
    },
    include: { rules: true },
    orderBy: { createdAt: "asc" },
  });

  if (policies.length === 0) {
    // Default fallback when membership exists but no explicit policy configured
    return {
      workbookId,
      worksheetId: worksheetDbId,
      defaultAccess: "EDIT",
      columns: {},
      rows: [],
      cells: {},
    };
  }

  // Find max specificity score:
  // 3: Worksheet-specific (worksheetId matches)
  // 2: Workbook-wide (workbookId matches, worksheetId null)
  // 1: Workspace-wide (both null)
  const getScore = (p: any) => (p.worksheetId ? 3 : p.workbookId ? 2 : 1);
  const maxScore = Math.max(...policies.map(getScore));
  const activePolicies = policies.filter((p) => getScore(p) === maxScore);

  let defaultAccess: AccessLevel | null = null;
  const columns: Record<number, AccessLevel> = {};
  const rowRules: Array<{ start: number; end: number; access: AccessLevel }> = [];
  const cells: Record<string, AccessLevel> = {};

  for (const policy of activePolicies) {
    const policyDefault = policy.defaultAccess as AccessLevel;
    if (defaultAccess === null) {
      defaultAccess = policyDefault;
    } else {
      defaultAccess = mostRestrictive(defaultAccess, policyDefault);
    }

    for (const rule of policy.rules) {
      const access = rule.access as AccessLevel;
      if (rule.dimension === "COLUMN") {
        for (let col = rule.targetStart; col <= rule.targetEnd; col++) {
          if (columns[col] === undefined) {
            columns[col] = access;
          } else {
            columns[col] = mostRestrictive(columns[col], access);
          }
        }
      } else if (rule.dimension === "ROW") {
        rowRules.push({ start: rule.targetStart, end: rule.targetEnd, access });
      } else if (rule.dimension === "CELL") {
        const key = `${rule.targetStart},${rule.targetEnd}`;
        if (cells[key] === undefined) {
          cells[key] = access;
        } else {
          cells[key] = mostRestrictive(cells[key], access);
        }
      }
    }
  }

  return {
    workbookId,
    worksheetId: worksheetDbId,
    defaultAccess: defaultAccess || "HIDDEN",
    columns,
    rows: rowRules,
    cells,
  };
}

export function resolveCell(perms: EffectivePermissions, row: number, col: number): AccessLevel {
  const cellKey = `${row},${col}`;
  // 1. Explicit cell override (highest priority)
  if (perms.cells[cellKey] !== undefined) return perms.cells[cellKey];

  // 2. Explicit row rule
  let matchedRowAccess: AccessLevel | undefined;
  for (const rowRule of perms.rows) {
    if (row >= rowRule.start && row <= rowRule.end) {
      matchedRowAccess =
        matchedRowAccess === undefined
          ? rowRule.access
          : mostRestrictive(matchedRowAccess, rowRule.access);
    }
  }

  // 3. Explicit column rule
  const colAccess = perms.columns[col];

  if (matchedRowAccess !== undefined && colAccess !== undefined) {
    return mostRestrictive(matchedRowAccess, colAccess);
  }
  if (matchedRowAccess !== undefined) return matchedRowAccess;
  if (colAccess !== undefined) return colAccess;

  // 4. Default access
  return perms.defaultAccess;
}

export async function canEditCell(
  userId: string,
  workspaceId: string,
  workbookId: string,
  worksheetDbId: string,
  row: number,
  col: number
): Promise<boolean> {
  const perms = await getEffectivePermissions(userId, workspaceId, workbookId, worksheetDbId);
  if (!perms) return false;
  return resolveCell(perms, row, col) === "EDIT";
}

export function validateRangeEdit(
  perms: EffectivePermissions,
  cells: Array<{ row: number; col: number }>
): { allowed: boolean; deniedCell?: { row: number; col: number; access: AccessLevel } } {
  for (const { row, col } of cells) {
    const access = resolveCell(perms, row, col);
    if (access !== "EDIT") {
      return { allowed: false, deniedCell: { row, col, access } };
    }
  }
  return { allowed: true };
}

export async function getWorkbookEffectivePermissions(
  userId: string,
  workspaceId: string,
  workbookId: string
): Promise<Record<string, EffectivePermissions>> {
  const resolvedWorkbookId = (await resolveWorkbookUuid(workbookId)) || workbookId;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { systemRole: true } });
  const worksheets = await prisma.worksheet.findMany({
    where: { workbookId: resolvedWorkbookId },
    select: { id: true, sheetId: true },
  });

  const result: Record<string, EffectivePermissions> = {};

  for (const ws of worksheets) {
    if (user?.systemRole === "ADMIN") {
      result[ws.sheetId] = {
        workbookId: resolvedWorkbookId,
        worksheetId: ws.id,
        defaultAccess: "EDIT",
        columns: {},
        rows: [],
        cells: {},
      };
    } else {
      const perms = await getEffectivePermissions(userId, workspaceId, resolvedWorkbookId, ws.id);
      if (perms) {
        result[ws.sheetId] = perms;
        result[ws.id] = perms;
      } else {
        const defaultPerms: EffectivePermissions = {
          workbookId: resolvedWorkbookId,
          worksheetId: ws.id,
          defaultAccess: "HIDDEN",
          columns: {},
          rows: [],
          cells: {},
        };
        result[ws.sheetId] = defaultPerms;
        result[ws.id] = defaultPerms;
      }
    }
  }

  return result;
}

export async function filterWorkbookData(
  userId: string,
  workspaceId: string,
  workbookId: string,
  rawData: any
): Promise<any> {
  const resolvedWorkbookId = (await resolveWorkbookUuid(workbookId)) || workbookId;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { systemRole: true } });
  if (!user) return rawData;
  if (user.systemRole === "ADMIN") return rawData;

  if (!rawData?.sheets) return rawData;

  const worksheets = await prisma.worksheet.findMany({
    where: { workbookId: resolvedWorkbookId },
    select: { id: true, sheetId: true },
  });

  // Check direct worksheet assignment restriction for this user and workbook
  const directAssignment = await prisma.userWorkbookAssignment.findFirst({
    where: { userId, workbookId: resolvedWorkbookId },
    select: { allowedWorksheetIds: true },
  });

  const specificAllowedSheets =
    Array.isArray(directAssignment?.allowedWorksheetIds) && directAssignment.allowedWorksheetIds.length > 0
      ? new Set(directAssignment.allowedWorksheetIds)
      : null;

  const filteredSheets: Record<string, any> = {};

  for (const [sheetKey, sheetData] of Object.entries<any>(rawData.sheets)) {
    const wsRecord = worksheets.find(ws => ws.sheetId === sheetKey || ws.id === sheetKey);

    // If direct worksheet restriction is active, drop any sheet not explicitly allowed
    if (specificAllowedSheets && specificAllowedSheets.size > 0) {
      const isAllowed =
        (wsRecord && (specificAllowedSheets.has(wsRecord.id) || specificAllowedSheets.has(wsRecord.sheetId))) ||
        specificAllowedSheets.has(sheetKey);

      if (!isAllowed) {
        continue;
      }
    }

    if (!wsRecord) {
      filteredSheets[sheetKey] = sheetData;
      continue;
    }

    const perms = await getEffectivePermissions(userId, workspaceId, workbookId, wsRecord.id);

    // If no permission or sheet is entirely hidden, drop the sheet from employee's workbook
    if (!isWorksheetAccessible(perms)) {
      continue;
    }

    const rawCellData = sheetData.cellData || {};
    const filteredCellData: Record<string, Record<string, any>> = {};
    const columnData: Record<string, any> = { ...(sheetData.columnData || {}) };

    const row0 = rawCellData["0"] || rawCellData[0] || {};
    const maxCols = Math.max(sheetData.columnCount || 6, Object.keys(row0).length, 6);

    for (let c = 0; c < maxCols; c++) {
      let isEntireColHidden = false;
      if (perms) {
        const colRule = perms.columns[c] ?? (perms.columns as any)[String(c)];
        if (colRule !== undefined) {
          isEntireColHidden = colRule === "HIDDEN";
        } else {
          isEntireColHidden = perms.defaultAccess === "HIDDEN";
        }
      }
      if (isEntireColHidden) {
        columnData[c] = { ...(columnData[c] || {}), hd: 1, w: 0 };
        columnData[String(c)] = { ...(columnData[String(c)] || {}), hd: 1, w: 0 };
      }
    }

    for (const [rowKey, rowObj] of Object.entries<any>(rawCellData)) {
      const row = parseInt(rowKey, 10);
      filteredCellData[rowKey] = {};

      for (const [colKey, cellValue] of Object.entries<any>(rowObj)) {
        const col = parseInt(colKey, 10);
        const access = perms ? resolveCell(perms, row, col) : "EDIT";

        if (access === "HIDDEN") {
          // Strictly redact hidden cell content from the client JSON
          filteredCellData[rowKey][colKey] = {};
        } else {
          // Preserve full cell value, formula, styles, number format
          filteredCellData[rowKey][colKey] = cellValue;
        }
      }
    }

    filteredSheets[sheetKey] = {
      ...sheetData,
      columnData,
      cellData: filteredCellData,
    };
  }

  // Synchronize sheetOrder to only include viewable sheets
  const rawSheetOrder = Array.isArray(rawData.sheetOrder) ? rawData.sheetOrder : Object.keys(rawData.sheets || {});
  const filteredSheetOrder = rawSheetOrder.filter((id: string) => !!filteredSheets[id]);

  return {
    ...rawData,
    sheets: filteredSheets,
    sheetOrder: filteredSheetOrder,
  };
}

export async function canAccessWorkbook(userId: string, workbookId: string): Promise<boolean> {
  const resolvedWorkbookId = (await resolveWorkbookUuid(workbookId)) || workbookId;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { systemRole: true } });
  if (!user) return false;
  if (user.systemRole === "ADMIN") return true;

  const workspaceWorkbooks = await prisma.workspaceWorkbook.findMany({
    where: { workbookId: resolvedWorkbookId },
    select: { workspaceId: true },
  });
  // If workbook is standalone (not assigned to any workspace), allow authenticated user access
  if (workspaceWorkbooks.length === 0) return true;

  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    select: { roleId: true },
  });
  const roleIds = userRoles.map(r => r.roleId);
  if (roleIds.length === 0) return false;

  const workspaceIds = workspaceWorkbooks.map(w => w.workspaceId);

  const membership = await prisma.workspaceMembership.findFirst({
    where: { roleId: { in: roleIds }, workspaceId: { in: workspaceIds } },
  });
  if (!membership) return false;

  // Check direct employee workbook assignment
  const userAssignments = await prisma.userWorkbookAssignment.findMany({
    where: { userId, workspaceId: { in: workspaceIds } },
    select: { workspaceId: true, workbookId: true },
  });

  if (userAssignments.length > 0) {
    const isExplicitlyAssigned = userAssignments.some(ua => ua.workbookId === resolvedWorkbookId);
    if (!isExplicitlyAssigned) {
      const restrictedWorkspaceIds = new Set(userAssignments.map(ua => ua.workspaceId));
      const hasUnrestrictedWorkspace = workspaceIds.some(wsId => !restrictedWorkspaceIds.has(wsId));
      if (!hasUnrestrictedWorkspace) {
        return false;
      }
    }
  }

  // Verify at least one worksheet is accessible
  const worksheets = await prisma.worksheet.findMany({
    where: { workbookId: resolvedWorkbookId },
    select: { id: true },
  });

  if (worksheets.length === 0) return true;

  // Batch query policies once for this workspace
  const policies = await prisma.permissionPolicy.findMany({
    where: {
      roleId: { in: roleIds },
      workspaceId: membership.workspaceId,
    },
    include: { rules: true },
    orderBy: { createdAt: "asc" },
  });

  for (const ws of worksheets) {
    const perms = resolvePermissionsFromPolicies(policies, resolvedWorkbookId, ws.id);
    if (isWorksheetAccessible(perms)) {
      return true;
    }
  }

  return false;
}
