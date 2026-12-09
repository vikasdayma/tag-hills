import { NextRequest, NextResponse } from "next/server";
import { workbookPersistenceService } from "@/lib/persistence/services/workbook-persistence.service";
import { getSessionFromRequest } from "@/lib/auth/session";

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    if (session.systemRole !== "ADMIN") {
      return NextResponse.json({ success: false, error: "Admin access required" }, { status: 403 });
    }

    const stats = await workbookPersistenceService.getDatabaseStats();
    return NextResponse.json({ success: true, data: stats });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch database stats" },
      { status: 500 }
    );
  }
}
