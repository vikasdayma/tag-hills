import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAdmin } from "@/lib/auth/require-auth";
import { hashPassword, generateTempPassword } from "@/lib/auth/password";
import { logAudit } from "@/lib/audit/logger";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireAdmin(req);
    const { id } = params;

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return NextResponse.json({ error: "Employee not found" }, { status: 404 });

    const body = await req.json().catch(() => ({}));
    const tempPassword = body.customPassword?.trim() || generateTempPassword();
    const passwordHash = await hashPassword(tempPassword);

    await prisma.user.update({
      where: { id },
      data: {
        passwordHash,
        mustChangePassword: true,
      },
    });

    await logAudit({
      actorId: session.sub,
      actorName: session.username,
      action: "PASSWORD_RESET",
      targetType: "USER",
      targetId: id,
      targetDescription: `Reset password for ${user.username}`,
    });

    return NextResponse.json({ success: true, tempPassword });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
