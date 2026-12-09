import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session";
import { connectionService } from "@/lib/connections/connection.service";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getSessionFromRequest(req);
  if (!session || session.systemRole !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = params;

  try {
    const result = await connectionService.manualSyncConnection(id);
    return NextResponse.json(result);
  } catch (error: any) {
    console.error("Manual connection sync error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to sync connection" },
      { status: 400 }
    );
  }
}
