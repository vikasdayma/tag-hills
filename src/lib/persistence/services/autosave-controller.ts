"use client";

import { AppendOperationDto, IWorkbookData } from "../types";
import { deepSanitizeJson } from "../serialization/mutation-serializer";

export interface AutosaveState {
  status: "idle" | "buffering" | "saving" | "saved" | "error";
  pendingOperationsCount: number;
  lastSavedAt: Date | null;
  lastSnapshotAt: Date | null;
  currentVersion: number;
  errorMessage: string | null;
}

export class AutosaveController {
  private buffer: AppendOperationDto[] = [];
  private flushTimer: NodeJS.Timeout | null = null;
  private isFlushing = false;
  private debounceMs = 1200;
  private checkpointThreshold = 10;
  private opsSinceLastSnapshot = 0;
  private state: AutosaveState = {
    status: "idle",
    pendingOperationsCount: 0,
    lastSavedAt: null,
    lastSnapshotAt: null,
    currentVersion: 1,
    errorMessage: null,
  };
  private listeners: ((state: AutosaveState) => void)[] = [];

  constructor(
    private workbookId: string,
    private getLiveSnapshot: () => IWorkbookData | null
  ) {}

  subscribe(listener: (state: AutosaveState) => void): () => void {
    this.listeners.push(listener);
    listener(this.state);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify() {
    this.state.pendingOperationsCount = this.buffer.length;
    this.listeners.forEach((l) => l({ ...this.state }));
  }

  enqueueOperation(dto: AppendOperationDto) {
    const sanitizedDto: AppendOperationDto = {
      ...dto,
      payload: deepSanitizeJson(dto.payload) || {},
    };
    this.buffer.push(sanitizedDto);
    this.state.status = "buffering";
    this.notify();

    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
    }
    this.flushTimer = setTimeout(() => {
      this.flush();
    }, this.debounceMs);
  }

  async flush(): Promise<void> {
    if (this.isFlushing || this.buffer.length === 0) return;
    this.isFlushing = true;
    this.state.status = "saving";
    this.notify();

    const opsToSend = [...this.buffer];
    this.buffer = [];

    try {
      for (const op of opsToSend) {
        const res = await fetch(`/api/persistence/operations`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(op),
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || "Failed to append operation");
        }

        const data = await res.json();
        this.state.currentVersion = data.newVersion;
        this.opsSinceLastSnapshot++;
      }

      this.state.status = "saved";
      this.state.lastSavedAt = new Date();
      this.state.errorMessage = null;

      // Auto-trigger periodic snapshot checkpoint if threshold reached
      if (this.opsSinceLastSnapshot >= this.checkpointThreshold) {
        await this.triggerSnapshot("Periodic Autosave Checkpoint");
      }
    } catch (err: any) {
      console.error("Autosave flush error:", err);
      // Re-queue failed operations at the front of the buffer
      this.buffer = [...opsToSend, ...this.buffer];
      this.state.status = "error";
      this.state.errorMessage = err.message || "Failed to save operations";
    } finally {
      this.isFlushing = false;
      this.notify();
    }
  }

  async triggerSnapshot(changeSummary?: string): Promise<boolean> {
    const liveSnapshot = this.getLiveSnapshot();
    if (!liveSnapshot) return false;

    try {
      this.state.status = "saving";
      this.notify();

      const res = await fetch(`/api/persistence/snapshots`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workbookId: this.workbookId,
          snapshotData: liveSnapshot,
          changeSummary: changeSummary || "Manual Snapshot Checkpoint",
        }),
      });

      if (!res.ok) throw new Error("Failed to save snapshot checkpoint");

      const data = await res.json();
      this.state.currentVersion = data.version.versionNumber;
      this.state.lastSnapshotAt = new Date();
      this.state.lastSavedAt = new Date();
      this.state.status = "saved";
      this.opsSinceLastSnapshot = 0;
      this.notify();
      return true;
    } catch (err: any) {
      this.state.status = "error";
      this.state.errorMessage = err.message;
      this.notify();
      return false;
    }
  }

  dispose() {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.listeners = [];
  }
}
