import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { requireAdmin } from '@/lib/auth/require-auth';
import { logAudit } from '@/lib/audit/logger';

export async function DELETE(req: NextRequest, { params }: { params: any }) {
  try {
    const session = await requireAdmin(req);
    const { id: workspaceId, workbookId } = params;
    await prisma.workspaceWorkbook.deleteMany({ where: { workspaceId, workbookId } });
    await logAudit({ actorId: session.sub, actorName: session.username, action: 'WORKBOOK_UNASSIGNED', targetType: 'WORKSPACE', targetId: workspaceId, targetDescription: 'Workbook ' + workbookId + ' removed from workspace', metadata: { workbookId } });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
