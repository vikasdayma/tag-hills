// 1. src/app/api/admin/workbooks/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAdmin } from "@/lib/auth/require-auth";
import { workbookPersistenceService } from "@/lib/persistence/services/workbook-persistence.service";
import { logAudit } from "@/lib/audit/logger";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const { searchParams } = new URL(req.url);
    const workspaceId = searchParams.get("workspaceId");

    const workbooks = await prisma.workbook.findMany({
      where: workspaceId
        ? { workspaces: { some: { workspaceId } } }
        : undefined,
      orderBy: { updatedAt: "desc" },
      include: {
        worksheets: {
          select: { id: true, sheetId: true, name: true, position: true },
          orderBy: { position: "asc" },
        },
        workspaces: {
          include: {
            workspace: {
              select: { id: true, name: true },
            },
          },
        },
      },
    });

    return NextResponse.json({
      workbooks: workbooks.map(wb => ({
        id: wb.id,
        name: wb.name,
        description: wb.description,
        sheetCount: wb.worksheets.length,
        sheets: wb.worksheets,
        worksheets: wb.worksheets,
        workspaces: wb.workspaces.map(wwb => ({
          id: wwb.workspace.id,
          name: wwb.workspace.name,
        })),
        updatedAt: wb.updatedAt,
        createdAt: wb.createdAt,
      })),
    });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error("Failed to list workbooks:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireAdmin(req);
    const body = await req.json();
    const { name, description, workspaceId } = body;

    const workbookName = (name && name.trim()) || "Untitled Workbook";

    const result = await workbookPersistenceService.createWorkbook({
      name: workbookName,
      description: description || undefined,
    });

    const newWb = result.workbook;

    // If workspaceId is provided, link it
    if (workspaceId) {
      await prisma.workspaceWorkbook.create({
        data: {
          workspaceId,
          workbookId: newWb.id,
        },
      });
    }

    await logAudit({
      actorId: session.sub,
      actorName: session.username,
      action: "WORKBOOK_CREATED",
      targetType: "WORKBOOK",
      targetId: newWb.id,
      targetDescription: "Created workbook " + workbookName,
    });

    return NextResponse.json({ success: true, workbook: newWb }, { status: 201 });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error("Failed to create workbook:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
