import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest, SessionPayload } from "./session";

export class AuthError extends Error {
  constructor(public readonly statusCode: number, message: string) {
    super(message);
    this.name = "AuthError";
  }

  toResponse(): NextResponse {
    return NextResponse.json({ error: this.message }, { status: this.statusCode });
  }
}

export async function requireAuth(req: NextRequest): Promise<SessionPayload> {
  const session = await getSessionFromRequest(req);
  if (!session) {
    throw new AuthError(401, "Authentication required");
  }
  return session;
}

export async function requireAdmin(req: NextRequest): Promise<SessionPayload> {
  const session = await requireAuth(req);
  if (session.systemRole !== "ADMIN") {
    throw new AuthError(403, "Admin access required");
  }
  return session;
}
