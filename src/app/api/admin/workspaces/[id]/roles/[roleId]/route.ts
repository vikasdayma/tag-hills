import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { requireAdmin } from '@/lib/auth/require-auth';
import { logAudit } from '@/lib/audit/logger';

export async function DELETE(req: NextRequest, { params }: { params: any }) {
  try {
    const session = await requireAdmin(req);
    const { id: workspaceId, roleId } = params;
    await prisma.workspaceMembership.deleteMany({ where: { workspaceId, roleId } });
    await logAudit({ actorId: session.sub, actorName: session.username, action: 'WORKSPACE_ROLE_REMOVED', targetType: 'WORKSPACE', targetId: workspaceId, targetDescription: 'Role ' + roleId + ' removed from workspace', metadata: { roleId } });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
