import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { requireAdmin } from '@/lib/auth/require-auth';
import { logAudit } from '@/lib/audit/logger';

export async function POST(req: NextRequest, { params }: { params: any }) {
  try {
    const session = await requireAdmin(req);
    const { id: workspaceId } = params;
    const { workbookId, displayName, position } = await req.json();
    if (!workbookId) return NextResponse.json({ error: 'workbookId required' }, { status: 400 });

    const link = await prisma.workspaceWorkbook.upsert({
      where: { workspaceId_workbookId: { workspaceId, workbookId } },
      create: { workspaceId, workbookId, displayName, position: position ?? 0 },
      update: { displayName, position },
    });

    await logAudit({ actorId: session.sub, actorName: session.username, action: 'WORKBOOK_ASSIGNED', targetType: 'WORKSPACE', targetId: workspaceId, targetDescription: 'Workbook ' + workbookId + ' assigned to workspace', metadata: { workbookId } });
    return NextResponse.json({ link }, { status: 201 });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
