import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { requireAdmin } from '@/lib/auth/require-auth';
import { logAudit } from '@/lib/audit/logger';

export async function GET(req: NextRequest, { params }: { params: any }) {
  try {
    await requireAdmin(req);
    const { id } = params;
    const workspace = await prisma.workspace.findUnique({
      where: { id },
      include: {
        workbooks: { include: { workbook: { include: { worksheets: { select: { id: true, sheetId: true, name: true, position: true } } } } }, orderBy: { position: 'asc' } },
        memberships: { include: { role: { select: { id: true, name: true, status: true } } } },
      },
    });
    if (!workspace) return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
    return NextResponse.json({ workspace });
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
    const workspace = await prisma.workspace.update({ where: { id }, data: { ...(name && { name }), ...(description !== undefined && { description }), ...(status && { status }) } });
    await logAudit({ actorId: session.sub, actorName: session.username, action: 'WORKSPACE_UPDATED', targetType: 'WORKSPACE', targetId: id, targetDescription: 'Updated workspace ' + workspace.name, metadata: body });
    return NextResponse.json({ success: true, workspace });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: any }) {
  try {
    const session = await requireAdmin(req);
    const { id } = params;
    const ws = await prisma.workspace.findUnique({ where: { id } });
    if (!ws) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    await prisma.workspace.delete({ where: { id } });
    await logAudit({ actorId: session.sub, actorName: session.username, action: 'WORKSPACE_DELETED', targetType: 'WORKSPACE', targetId: id, targetDescription: 'Deleted workspace ' + ws.name });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
