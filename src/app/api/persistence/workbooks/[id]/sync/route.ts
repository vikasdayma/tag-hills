import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session";
import { canAccessWorkbook, getWorkbookEffectivePermissions, resolveWorkbookUuid } from "@/lib/permissions/engine";
import { workbookRepository } from "@/lib/persistence/repositories/workbook.repository";
import { operationRepository } from "@/lib/persistence/repositories/operation.repository";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const rawId = params.id;
    if (!rawId) {
      return NextResponse.json({ success: false, error: "Workbook ID is required" }, { status: 400 });
    }

    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }

    const workbookId = (await resolveWorkbookUuid(rawId)) || rawId;

    const hasAccess = await canAccessWorkbook(session.sub, workbookId);
    if (!hasAccess) {
      return NextResponse.json({ success: false, error: "Access denied" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const sinceVersion = parseInt(searchParams.get("sinceVersion") || "0", 10);

    const workbook = await workbookRepository.findById(workbookId);
    if (!workbook) {
      return NextResponse.json({ success: false, error: "Workbook not found" }, { status: 404 });
    }

    const currentVersion = workbook.currentVersion;

    if (currentVersion <= sinceVersion) {
      return NextResponse.json({
        success: true,
        hasUpdates: false,
        currentVersion,
        operations: [],
        data: {
          currentVersion,
          operations: [],
          effectivePermissions: undefined,
        },
      });
    }

    // There are new operations since the client's last known version
    const missedOps = await operationRepository.findBetweenSequences(
      workbookId,
      sinceVersion + 1,
      currentVersion
    );

    // Also fetch permissions if employee
    let effectivePermissions = undefined;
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
        effectivePermissions = await getWorkbookEffectivePermissions(session.sub, membership.workspaceId, workbookId);
      }
    }

    return NextResponse.json({
      success: true,
      hasUpdates: missedOps.length > 0,
      currentVersion,
      operations: missedOps,
      data: {
        currentVersion,
        operations: missedOps,
        effectivePermissions,
      },
      effectivePermissions,
    });
  } catch (err: any) {
    console.error("Delta sync error:", err);
    return NextResponse.json({ success: false, error: err.message || "Failed to sync" }, { status: 500 });
  }
}
