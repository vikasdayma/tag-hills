import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { verifyPassword } from "@/lib/auth/password";
import { signSession, COOKIE_NAME, SESSION_DURATION } from "@/lib/auth/session";
import { bootstrapAdmin } from "@/lib/auth/bootstrap";
import { logAudit } from "@/lib/audit/logger";

export async function POST(req: NextRequest) {
  try {
    await bootstrapAdmin();

    const body = await req.json();
    const { username, password } = body;

    if (!username || !password) {
      return NextResponse.json({ error: "Username and password are required" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { username } });

    if (!user || user.status === "INACTIVE") {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }

    const token = await signSession({
      sub: user.id,
      username: user.username,
      name: user.name,
      systemRole: user.systemRole as "ADMIN" | "EMPLOYEE",
      tokenVersion: user.tokenVersion,
    });

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await logAudit({
      actorId: user.id,
      actorName: user.username,
      action: "USER_LOGIN",
      targetType: "USER",
      targetId: user.id,
      targetDescription: "User " + user.username + " logged in",
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        systemRole: user.systemRole,
        mustChangePassword: user.mustChangePassword,
      },
    });

    response.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: SESSION_DURATION,
      path: "/",
    });

    return response;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
