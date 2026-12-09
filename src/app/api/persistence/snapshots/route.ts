import { NextRequest, NextResponse } from "next/server";
import { workbookPersistenceService } from "@/lib/persistence/services/workbook-persistence.service";
import { snapshotRepository } from "@/lib/persistence/repositories/snapshot.repository";
import { getSessionFromRequest } from "@/lib/auth/session";
import { canAccessWorkbook } from "@/lib/permissions/engine";

export async function GET(req: NextRequest) {
  try {
    // AUTH: Must be authenticated to read snapshots
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const workbookId = searchParams.get("workbookId");
    if (!workbookId) {
      return NextResponse.json({ success: false, error: "workbookId query param is required" }, { status: 400 });
    }

    // Verify workbook access
    const hasAccess = await canAccessWorkbook(session.sub, workbookId);
    if (!hasAccess) {
      return NextResponse.json({ success: false, error: "Access denied" }, { status: 403 });
    }

    const snapshots = await snapshotRepository.listAll(workbookId);
    return NextResponse.json({ success: true, data: snapshots });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to list snapshots" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    // AUTH: Must be authenticated to save snapshots
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }

    const body = await req.json();
    if (!body.workbookId || !body.snapshotData) {
      return NextResponse.json(
        { success: false, error: "workbookId and snapshotData are required" },
        { status: 400 }
      );
    }

    // Validate payload size: reject snapshots > 10MB
    const payloadStr = JSON.stringify(body.snapshotData);
    const payloadBytes = Buffer.byteLength(payloadStr, "utf8");
    const MAX_SNAPSHOT_BYTES = 10 * 1024 * 1024; // 10 MB
    if (payloadBytes > MAX_SNAPSHOT_BYTES) {
      return NextResponse.json(
        { success: false, error: `Snapshot too large: ${(payloadBytes / 1024 / 1024).toFixed(1)}MB (max 10MB)` },
        { status: 413 }
      );
    }

    // Verify workbook access
    const hasAccess = await canAccessWorkbook(session.sub, body.workbookId);
    if (!hasAccess) {
      return NextResponse.json({ success: false, error: "Access denied" }, { status: 403 });
    }

    const saved = await workbookPersistenceService.saveSnapshot({
      workbookId: body.workbookId,
      snapshotData: body.snapshotData,
      changeSummary: body.changeSummary,
    });

    return NextResponse.json({ success: true, data: saved });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to save snapshot" },
      { status: 500 }
    );
  }
}
