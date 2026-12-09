import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest, signSession, COOKIE_NAME, SESSION_DURATION } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { verifyPassword, hashPassword } from "@/lib/auth/password";
import { logAudit } from "@/lib/audit/logger";

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const body = await req.json();
    const { currentPassword, newPassword, confirmPassword } = body;

    if (!currentPassword || !newPassword || !confirmPassword) {
      return NextResponse.json({ error: "All password fields are required" }, { status: 400 });
    }

    if (newPassword !== confirmPassword) {
      return NextResponse.json({ error: "New password and confirmation do not match" }, { status: 400 });
    }

    if (newPassword.length < 8) {
      return NextResponse.json({ error: "New password must be at least 8 characters long" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.sub },
    });

    if (!user || user.status === "INACTIVE") {
      return NextResponse.json({ error: "User account not found or inactive" }, { status: 401 });
    }

    // Verify current password
    const isCurrentValid = await verifyPassword(currentPassword, user.passwordHash);
    if (!isCurrentValid) {
      return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 });
    }

    // Hash new password
    const newHash = await hashPassword(newPassword);

    // Invalidate old sessions by incrementing tokenVersion and update password
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newHash,
        mustChangePassword: false,
        tokenVersion: { increment: 1 },
      },
    });

    // Issue updated session token for the current client
    const newToken = await signSession({
      sub: updatedUser.id,
      username: updatedUser.username,
      name: updatedUser.name,
      systemRole: updatedUser.systemRole as "ADMIN" | "EMPLOYEE",
      tokenVersion: updatedUser.tokenVersion,
    });

    await logAudit({
      actorId: user.id,
      actorName: user.username,
      action: "USER_PASSWORD_CHANGE",
      targetType: "USER",
      targetId: user.id,
      targetDescription: `User ${user.username} changed their password`,
    });

    const response = NextResponse.json({
      success: true,
      message: "Password changed successfully",
    });

    response.cookies.set(COOKIE_NAME, newToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: SESSION_DURATION,
      path: "/",
    });

    return response;
  } catch (error: any) {
    console.error("Failed to change password:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
