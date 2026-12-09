import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { requireAdmin } from '@/lib/auth/require-auth';
import { logAudit } from '@/lib/audit/logger';

export async function GET(req: NextRequest, { params }: { params: any }) {
  try {
    await requireAdmin(req);
    const { id: workspaceId } = params;
    const memberships = await prisma.workspaceMembership.findMany({
      where: { workspaceId },
      include: {
        role: {
          select: { id: true, name: true, description: true, status: true },
        },
      },
    });
    return NextResponse.json({ success: true, roles: memberships.map(m => m.role) });
  } catch (err: any) {
    console.error("GET /api/admin/workspaces/[id]/roles error:", err);
    if (err.statusCode) return err.toResponse();
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: any }) {
  try {
    const session = await requireAdmin(req);
    const { id: workspaceId } = params;
    const { roleId } = await req.json();
    if (!roleId) return NextResponse.json({ error: 'roleId required' }, { status: 400 });
    await prisma.workspaceMembership.upsert({
      where: { roleId_workspaceId: { roleId, workspaceId } },
      create: { roleId, workspaceId },
      update: {},
    });
    await logAudit({ actorId: session.sub, actorName: session.username, action: 'WORKSPACE_ROLE_ADDED', targetType: 'WORKSPACE', targetId: workspaceId, targetDescription: 'Role ' + roleId + ' granted access to workspace', metadata: { roleId } });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("POST /api/admin/workspaces/[id]/roles error:", err);
    if (err.statusCode) return err.toResponse();
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
