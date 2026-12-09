import { NextRequest, NextResponse } from "next/server";
import { workbookPersistenceService } from "@/lib/persistence/services/workbook-persistence.service";
import { getSessionFromRequest } from "@/lib/auth/session";
import { canAccessWorkbook } from "@/lib/permissions/engine";

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const workbookId = searchParams.get("workbookId");
    if (!workbookId) {
      return NextResponse.json({ success: false, error: "workbookId is required" }, { status: 400 });
    }

    if (session.systemRole !== "ADMIN") {
      const hasAccess = await canAccessWorkbook(session.sub, workbookId);
      if (!hasAccess) {
        return NextResponse.json({ success: false, error: "Access denied" }, { status: 403 });
      }
    }

    const history = await workbookPersistenceService.getVersionHistory(workbookId);
    return NextResponse.json({ success: true, data: history });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to list versions" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    if (session.systemRole !== "ADMIN") {
      return NextResponse.json({ success: false, error: "Admin access required to restore versions" }, { status: 403 });
    }

    const body = await req.json();
    if (!body.workbookId || body.targetVersion === undefined) {
      return NextResponse.json(
        { success: false, error: "workbookId and targetVersion are required" },
        { status: 400 }
      );
    }

    const restored = await workbookPersistenceService.restoreVersion({
      workbookId: body.workbookId,
      targetVersion: body.targetVersion,
    });

    return NextResponse.json({ success: true, data: restored });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to restore version" },
      { status: 500 }
    );
  }
}
