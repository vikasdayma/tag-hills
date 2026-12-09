import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAdmin } from "@/lib/auth/require-auth";
import { logAudit } from "@/lib/audit/logger";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireAdmin(req);
    const { id: userId } = params;
    const { roleId } = await req.json();

    if (!roleId) return NextResponse.json({ error: "roleId required" }, { status: 400 });

    const link = await prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId } },
      create: { userId, roleId, assignedBy: session.sub },
      update: {},
    });

    await logAudit({
      actorId: session.sub,
      actorName: session.username,
      action: "ROLE_ASSIGNED",
      targetType: "USER",
      targetId: userId,
      targetDescription: "Assigned role " + roleId + " to employee " + userId,
      metadata: { roleId },
    });

    return NextResponse.json({ success: true, userRole: link }, { status: 201 });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
