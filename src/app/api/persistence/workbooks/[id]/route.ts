import { NextRequest, NextResponse } from 'next/server';
import { workbookPersistenceService } from '@/lib/persistence/services/workbook-persistence.service';
import { workbookRepository } from '@/lib/persistence/repositories/workbook.repository';
import { getSessionFromRequest } from '@/lib/auth/session';
import { canAccessWorkbook, filterWorkbookData, getWorkbookEffectivePermissions } from '@/lib/permissions/engine';
import { prisma } from '@/lib/db/prisma';

export async function GET(req: NextRequest, { params }: { params: any }) {
  try {
    const { id } = params;
    const session = await getSessionFromRequest(req);

    if (!session) {
      return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
    }

    // Check workbook access (bypass for ADMIN to eliminate redundant queries)
    if (session.systemRole !== 'ADMIN') {
      const hasAccess = await canAccessWorkbook(session.sub, id);
      if (!hasAccess) {
        return NextResponse.json({ success: false, error: 'Access denied' }, { status: 403 });
      }
    }

    // Load full workbook data (served in <1ms if in server memory cache)
    const loadResult = await workbookPersistenceService.loadWorkbook(id);
    let effectivePermissions: Record<string, any> = {};

    // Filter for non-admin users (admins see everything)
    if (session.systemRole !== 'ADMIN' && loadResult.reconstructedData) {
      const workspaceWorkbooks = await prisma.workspaceWorkbook.findMany({
        where: { workbookId: id },
        select: { workspaceId: true },
      });
      const workspaceIds = workspaceWorkbooks.map(w => w.workspaceId);

      const userRoles = await prisma.userRole.findMany({ where: { userId: session.sub }, select: { roleId: true } });
      const roleIds = userRoles.map(r => r.roleId);

      const membership = await prisma.workspaceMembership.findFirst({
        where: {
          roleId: { in: roleIds },
          workspaceId: { in: workspaceIds }
        },
        select: { workspaceId: true }
      });

      const targetWsId = membership?.workspaceId || workspaceIds[0];

      if (targetWsId) {
        loadResult.reconstructedData = await filterWorkbookData(
          session.sub,
          targetWsId,
          id,
          loadResult.reconstructedData
        );

        effectivePermissions = await getWorkbookEffectivePermissions(
          session.sub,
          targetWsId,
          id
        );

        if (
          !loadResult.reconstructedData?.sheets ||
          Object.keys(loadResult.reconstructedData.sheets).length === 0 ||
          (Array.isArray(loadResult.reconstructedData.sheetOrder) &&
            loadResult.reconstructedData.sheetOrder.length === 0)
        ) {
          return NextResponse.json(
            {
              success: false,
              error: "You do not have permission to view any sheets in this workbook. Please contact your administrator.",
            },
            { status: 403 }
          );
        }
      }
    }

    // Clean any previously saved icon artifacts or permission suffixes from header cells
    if (loadResult.reconstructedData?.sheets) {
      for (const sheet of Object.values<any>(loadResult.reconstructedData.sheets)) {
        if (sheet?.cellData?.[0]) {
          for (const [colIdx, cell] of Object.entries<any>(sheet.cellData[0])) {
            if (cell && typeof cell.v === 'string') {
              cell.v = cell.v.replace(/^[🔒✎✏️🚫\s]+/, '').replace(/\s*\((View Only|Editable|Hidden)\)$/i, '');
            }
          }
        }
        if (sheet?.cellData?.['0']) {
          for (const [colIdx, cell] of Object.entries<any>(sheet.cellData['0'])) {
            if (cell && typeof cell.v === 'string') {
              cell.v = cell.v.replace(/^[🔒✎✏️🚫\s]+/, '').replace(/\s*\((View Only|Editable|Hidden)\)$/i, '');
            }
          }
        }
      }
    }

    // Load comments in same request to avoid extra network round-trips
    const comments = await prisma.workbookCellComment.findMany({
      where: {
        workbookId: loadResult.workbook.id,
        parentId: null,
      },
      include: {
        replies: { orderBy: { createdAt: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    }).catch(() => []);

    // Load static notes in same request
    const rawNotes = await prisma.cellNote.findMany({
      where: {
        workbookId: loadResult.workbook.id,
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
      orderBy: { updatedAt: "desc" },
    }).catch(() => []);

    const notes = rawNotes.map((n) => ({
      id: n.id,
      sheetId: n.sheetId,
      row: n.row,
      col: n.col,
      cellRef: n.cellRef,
      content: n.content,
      createdBy: n.createdBy,
      authorName: n.author?.name || n.author?.username || "Unknown",
      updatedAt: n.updatedAt,
    }));

    return NextResponse.json({
      success: true,
      data: {
        ...loadResult,
        effectivePermissions,
        comments,
        notes,
        currentUser: {
          id: session.sub,
          name: session.name,
          username: session.username,
          systemRole: session.systemRole,
        },
      }
    }, {
      headers: {
        'Cache-Control': 'private, no-cache, no-store, must-revalidate',
      },
    });
  } catch (err: any) {
    console.error(`GET /api/persistence/workbooks/${params?.id} error:`, err);
    const isNotFound = err.message?.includes("not found") || err.message?.includes("NotFound");
    return NextResponse.json(
      { success: false, error: err.message || "Failed to load workbook" },
      { status: isNotFound ? 404 : 500 }
    );
  }
}

export async function PATCH(req: NextRequest, { params }: { params: any }) {
  try {
    const { id } = params;
    const session = await getSessionFromRequest(req);
    if (!session) return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });

    // Only admins can update workbook metadata
    if (session.systemRole !== 'ADMIN') {
      return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 });
    }

    const body = await req.json();
    const updated = await workbookPersistenceService.updateWorkbookMetadata(id, { name: body.name, description: body.description });
    return NextResponse.json({ success: true, data: updated });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Failed to update workbook' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: any }) {
  try {
    const { id } = params;
    const session = await getSessionFromRequest(req);
    if (!session) return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
    if (session.systemRole !== 'ADMIN') return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 });

    await workbookRepository.delete(id);
    return NextResponse.json({ success: true, message: 'Workbook deleted' });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Failed to delete workbook' }, { status: 500 });
  }
}
