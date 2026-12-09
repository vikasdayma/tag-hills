import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.sub },
    select: {
      id: true,
      employeeId: true,
      name: true,
      username: true,
      systemRole: true,
      status: true,
      mustChangePassword: true,
      tokenVersion: true,
      lastLoginAt: true,
      createdAt: true,
      userRoles: {
        include: {
          role: {
            select: {
              id: true,
              name: true,
              description: true,
            },
          },
        },
      },
    },
  });

  if (!user || user.status === "INACTIVE") {
    return NextResponse.json({ error: "User not found or inactive" }, { status: 401 });
  }

  // Session invalidation check: if tokenVersion does not match, reject session
  if (session.tokenVersion !== undefined && user.tokenVersion !== session.tokenVersion) {
    return NextResponse.json({ error: "Session expired or invalidated" }, { status: 401 });
  }

  return NextResponse.json({
    user: {
      id: user.id,
      employeeId: user.employeeId,
      name: user.name,
      username: user.username,
      systemRole: user.systemRole,
      status: user.status,
      mustChangePassword: user.mustChangePassword,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      roles: user.userRoles.map(ur => ur.role),
    },
  });
}
