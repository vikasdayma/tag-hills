import { NextRequest, NextResponse } from "next/server";
import { exportService, SupportedExportFormat } from "@/lib/export/export-service";
import { getSessionFromRequest } from "@/lib/auth/session";
import { canAccessWorkbook } from "@/lib/permissions/engine";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }

    const { id } = params;
    if (session.systemRole !== "ADMIN") {
      const hasAccess = await canAccessWorkbook(session.sub, id);
      if (!hasAccess) {
        return NextResponse.json({ success: false, error: "Access denied" }, { status: 403 });
      }
    }

    const { searchParams } = new URL(req.url);
    const format = (searchParams.get("format") || "json").toLowerCase() as SupportedExportFormat;
    const sheetId = searchParams.get("sheetId") || undefined;

    const exported = await exportService.exportWorkbook(id, format, { sheetId });

    return new NextResponse(new Uint8Array(exported.buffer), {
      status: 200,
      headers: {
        "Content-Type": exported.mimeType,
        "Content-Disposition": `attachment; filename="${exported.filename}"`,
        "Content-Length": exported.buffer.length.toString(),
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to export workbook" },
      { status: 500 }
    );
  }
}
