import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth/session";
import { canAccessWorkbook } from "@/lib/permissions/engine";
import { workbookEventBus, LiveWorkbookEvent } from "@/lib/persistence/events/workbook-event-bus";
import { workbookRepository } from "@/lib/persistence/repositories/workbook.repository";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const workbookId = params.id;
    if (!workbookId) {
      return NextResponse.json({ success: false, error: "Workbook ID is required" }, { status: 400 });
    }

    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }

    const hasAccess = await canAccessWorkbook(session.sub, workbookId);
    if (!hasAccess) {
      return NextResponse.json({ success: false, error: "Access denied" }, { status: 403 });
    }

    const encoder = new TextEncoder();
    let unsubscribe: (() => void) | null = null;
    let heartbeatInterval: any = null;

    const stream = new ReadableStream({
      async start(controller) {
        // 1. Send initial connected event with current version
        try {
          const wb = await workbookRepository.findById(workbookId);
          const initialPayload = JSON.stringify({
            type: "CONNECTED",
            workbookId,
            currentVersion: wb?.currentVersion || 1,
            timestamp: Date.now(),
          });
          controller.enqueue(encoder.encode(`data: ${initialPayload}\n\n`));
        } catch (e) {
          console.warn("Failed to read initial version for SSE:", e);
        }

        // 2. Subscribe to live events on WorkbookEventBus
        unsubscribe = workbookEventBus.subscribe(workbookId, (event: LiveWorkbookEvent) => {
          try {
            const dataStr = JSON.stringify(event);
            controller.enqueue(encoder.encode(`data: ${dataStr}\n\n`));
          } catch {
            // Stream was closed by client
          }
        });

        // 3. Keep-alive heartbeat every 15 seconds to prevent proxy / Render connection drops
        heartbeatInterval = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(": keepalive\n\n"));
          } catch {
            if (heartbeatInterval) clearInterval(heartbeatInterval);
          }
        }, 15000);
      },

      cancel() {
        if (unsubscribe) {
          unsubscribe();
          unsubscribe = null;
        }
        if (heartbeatInterval) {
          clearInterval(heartbeatInterval);
          heartbeatInterval = null;
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no", // Disables proxy response buffering in nginx / Render
      },
    });
  } catch (err: any) {
    console.error("SSE stream error:", err);
    return NextResponse.json({ success: false, error: err.message || "Failed to open live stream" }, { status: 500 });
  }
}
