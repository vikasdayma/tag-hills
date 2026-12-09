import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { canAccessWorkbook } from "@/lib/permissions/engine";

async function resolveWorkbookId(idOrUnitId: string): Promise<string | null> {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrUnitId);
  const wb = await prisma.workbook.findFirst({
    where: {
      OR: [
        ...(isUuid ? [{ id: idOrUnitId }] : []),
        { unitId: idOrUnitId },
      ],
    },
    select: { id: true },
  });
  return wb?.id || null;
}

// GET /api/persistence/workbooks/[id]/notes?sheetId=xxx
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rawId = params.id;
    const workbookId = (await resolveWorkbookId(rawId)) || rawId;

    if (session.systemRole !== "ADMIN") {
      const hasAccess = await canAccessWorkbook(session.sub, workbookId);
      if (!hasAccess) {
        return NextResponse.json({ error: "Access denied" }, { status: 403 });
      }
    }

    const sheetId = new URL(req.url).searchParams.get("sheetId");
    const whereClause: any = { workbookId };
    if (sheetId) whereClause.sheetId = sheetId;

    const notes = await prisma.cellNote.findMany({
      where: whereClause,
      select: {
        id: true,
        sheetId: true,
        row: true,
        col: true,
        cellRef: true,
        content: true,
        createdBy: true,
        updatedAt: true,
        author: { select: { name: true, username: true } },
      },
      orderBy: { updatedAt: "desc" },
    });

    return NextResponse.json({
      success: true,
      notes: notes.map((n) => ({
        id: n.id,
        sheetId: n.sheetId,
        row: n.row,
        col: n.col,
        cellRef: n.cellRef,
        content: n.content,
        createdBy: n.createdBy,
        authorName: n.author?.name || n.author?.username || "Unknown",
        updatedAt: n.updatedAt,
      })),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? "Internal error" }, { status: 500 });
  }
}

// POST /api/persistence/workbooks/[id]/notes
// Body: { sheetId, row, col, cellRef, content }
// content="" => delete the note; content filled => upsert
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rawId = params.id;
    const workbookId = (await resolveWorkbookId(rawId)) || rawId;

    if (session.systemRole !== "ADMIN") {
      const hasAccess = await canAccessWorkbook(session.sub, workbookId);
      if (!hasAccess) {
        return NextResponse.json({ error: "Access denied" }, { status: 403 });
      }
    }

    const { sheetId, row, col, cellRef, content } = await req.json();

    if (!sheetId || row === undefined || col === undefined || !cellRef) {
      return NextResponse.json({ error: "sheetId, row, col, and cellRef are required" }, { status: 400 });
    }

    const rowNum = Number(row);
    const colNum = Number(col);

    if (!content || String(content).trim() === "") {
      await prisma.cellNote.deleteMany({
        where: { workbookId, sheetId, row: rowNum, col: colNum },
      });
      return NextResponse.json({ success: true, deleted: true, cellRef, row: rowNum, col: colNum, sheetId });
    }

    const trimmedContent = String(content).trim();

    const note = await prisma.cellNote.upsert({
      where: {
        workbookId_sheetId_row_col: {
          workbookId,
          sheetId,
          row: rowNum,
          col: colNum,
        },
      },
      update: {
        content: trimmedContent,
        cellRef,
        updatedAt: new Date(),
      },
      create: {
        workbookId,
        sheetId,
        row: rowNum,
        col: colNum,
        cellRef,
        content: trimmedContent,
        createdBy: session.sub,
      },
      select: {
        id: true,
        sheetId: true,
        row: true,
        col: true,
        cellRef: true,
        content: true,
        createdBy: true,
        updatedAt: true,
        author: { select: { name: true, username: true } },
      },
    });

    return NextResponse.json({
      success: true,
      note: {
        id: note.id,
        sheetId: note.sheetId,
        row: note.row,
        col: note.col,
        cellRef: note.cellRef,
        content: note.content,
        createdBy: note.createdBy,
        authorName: note.author?.name || note.author?.username || "Unknown",
        updatedAt: note.updatedAt,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? "Internal error" }, { status: 500 });
  }
}

// DELETE /api/persistence/workbooks/[id]/notes
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rawId = params.id;
    const workbookId = (await resolveWorkbookId(rawId)) || rawId;

    if (session.systemRole !== "ADMIN") {
      const hasAccess = await canAccessWorkbook(session.sub, workbookId);
      if (!hasAccess) {
        return NextResponse.json({ error: "Access denied" }, { status: 403 });
      }
    }

    const { searchParams } = new URL(req.url);
    const sheetId = searchParams.get("sheetId");
    const row = searchParams.get("row");
    const col = searchParams.get("col");

    if (!sheetId || row === null || col === null) {
      return NextResponse.json({ error: "sheetId, row, and col are required" }, { status: 400 });
    }

    const rowNum = parseInt(row, 10);
    const colNum = parseInt(col, 10);

    const existingNote = await prisma.cellNote.findFirst({
      where: {
        workbookId,
        sheetId,
        row: rowNum,
        col: colNum,
      },
    });

    if (!existingNote) {
      return NextResponse.json({ success: true, deleted: true });
    }

    if (session.systemRole !== "ADMIN" && existingNote.createdBy !== session.sub) {
      return NextResponse.json({ error: "You can only delete your own notes" }, { status: 403 });
    }

    await prisma.cellNote.delete({
      where: { id: existingNote.id },
    });

    return NextResponse.json({ success: true, deleted: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message ?? "Internal error" }, { status: 500 });
  }
}