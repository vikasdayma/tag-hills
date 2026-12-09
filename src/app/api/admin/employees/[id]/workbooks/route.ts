import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getSessionFromRequest } from "@/lib/auth/session";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getSessionFromRequest(req);
  if (!session || session.systemRole !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id: userId } = params;

  // 1. Find user's role IDs
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    select: { roleId: true },
  });
  const roleIds = userRoles.map(r => r.roleId);

  // 2. Find workspaces user has access to via role memberships
  const memberships = await prisma.workspaceMembership.findMany({
    where: { roleId: { in: roleIds } },
    include: {
      workspace: {
        include: {
          workbooks: {
            include: {
              workbook: {
                select: {
                  id: true,
                  name: true,
                  unitId: true,
                  currentVersion: true,
                  worksheets: {
                    select: { id: true, sheetId: true, name: true, position: true },
                    orderBy: { position: "asc" },
                  },
                },
              },
            },
            orderBy: { position: "asc" },
          },
        },
      },
    },
  });

  const seenWs = new Set<string>();
  const workspaces = memberships
    .map(m => m.workspace)
    .filter(ws => {
      if (seenWs.has(ws.id)) return false;
      seenWs.add(ws.id);
      return ws.status === "ACTIVE";
    });

  // 3. Find existing direct workbook assignments
  const assignments = await prisma.userWorkbookAssignment.findMany({
    where: { userId },
    select: { workspaceId: true, workbookId: true, allowedWorksheetIds: true },
  });

  const assignedWorkbooksByWorkspace: Record<string, string[]> = {};
  const allowedWorksheetsByWorkbook: Record<string, string[]> = {};
  for (const a of assignments) {
    if (!assignedWorkbooksByWorkspace[a.workspaceId]) {
      assignedWorkbooksByWorkspace[a.workspaceId] = [];
    }
    assignedWorkbooksByWorkspace[a.workspaceId].push(a.workbookId);
    allowedWorksheetsByWorkbook[a.workbookId] = a.allowedWorksheetIds || [];
  }

  const formattedWorkspaces = workspaces.map(ws => ({
    id: ws.id,
    name: ws.name,
    description: ws.description,
    workbooks: (ws.workbooks || [])
      .filter(wwb => !!wwb.workbook)
      .map(wwb => ({
        id: wwb.workbook.id,
        name: wwb.displayName || wwb.workbook.name,
        unitId: wwb.workbook.unitId,
        worksheets: (wwb.workbook.worksheets || []).map(ws => ({
          id: ws.id,
          sheetId: ws.sheetId,
          name: ws.name,
        })),
        allowedWorksheetIds: allowedWorksheetsByWorkbook[wwb.workbook.id] || [],
      })),
    assignedWorkbookIds: assignedWorkbooksByWorkspace[ws.id] || [],
    isRestricted: (assignedWorkbooksByWorkspace[ws.id] || []).length > 0,
  }));

  return NextResponse.json({
    workspaces: formattedWorkspaces,
  });
}

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getSessionFromRequest(req);
  if (!session || session.systemRole !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id: userId } = params;

  try {
    const body = await req.json();
    const { workspaceId, workbookIds, assignments } = body as {
      workspaceId: string;
      workbookIds?: string[]; // legacy list of workbook IDs
      assignments?: Array<{
        workbookId: string;
        allowedWorksheetIds?: string[]; // list of specific sheet IDs (empty = all sheets)
      }>;
    };

    if (!workspaceId) {
      return NextResponse.json({ error: "workspaceId is required" }, { status: 400 });
    }

    // Remove existing assignments for this (userId, workspaceId)
    await prisma.userWorkbookAssignment.deleteMany({
      where: { userId, workspaceId },
    });

    // If structured assignments provided, insert new assignments with allowedWorksheetIds
    if (Array.isArray(assignments) && assignments.length > 0) {
      await prisma.userWorkbookAssignment.createMany({
        data: assignments.map(a => ({
          userId,
          workspaceId,
          workbookId: a.workbookId,
          allowedWorksheetIds: Array.isArray(a.allowedWorksheetIds) ? a.allowedWorksheetIds : [],
          assignedBy: session.sub,
        })),
      });
    } else if (Array.isArray(workbookIds) && workbookIds.length > 0) {
      await prisma.userWorkbookAssignment.createMany({
        data: workbookIds.map(wbId => ({
          userId,
          workspaceId,
          workbookId: wbId,
          allowedWorksheetIds: [],
          assignedBy: session.sub,
        })),
      });
    }

    // Log audit action
    await prisma.auditLog.create({
      data: {
        actorId: session.sub,
        actorName: session.username,
        action: "EMPLOYEE_WORKBOOK_ASSIGNMENT_UPDATED",
        targetType: "USER",
        targetId: userId,
        targetDescription: `Updated spreadsheet and worksheet assignments for workspace ${workspaceId}`,
        metadata: { workspaceId, workbookIds, assignments },
      },
    });

    return NextResponse.json({
      success: true,
      message: "Spreadsheet and worksheet assignments updated successfully",
    });
  } catch (error: any) {
    console.error("Failed to update workbook assignments:", error);
    return NextResponse.json({ error: error.message || "Failed to update assignments" }, { status: 500 });
  }
}
