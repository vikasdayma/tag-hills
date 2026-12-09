import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session";
import { connectionService } from "@/lib/connections/connection.service";

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session || session.systemRole !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const sourceWorkbookId = searchParams.get("sourceWorkbookId") || undefined;
  const targetWorkbookId = searchParams.get("targetWorkbookId") || undefined;
  const status = (searchParams.get("status") as any) || undefined;

  try {
    const connections = await connectionService.listConnections({
      sourceWorkbookId,
      targetWorkbookId,
      status,
    });
    return NextResponse.json({ connections });
  } catch (error: any) {
    console.error("Failed to list connections:", error);
    return NextResponse.json({ error: error.message || "Failed to list connections" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session || session.systemRole !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const connection = await connectionService.createConnection(body, session.sub, session.name || session.username);
    return NextResponse.json({ connection }, { status: 201 });
  } catch (error: any) {
    console.error("Failed to create connection:", error);
    return NextResponse.json({ error: error.message || "Failed to create connection" }, { status: 400 });
  }
}
