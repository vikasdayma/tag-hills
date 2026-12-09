import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAdmin } from "@/lib/auth/require-auth";
import { logAudit } from "@/lib/audit/logger";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    await requireAdmin(req);
    const { id } = params;
    const user = await prisma.user.findUnique({
      where: { id },
      include: {
        userRoles: { include: { role: { select: { id: true, name: true, description: true } } } },
      },
    });

    if (!user) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }

    return NextResponse.json({
      employee: {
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
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireAdmin(req);
    const { id } = params;
    const body = await req.json();
    const { name, employeeId, status, mustChangePassword } = body;

    const user = await prisma.user.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(employeeId !== undefined && { employeeId }),
        ...(status && { status }),
        ...(mustChangePassword !== undefined && { mustChangePassword }),
      },
    });

    await logAudit({
      actorId: session.sub,
      actorName: session.username,
      action: "EMPLOYEE_UPDATED",
      targetType: "USER",
      targetId: id,
      targetDescription: "Updated employee " + user.username,
      metadata: body,
    });

    return NextResponse.json({ success: true, employee: user });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireAdmin(req);
    const { id } = params;
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return NextResponse.json({ error: "Employee not found" }, { status: 404 });

    await prisma.user.delete({ where: { id } });

    await logAudit({
      actorId: session.sub,
      actorName: session.username,
      action: "EMPLOYEE_DELETED",
      targetType: "USER",
      targetId: id,
      targetDescription: "Deleted employee " + user.username,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
