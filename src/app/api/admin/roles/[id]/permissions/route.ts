import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { requireAdmin } from '@/lib/auth/require-auth';
import { logAudit } from '@/lib/audit/logger';
import { workbookEventBus } from '@/lib/persistence/events/workbook-event-bus';

export async function GET(req: NextRequest, { params }: { params: any }) {
  try {
    await requireAdmin(req);
    const { id } = params;
    const policies = await prisma.permissionPolicy.findMany({
      where: { roleId: id },
      include: { rules: true },
    });
    return NextResponse.json({ policies });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: any }) {
  try {
    const session = await requireAdmin(req);
    const { id: roleId } = params;
    const { workspaceId, workbookId, worksheetId, defaultAccess, rules } = await req.json();

    if (!workspaceId) return NextResponse.json({ error: 'workspaceId required' }, { status: 400 });

    // Upsert policy
    const existing = await prisma.permissionPolicy.findFirst({
      where: { roleId, workspaceId, workbookId: workbookId ?? null, worksheetId: worksheetId ?? null },
    });

    let policy;
    if (existing) {
      // Delete old rules and replace
      await prisma.permissionRule.deleteMany({ where: { policyId: existing.id } });
      policy = await prisma.permissionPolicy.update({
        where: { id: existing.id },
        data: { defaultAccess: defaultAccess ?? 'HIDDEN' },
      });
    } else {
      policy = await prisma.permissionPolicy.create({
        data: { roleId, workspaceId, workbookId: workbookId ?? null, worksheetId: worksheetId ?? null, defaultAccess: defaultAccess ?? 'HIDDEN' },
      });
    }

    // Create rules
    if (rules?.length) {
      await prisma.permissionRule.createMany({
        data: rules.map((r: any) => ({
          policyId: policy.id,
          dimension: r.dimension,
          targetStart: r.targetStart,
          targetEnd: r.targetEnd,
          targetColumn: r.targetColumn ?? null,
          access: r.access,
          notes: r.notes ?? null,
        })),
      });
    }

    // Ensure workspace membership for this role
    await prisma.workspaceMembership.upsert({
      where: { roleId_workspaceId: { roleId, workspaceId } },
      create: { roleId, workspaceId },
      update: {},
    });

    await logAudit({ actorId: session.sub, actorName: session.username, action: 'PERMISSION_POLICY_SAVED', targetType: 'ROLE', targetId: roleId, targetDescription: 'Permission policy saved for role ' + roleId, metadata: { workspaceId, workbookId, worksheetId, defaultAccess } });

    // Broadcast permission change live so all connected clients update without reload
    workbookEventBus.broadcastPermissionChange(workbookId || undefined, workspaceId, roleId);

    const full = await prisma.permissionPolicy.findUnique({ where: { id: policy.id }, include: { rules: true } });
    return NextResponse.json({ policy: full });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error(err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: any }) {
  try {
    const session = await requireAdmin(req);
    const { id: roleId } = params;
    const { searchParams } = new URL(req.url);
    const policyId = searchParams.get('policyId');

    let body: any = {};
    try {
      body = await req.json();
    } catch {
      // Body may be empty if policyId passed in query
    }

    const targetPolicyId = policyId || body.policyId;

    let targetPolicy;
    if (targetPolicyId) {
      targetPolicy = await prisma.permissionPolicy.findFirst({
        where: { id: targetPolicyId, roleId },
      });
    } else if (body.workspaceId) {
      targetPolicy = await prisma.permissionPolicy.findFirst({
        where: {
          roleId,
          workspaceId: body.workspaceId,
          workbookId: body.workbookId ?? null,
          worksheetId: body.worksheetId ?? null,
        },
      });
    }

    if (!targetPolicy) {
      return NextResponse.json({ error: 'Permission policy not found' }, { status: 404 });
    }

    // Delete associated rules first
    await prisma.permissionRule.deleteMany({ where: { policyId: targetPolicy.id } });
    await prisma.permissionPolicy.delete({ where: { id: targetPolicy.id } });

    await logAudit({
      actorId: session.sub,
      actorName: session.username,
      action: 'PERMISSION_POLICY_DELETED',
      targetType: 'ROLE',
      targetId: roleId,
      targetDescription: `Deleted permission policy ${targetPolicy.id} for role ${roleId}`,
      metadata: {
        policyId: targetPolicy.id,
        workspaceId: targetPolicy.workspaceId,
        workbookId: targetPolicy.workbookId,
        worksheetId: targetPolicy.worksheetId,
      },
    });

    // Broadcast permission change live so all connected clients update without reload
    workbookEventBus.broadcastPermissionChange(targetPolicy.workbookId || undefined, targetPolicy.workspaceId, roleId);

    return NextResponse.json({ success: true, message: 'Permission policy deleted successfully' });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error('Delete policy error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
