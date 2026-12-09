import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session";
import { connectionService } from "@/lib/connections/connection.service";

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session || session.systemRole !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const preview = await connectionService.generateLivePreview(body);
    return NextResponse.json({ preview });
  } catch (error: any) {
    console.error("Failed to generate preview:", error);
    return NextResponse.json({ error: error.message || "Failed to generate preview" }, { status: 400 });
  }
}
