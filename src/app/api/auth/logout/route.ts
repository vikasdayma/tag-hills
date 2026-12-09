import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest, COOKIE_NAME } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit/logger";

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (session) {
    await logAudit({
      actorId: session.sub,
      actorName: session.username,
      action: "USER_LOGOUT",
      targetType: "USER",
      targetId: session.sub,
      targetDescription: "User " + session.username + " logged out",
    });
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set(COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });

  return response;
}
