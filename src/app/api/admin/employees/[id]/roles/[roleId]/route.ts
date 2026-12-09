import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAdmin } from "@/lib/auth/require-auth";
import { logAudit } from "@/lib/audit/logger";

export async function DELETE(req: NextRequest, { params }: { params: { id: string; roleId: string } }) {
  try {
    const session = await requireAdmin(req);
    const { id: userId, roleId } = params;

    await prisma.userRole.deleteMany({
      where: { userId, roleId },
    });

    await logAudit({
      actorId: session.sub,
      actorName: session.username,
      action: "ROLE_REVOKED",
      targetType: "USER",
      targetId: userId,
      targetDescription: "Revoked role " + roleId + " from employee " + userId,
      metadata: { roleId },
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
