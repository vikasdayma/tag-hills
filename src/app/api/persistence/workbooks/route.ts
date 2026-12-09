import { NextRequest, NextResponse } from "next/server";
import { workbookRepository } from "@/lib/persistence/repositories/workbook.repository";
import { workbookPersistenceService } from "@/lib/persistence/services/workbook-persistence.service";
import { getSessionFromRequest } from "@/lib/auth/session";
import { getAccessibleWorkspaces } from "@/lib/permissions/engine";

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }

    const summaries = await workbookRepository.listSummaries();

    // Admins see all workbooks
    if (session.systemRole === "ADMIN") {
      return NextResponse.json({ success: true, data: summaries });
    }

    // Employees: only authorized workbooks
    const accessibleWorkspaces = await getAccessibleWorkspaces(session.sub);
    const allowedWorkbookIdSet = new Set<string>();
    for (const ws of accessibleWorkspaces) {
      allowedWorkbookIdSet.add(ws.workbookId);
    }

    const filteredSummaries = summaries.filter((s) => allowedWorkbookIdSet.has(s.id));
    return NextResponse.json({ success: true, data: filteredSummaries });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || "Failed to list workbooks" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    if (session.systemRole !== "ADMIN") {
      return NextResponse.json({ success: false, error: "Admin access required" }, { status: 403 });
    }

    const body = await req.json();
    const result = await workbookPersistenceService.createWorkbook({
      name: body.name || "Untitled Workbook",
      description: body.description,
      initialData: body.locale ? { locale: body.locale } : undefined,
    });
    return NextResponse.json({ success: true, data: result.workbook }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || "Failed to create workbook" }, { status: 500 });
  }
}
