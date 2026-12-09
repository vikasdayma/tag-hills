import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { requireAdmin } from '@/lib/auth/require-auth';
import { logAudit } from '@/lib/audit/logger';

export async function GET(req: NextRequest, { params }: { params: any }) {
  try {
    await requireAdmin(req);
    const { id } = params;
    const role = await prisma.role.findUnique({
      where: { id },
      include: {
        userRoles: { include: { user: { select: { id: true, name: true, username: true } } } },
        permissionPolicies: { include: { rules: true }, orderBy: { createdAt: 'desc' } },
        workspaceMemberships: { include: { workspace: { select: { id: true, name: true } } } },
      },
    });
    if (!role) return NextResponse.json({ error: 'Role not found' }, { status: 404 });

    const enrichedPolicies = await Promise.all(
      role.permissionPolicies.map(async (pol) => {
        let workspaceName = "Unknown Workspace";
        let workbookName = pol.workbookId ? "Unknown Workbook" : "All Workbooks";
        let worksheetName = pol.worksheetId ? "Unknown Worksheet" : "All Worksheets";

        if (pol.workspaceId) {
          const ws = await prisma.workspace.findUnique({
            where: { id: pol.workspaceId },
            select: { name: true },
          });
          if (ws) workspaceName = ws.name;
        }

        if (pol.workbookId) {
          const wb = await prisma.workbook.findUnique({
            where: { id: pol.workbookId },
            select: { name: true },
          });
          if (wb) workbookName = wb.name;
        }

        if (pol.worksheetId) {
          const wsheet = await prisma.worksheet.findUnique({
            where: { id: pol.worksheetId },
            select: { name: true },
          });
          if (wsheet) worksheetName = wsheet.name;
        }

        return {
          ...pol,
          workspaceName,
          workbookName,
          worksheetName,
        };
      })
    );

    return NextResponse.json({ role: { ...role, permissionPolicies: enrichedPolicies } });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, { params }: { params: any }) {
  try {
    const session = await requireAdmin(req);
    const { id } = params;
    const body = await req.json();
    const { name, description, status } = body;
    const role = await prisma.role.update({ where: { id }, data: { ...(name && { name }), ...(description !== undefined && { description }), ...(status && { status }) } });
    await logAudit({ actorId: session.sub, actorName: session.username, action: 'ROLE_UPDATED', targetType: 'ROLE', targetId: id, targetDescription: 'Updated role ' + role.name, metadata: body });
    return NextResponse.json({ success: true, role });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: any }) {
  try {
    const session = await requireAdmin(req);
    const { id } = params;
    const role = await prisma.role.findUnique({ where: { id } });
    if (!role) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    await prisma.role.delete({ where: { id } });
    await logAudit({ actorId: session.sub, actorName: session.username, action: 'ROLE_DELETED', targetType: 'ROLE', targetId: id, targetDescription: 'Deleted role ' + role.name });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
