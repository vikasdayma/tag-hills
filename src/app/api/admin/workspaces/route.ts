import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { requireAdmin } from '@/lib/auth/require-auth';
import { logAudit } from '@/lib/audit/logger';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "100", 10)));
    const search = searchParams.get("search")?.trim();

    const where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ];
    }

    const [total, workspaces] = await Promise.all([
      prisma.workspace.count({ where }),
      prisma.workspace.findMany({
        where,
        include: {
          workbooks: {
            include: {
              workbook: {
                select: {
                  id: true,
                  name: true,
                  worksheets: {
                    select: { id: true, sheetId: true, name: true, position: true },
                    orderBy: { position: 'asc' },
                  },
                },
              },
            },
          },
          memberships: { include: { role: { select: { id: true, name: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return NextResponse.json({
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      workspaces,
    });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireAdmin(req);
    const { name, description } = await req.json();
    if (!name) return NextResponse.json({ error: 'name required' }, { status: 400 });
    const workspace = await prisma.workspace.create({ data: { name, description } });
    await logAudit({ actorId: session.sub, actorName: session.username, action: 'WORKSPACE_CREATED', targetType: 'WORKSPACE', targetId: workspace.id, targetDescription: 'Created workspace ' + name });
    return NextResponse.json({ workspace }, { status: 201 });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
