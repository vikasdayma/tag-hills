import { NextRequest, NextResponse } from "next/server";
import { importService } from "@/lib/import/import-service";
import { getSessionFromRequest } from "@/lib/auth/session";

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    if (session.systemRole !== "ADMIN") {
      return NextResponse.json({ success: false, error: "Admin access required to import workbooks" }, { status: 403 });
    }

    const contentType = req.headers.get("content-type") || "";

    // 1. Multipart Form Data (Browser file upload)
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file") as File | null;
      const customName = formData.get("name") as string | null;
      const description = formData.get("description") as string | null;

      const workspaceId = formData.get("workspaceId") as string | null;

      if (!file) {
        return NextResponse.json(
          { success: false, error: "No file was uploaded." },
          { status: 400 }
        );
      }

      if (file.size > MAX_FILE_SIZE_BYTES) {
        return NextResponse.json(
          { success: false, error: "File is too large. Maximum allowed size is 50 MB." },
          { status: 413 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      const result = await importService.importAndPersist(buffer, file.name, {
        name: customName || undefined,
        description: description || undefined,
      });

      if (workspaceId) {
        const { prisma } = await import("@/lib/db/prisma");
        await prisma.workspaceWorkbook.create({
          data: {
            workspaceId,
            workbookId: result.workbook.id,
          },
        }).catch(() => {});
      }

      return NextResponse.json({
        success: true,
        data: {
          workbook: result.workbook,
          importResult: result.importResult,
        },
      });
    }

    // 2. Application JSON (Direct JSON or raw payload)
    const body = await req.json();
    const rawWorkbookData = body.workbookData || body;
    const filename = body.filename || `${body.name || "workbook"}.json`;

    if (!rawWorkbookData) {
      return NextResponse.json(
        { success: false, error: "Missing workbookData in JSON payload." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(JSON.stringify(rawWorkbookData), "utf8");
    const result = await importService.importAndPersist(buffer, filename, {
      name: body.name,
      description: body.description,
    });

    return NextResponse.json({
      success: true,
      data: {
        workbook: result.workbook,
        importResult: result.importResult,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to import spreadsheet file" },
      { status: 400 }
    );
  }
}
