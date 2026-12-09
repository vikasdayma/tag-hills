import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAuth } from "@/lib/auth/require-auth";
import { canAccessWorkbook } from "@/lib/permissions/engine";

/**
 * Helper to resolve workbook database UUID from either UUID or unitId
 */
async function resolveWorkbookId(idOrUnitId: string): Promise<string | null> {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrUnitId);
  const wb = await prisma.workbook.findFirst({
    where: {
      OR: [
        ...(isUuid ? [{ id: idOrUnitId }] : []),
        { unitId: idOrUnitId }
      ],
    },
    select: { id: true },
  });
  return wb?.id || null;
}

/**
 * GET /api/persistence/workbooks/[id]/comments
 * Retrieve all cell comments and notes for the workbook
 */
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await requireAuth(req);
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
    const column = searchParams.get("column");
    const resolved = searchParams.get("resolved");

    const whereClause: any = {
      workbookId,
      parentId: null, // Return root comments with their nested replies
    };

    if (sheetId) whereClause.sheetId = sheetId;
    if (row !== null && row !== undefined && row !== "") whereClause.row = parseInt(row, 10);
    if (column !== null && column !== undefined && column !== "") whereClause.column = parseInt(column, 10);
    if (resolved === "true") whereClause.resolved = true;
    if (resolved === "false") whereClause.resolved = false;

    const comments = await prisma.workbookCellComment.findMany({
      where: whereClause,
      include: {
        replies: {
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      success: true,
      data: comments,
      totalCount: comments.length,
    });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error("GET comments error:", err);
    return NextResponse.json({ error: err.message || "Failed to fetch comments" }, { status: 500 });
  }
}

/**
 * POST /api/persistence/workbooks/[id]/comments
 * Create a new cell comment or reply to an existing comment
 */
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await requireAuth(req);
    const rawId = params.id;
    const workbookId = (await resolveWorkbookId(rawId)) || rawId;

    if (session.systemRole !== "ADMIN") {
      const hasAccess = await canAccessWorkbook(session.sub, workbookId);
      if (!hasAccess) {
        return NextResponse.json({ error: "Access denied" }, { status: 403 });
      }
    }

    const body = await req.json();
    const { sheetId, row, column, cellRef, content, parentId } = body;

    if (!content || !content.trim()) {
      return NextResponse.json({ error: "Comment text cannot be empty" }, { status: 400 });
    }

    if (!workbookId) {
      return NextResponse.json({ error: `Workbook not found for id: ${rawId}` }, { status: 404 });
    }

    // Get author details
    const user = await prisma.user.findUnique({
      where: { id: session.sub },
      include: {
        userRoles: {
          include: { role: true },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: "Authenticated user record not found in database" }, { status: 401 });
    }

    const authorName = user?.name || session.username || "Anonymous";
    const authorRole = user?.userRoles?.[0]?.role?.name || (session.systemRole === "ADMIN" ? "Administrator" : "Member");

    // If this is a reply to an existing comment thread
    if (parentId) {
      const parent = await prisma.workbookCellComment.findUnique({
        where: { id: parentId },
      });

      if (!parent || parent.workbookId !== workbookId) {
        return NextResponse.json({ error: "Parent comment not found" }, { status: 404 });
      }

      const reply = await prisma.workbookCellComment.create({
        data: {
          workbookId,
          sheetId: parent.sheetId,
          row: parent.row,
          column: parent.column,
          cellRef: parent.cellRef,
          content: content.trim(),
          authorId: user.id,
          authorName,
          authorRole,
          parentId,
        },
      });

      return NextResponse.json({ success: true, data: reply }, { status: 201 });
    }

    // Creating a new top-level comment
    if (!sheetId || row === undefined || column === undefined || !cellRef) {
      return NextResponse.json({ error: "Missing required cell coordinates (sheetId, row, column, cellRef)" }, { status: 400 });
    }

    const comment = await prisma.workbookCellComment.create({
      data: {
        workbookId,
        sheetId,
        row: parseInt(String(row), 10),
        column: parseInt(String(column), 10),
        cellRef: String(cellRef).toUpperCase(),
        content: content.trim(),
        authorId: user.id,
        authorName,
        authorRole,
      },
      include: {
        replies: true,
      },
    });

    return NextResponse.json({ success: true, data: comment }, { status: 201 });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error("POST comment error:", err);
    return NextResponse.json({ error: err.message || "Failed to create comment" }, { status: 500 });
  }
}

/**
 * PATCH /api/persistence/workbooks/[id]/comments
 * Update comment content, or mark comment / thread as resolved / reopen
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await requireAuth(req);
    const rawId = params.id;
    const workbookId = (await resolveWorkbookId(rawId)) || rawId;

    const body = await req.json();
    const { commentId, content, resolved } = body;

    if (!commentId) {
      return NextResponse.json({ error: "commentId is required" }, { status: 400 });
    }

    const comment = await prisma.workbookCellComment.findUnique({
      where: { id: commentId },
    });

    if (!comment || comment.workbookId !== workbookId) {
      return NextResponse.json({ error: "Comment not found" }, { status: 404 });
    }

    // Permission check: only author or admin can edit content; anyone with write access can resolve/reopen
    const isAuthor = comment.authorId === session.sub;
    const isAdmin = session.systemRole === "ADMIN";

    const updateData: any = {};

    if (content !== undefined) {
      if (!isAuthor && !isAdmin) {
        return NextResponse.json({ error: "You can only edit your own comments" }, { status: 403 });
      }
      updateData.content = String(content).trim();
    }

    if (resolved !== undefined) {
      updateData.resolved = Boolean(resolved);
      updateData.resolvedAt = resolved ? new Date() : null;
      updateData.resolvedBy = resolved ? (session.username || session.sub) : null;
    }

    const updated = await prisma.workbookCellComment.update({
      where: { id: commentId },
      data: updateData,
      include: {
        replies: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error("PATCH comment error:", err);
    return NextResponse.json({ error: err.message || "Failed to update comment" }, { status: 500 });
  }
}

/**
 * DELETE /api/persistence/workbooks/[id]/comments
 * Delete a comment or thread
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await requireAuth(req);
    const rawId = params.id;
    const workbookId = (await resolveWorkbookId(rawId)) || rawId;

    const { searchParams } = new URL(req.url);
    const commentId = searchParams.get("commentId");

    if (!commentId) {
      return NextResponse.json({ error: "commentId is required" }, { status: 400 });
    }

    const comment = await prisma.workbookCellComment.findUnique({
      where: { id: commentId },
    });

    if (!comment || comment.workbookId !== workbookId) {
      return NextResponse.json({ error: "Comment not found" }, { status: 404 });
    }

    const isAuthor = comment.authorId === session.sub;
    const isAdmin = session.systemRole === "ADMIN";

    if (!isAuthor && !isAdmin) {
      return NextResponse.json({ error: "You can only delete your own comments" }, { status: 403 });
    }

    await prisma.workbookCellComment.delete({
      where: { id: commentId },
    });

    return NextResponse.json({ success: true, deletedId: commentId });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error("DELETE comment error:", err);
    return NextResponse.json({ error: err.message || "Failed to delete comment" }, { status: 500 });
  }
}
