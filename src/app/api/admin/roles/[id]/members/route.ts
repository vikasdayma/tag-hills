import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getSessionFromRequest } from "@/lib/auth/session";

/**
 * GET /api/admin/roles/[id]/members
 * Returns all employees with this role, including their workspace access and
 * any direct workbook-level assignments within each workspace.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getSessionFromRequest(req);
  if (!session || session.systemRole !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id: roleId } = params;

  // 1. Get role with workspace memberships
  const role = await prisma.role.findUnique({
    where: { id: roleId },
    include: {
      workspaceMemberships: {
        include: {
          workspace: {
            include: {
              workbooks: {
                include: {
                  workbook: {
                    select: { id: true, name: true, unitId: true },
                  },
                },
                orderBy: { position: "asc" },
              },
            },
          },
        },
      },
    },
  });

  if (!role) {
    return NextResponse.json({ error: "Role not found" }, { status: 404 });
  }

  // 2. Get all users with this role
  const userRoles = await prisma.userRole.findMany({
    where: { roleId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          username: true,
          employeeId: true,
          status: true,
          systemRole: true,
        },
      },
    },
  });

  // 3. For each workspace this role grants access to, find per-user workbook assignments
  const workspaceIds = (role.workspaceMemberships as any[]).map((m) => m.workspaceId);
  const userIds = userRoles.map((ur) => ur.userId);

  const allAssignments: any[] = userIds.length > 0 && workspaceIds.length > 0
    ? await prisma.userWorkbookAssignment.findMany({
        where: {
          userId: { in: userIds },
          workspaceId: { in: workspaceIds },
        },
        select: { userId: true, workspaceId: true, workbookId: true },
      })
    : [];

  // 4. Build response per member
  const members = userRoles.map(({ user }) => {
    const workspaceAccess = (role.workspaceMemberships as any[]).map((membership) => {
      const ws = membership.workspace;
      const allWorkbooks = (ws.workbooks || [])
        .filter((wwb: any) => !!wwb.workbook)
        .map((wwb: any) => ({
          id: wwb.workbook.id,
          name: wwb.workbook.name,
          unitId: wwb.workbook.unitId,
        }));

      // Find this user's specific workbook assignments in this workspace
      const assignedWbIds = allAssignments
        .filter((a) => a.userId === user.id && a.workspaceId === ws.id)
        .map((a) => a.workbookId);

      const isRestricted = assignedWbIds.length > 0;
      const accessibleWorkbooks = isRestricted
        ? allWorkbooks.filter((wb: any) => assignedWbIds.includes(wb.id))
        : allWorkbooks;

      return {
        workspaceId: ws.id,
        workspaceName: ws.name,
        totalWorkbooks: allWorkbooks.length,
        isRestricted,
        accessibleWorkbooks,
      };
    });

    return {
      id: user.id,
      name: user.name,
      username: user.username,
      employeeId: user.employeeId,
      status: user.status,
      workspaceAccess,
    };
  });

  return NextResponse.json({
    members,
    workspaces: (role.workspaceMemberships as any[]).map((m) => ({ id: m.workspaceId, name: m.workspace.name })),
  });
}
