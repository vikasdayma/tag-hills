import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { requireAdmin } from '@/lib/auth/require-auth';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const [totalEmployees, activeEmployees, totalRoles, totalWorkspaces, totalWorkbooks, recentAudit] = await Promise.all([
      prisma.user.count({ where: { systemRole: 'EMPLOYEE' } }),
      prisma.user.count({ where: { systemRole: 'EMPLOYEE', status: 'ACTIVE' } }),
      prisma.role.count(),
      prisma.workspace.count(),
      prisma.workbook.count(),
      prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 10 }),
    ]);
    return NextResponse.json({ stats: { totalEmployees, activeEmployees, totalRoles, totalWorkspaces, totalWorkbooks }, recentAudit });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
