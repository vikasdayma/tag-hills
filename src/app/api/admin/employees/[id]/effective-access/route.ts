import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/require-auth';
import { getAccessibleWorkspaces } from '@/lib/permissions/engine';

export async function GET(req: NextRequest, { params }: { params: any }) {
  try {
    await requireAdmin(req);
    const { id } = params;
    const workspaces = await getAccessibleWorkspaces(id);
    return NextResponse.json({ workspaces });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
