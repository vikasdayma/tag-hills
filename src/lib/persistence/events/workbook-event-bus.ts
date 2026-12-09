import { EventEmitter } from "events";

export interface LiveWorkbookEvent {
  type: "OPERATION" | "BATCH_OPERATIONS" | "PERMISSIONS_UPDATED" | "CONNECTED";
  workbookId?: string;
  workspaceId?: string;
  roleId?: string;
  operation?: any;
  operations?: any[];
  newVersion?: number;
  actor?: string;
  clientId?: string;
  timestamp: number;
}

type EventCallback = (event: LiveWorkbookEvent) => void;

class WorkbookEventBus extends EventEmitter {
  constructor() {
    super();
    // Allow up to 1000 concurrent listeners for active spreadsheet sessions
    this.setMaxListeners(1000);
  }

  /**
   * Broadcast a single operation to all clients viewing this workbook
   */
  broadcastOperation(workbookId: string, operation: any, newVersion: number, actor?: string, clientId?: string) {
    const event: LiveWorkbookEvent = {
      type: "OPERATION",
      workbookId,
      operation,
      newVersion,
      actor,
      clientId,
      timestamp: Date.now(),
    };
    this.emit(`workbook:${workbookId}`, event);
  }

  /**
   * Broadcast a batch of operations to all clients viewing this workbook
   */
  broadcastBatchOperations(workbookId: string, operations: any[], newVersion: number, actor?: string, clientId?: string) {
    const event: LiveWorkbookEvent = {
      type: "BATCH_OPERATIONS",
      workbookId,
      operations,
      newVersion,
      actor,
      clientId,
      timestamp: Date.now(),
    };
    this.emit(`workbook:${workbookId}`, event);
  }

  /**
   * Broadcast a permission policy change so open sheets update column access live
   */
  broadcastPermissionChange(workbookId?: string, workspaceId?: string, roleId?: string) {
    const event: LiveWorkbookEvent = {
      type: "PERMISSIONS_UPDATED",
      workbookId,
      workspaceId,
      roleId,
      timestamp: Date.now(),
    };

    if (workbookId) {
      this.emit(`workbook:${workbookId}`, event);
    }
    // Also emit globally so sheets in this workspace or role receive it
    this.emit("permissions:global", event);
  }

  /**
   * Subscribe to live events for a specific workbook
   */
  subscribe(workbookId: string, callback: EventCallback): () => void {
    const channel = `workbook:${workbookId}`;
    this.on(channel, callback);
    this.on("permissions:global", callback);

    return () => {
      this.off(channel, callback);
      this.off("permissions:global", callback);
    };
  }
}

// Preserve singleton across Next.js hot module reloading in development
const globalForEvents = globalThis as unknown as { workbookEventBus?: WorkbookEventBus };
export const workbookEventBus = globalForEvents.workbookEventBus || new WorkbookEventBus();

if (process.env.NODE_ENV !== "production") {
  globalForEvents.workbookEventBus = workbookEventBus;
}
