import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth/session';
import { getAccessibleWorkspaces } from '@/lib/permissions/engine';

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  const workspaces = await getAccessibleWorkspaces(session.sub);
  return NextResponse.json({ workspaces });
}
