import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { requireAdmin } from '@/lib/auth/require-auth';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const { searchParams } = new URL(req.url);
    const action = searchParams.get('action');
    const actorId = searchParams.get('actorId');
    const targetType = searchParams.get('targetType');
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 200);
    const skip = parseInt(searchParams.get('skip') || '0');

    const where: any = {};
    if (action) where.action = action;
    if (actorId) where.actorId = actorId;
    if (targetType) where.targetType = targetType;

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: limit, skip }),
      prisma.auditLog.count({ where }),
    ]);

    return NextResponse.json({ logs, total, limit, skip });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
