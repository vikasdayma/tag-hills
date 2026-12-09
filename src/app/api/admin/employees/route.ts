import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAdmin } from "@/lib/auth/require-auth";
import { hashPassword, generateTempPassword } from "@/lib/auth/password";
import { logAudit } from "@/lib/audit/logger";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "100", 10)));
    const search = searchParams.get("search")?.trim();

    const where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { username: { contains: search, mode: "insensitive" } },
        { employeeId: { contains: search, mode: "insensitive" } },
      ];
    }

    const [total, employees] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          userRoles: { include: { role: { select: { id: true, name: true } } } },
        },
      }),
    ]);

    return NextResponse.json({
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      employees: employees.map(e => ({
        id: e.id,
        employeeId: e.employeeId,
        name: e.name,
        username: e.username,
        systemRole: e.systemRole,
        status: e.status,
        mustChangePassword: e.mustChangePassword,
        lastLoginAt: e.lastLoginAt,
        createdAt: e.createdAt,
        roles: e.userRoles.map(ur => ({ id: ur.role.id, name: ur.role.name })),
      })),
    });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireAdmin(req);
    const body = await req.json();
    const { name, username, employeeId, password, roleIds, mustChangePassword } = body;

    if (!name || !username) {
      return NextResponse.json({ error: "name and username are required" }, { status: 400 });
    }

    const existingUser = await prisma.user.findUnique({ where: { username } });
    if (existingUser) {
      return NextResponse.json({ error: "Username already exists" }, { status: 409 });
    }

    const plainPassword = password || generateTempPassword();
    const passwordHash = await hashPassword(plainPassword);

    const user = await prisma.user.create({
      data: {
        name,
        username,
        employeeId: employeeId || null,
        passwordHash,
        systemRole: "EMPLOYEE",
        status: "ACTIVE",
        mustChangePassword: mustChangePassword !== false,
        userRoles: roleIds && roleIds.length > 0
          ? { create: roleIds.map((rid: string) => ({ roleId: rid, assignedBy: session.sub })) }
          : undefined,
      },
      include: { userRoles: { include: { role: true } } },
    });

    await logAudit({
      actorId: session.sub,
      actorName: session.username,
      action: "EMPLOYEE_CREATED",
      targetType: "USER",
      targetId: user.id,
      targetDescription: "Created employee " + username,
    });

    return NextResponse.json({
      employee: { id: user.id, username: user.username, name: user.name },
      tempPassword: plainPassword,
    }, { status: 201 });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
