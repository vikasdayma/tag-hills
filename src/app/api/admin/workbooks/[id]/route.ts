import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAdmin } from "@/lib/auth/require-auth";
import { logAudit } from "@/lib/audit/logger";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await requireAdmin(req);
    const { id } = params;

    const workbook = await prisma.workbook.findUnique({
      where: { id },
      include: {
        worksheets: {
          select: { id: true, sheetId: true, name: true, position: true, rowCount: true, columnCount: true },
          orderBy: { position: "asc" },
        },
        workspaces: {
          include: { workspace: { select: { id: true, name: true } } },
        },
      },
    });

    if (!workbook) {
      return NextResponse.json({ error: "Workbook not found" }, { status: 404 });
    }

    return NextResponse.json({
      workbook: {
        id: workbook.id,
        name: workbook.name,
        description: workbook.description,
        sheetCount: workbook.worksheets.length,
        sheets: workbook.worksheets,
        workspaces: workbook.workspaces.map(wwb => ({
          id: wwb.workspace.id,
          name: wwb.workspace.name,
        })),
        createdAt: workbook.createdAt,
        updatedAt: workbook.updatedAt,
      },
    });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error("Failed to get workbook:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await requireAdmin(req);
    const { id } = params;
    const body = await req.json();
    const { name, description } = body;

    const updated = await prisma.workbook.update({
      where: { id },
      data: {
        name: name ? name.trim() : undefined,
        description: description !== undefined ? description : undefined,
      },
    });

    await logAudit({
      actorId: session.sub,
      actorName: session.username,
      action: "WORKBOOK_UPDATED",
      targetType: "WORKBOOK",
      targetId: id,
      targetDescription: "Updated workbook " + updated.name,
    });

    return NextResponse.json({ success: true, workbook: updated });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error("Failed to update workbook:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await requireAdmin(req);
    const { id } = params;

    const wb = await prisma.workbook.findUnique({ where: { id } });
    if (!wb) {
      return NextResponse.json({ error: "Workbook not found" }, { status: 404 });
    }

    await prisma.workbook.delete({ where: { id } });

    await logAudit({
      actorId: session.sub,
      actorName: session.username,
      action: "WORKBOOK_DELETED",
      targetType: "WORKBOOK",
      targetId: id,
      targetDescription: "Deleted workbook " + wb.name,
    });

    return NextResponse.json({ success: true, message: "Workbook deleted" });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error("Failed to delete workbook:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
