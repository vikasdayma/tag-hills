import prisma from "@/lib/db/prisma";
import { workbookRepository } from "../repositories/workbook.repository";
import { worksheetRepository } from "../repositories/worksheet.repository";
import { snapshotRepository } from "../repositories/snapshot.repository";
import { operationRepository } from "../repositories/operation.repository";
import { versionRepository } from "../repositories/version.repository";
import { workbookEventBus } from "../events/workbook-event-bus";
import { sanitizeWorkbookFormulas, sanitizeCircularFormula } from "@/lib/formula-utils";

import {
  type CachedWorkbookState,
  workbookMemoryCache,
  getCachedWorkbook,
  setCachedWorkbook,
  invalidateWorkbookCache,
} from "../cache/workbook-memory-cache";

export {
  type CachedWorkbookState,
  workbookMemoryCache,
  getCachedWorkbook,
  setCachedWorkbook,
  invalidateWorkbookCache,
};
import {
  CreateWorkbookDto,
  SaveSnapshotDto,
  AppendOperationDto,
  RestoreVersionDto,
  IWorkbookData,
  IWorksheetData,
  DatabaseStats,
  ConcurrencyConflictError,
  WorkbookEntity,
  SnapshotEntity,
  OperationEntity,
  VersionEntity,
} from "../types";

function getDeterministicStyleKey(styleObj: Record<string, any>): string {
  const sortedKeys = Object.keys(styleObj).sort();
  const sortedObj: Record<string, any> = {};
  for (const k of sortedKeys) {
    if (styleObj[k] !== undefined && styleObj[k] !== null) {
      sortedObj[k] = styleObj[k];
    }
  }
  const jsonStr = JSON.stringify(sortedObj);
  let hash = 0;
  for (let i = 0; i < jsonStr.length; i++) {
    hash = (hash << 5) - hash + jsonStr.charCodeAt(i);
    hash |= 0;
  }
  return `s_${Math.abs(hash).toString(36)}`;
}

export function normalizeStyleObject(input: any): Record<string, any> | null {
  if (!input || typeof input !== "object") return null;

  // If Univer sent { type: "...", value: ... }
  if (input.type && input.value !== undefined) {
    const t = input.type;
    const v = input.value;
    if (t === "bl") {
      return { bl: (v === false || v === 0) ? 0 : 1 };
    }
    if (t === "it") {
      return { it: (v === false || v === 0) ? 0 : 1 };
    }
    if (t === "ul") {
      return { ul: typeof v === "object" ? v : { s: (v === false || v === 0) ? 0 : 1 } };
    }
    if (t === "st") {
      return { st: typeof v === "object" ? v : { s: (v === false || v === 0) ? 0 : 1 } };
    }
    if (t === "bg") {
      const rgb = typeof v === "string" ? v : (v?.rgb || v?.cl?.rgb);
      return { bg: rgb ? { rgb } : (v && typeof v === "object" ? v : null) };
    }
    if (t === "cl") {
      const rgb = typeof v === "string" ? v : (v?.rgb || v?.cl?.rgb);
      return { cl: rgb ? { rgb } : (v && typeof v === "object" ? v : null) };
    }
    if (t === "fs") {
      return { fs: Number(v) };
    }
    if (t === "ff") {
      return { ff: String(v) };
    }
    if (t === "ht" || t === "vt" || t === "tb" || t === "tr" || t === "bd") {
      return { [t]: v };
    }
    return { [t]: v };
  }

  // Strip any accidental type/value keys if present alongside genuine style keys
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(input)) {
    if (k === "type" || k === "value") continue;
    clean[k] = v;
  }
  return Object.keys(clean).length > 0 ? clean : input;
}


export type ConnectionPropagationHandler = (params: {
  sourceWorkbookId: string;
  sourceWorksheetId: string;
  originOpId?: string;
  depth?: number;
}) => Promise<void>;

let activePropagationHandler: ConnectionPropagationHandler | null = null;

export function registerConnectionPropagationHandler(handler: ConnectionPropagationHandler) {
  activePropagationHandler = handler;
}

const activeCompactionSet = new Set<string>();

export class WorkbookPersistenceService {
  /**
   * Create a new workbook with initial relational metadata, snapshot V1, and version V1
   */
  async createWorkbook(dto: CreateWorkbookDto): Promise<{
    workbook: WorkbookEntity;
    snapshot: SnapshotEntity;
    version: VersionEntity;
  }> {
    const workbook = await workbookRepository.create(dto);

    // Prepare default snapshot if none provided
    const initialSnapshot: IWorkbookData = (dto.initialData as IWorkbookData) || {
      id: workbook.unitId,
      unitId: workbook.unitId,
      name: workbook.name,
      appVersion: workbook.appVersion,
      locale: workbook.locale,
      sheetOrder: ["sheet-1"],
      styles: {},
      sheets: {
        "sheet-1": {
          id: "sheet-1",
          name: "Sheet1",
          rowCount: 1000,
          columnCount: 20,
          cellData: {},
        },
      },
    };

    // 1. Sync relational worksheets
    await worksheetRepository.syncWorksheets(workbook.id, initialSnapshot.sheets);

    // 2. Save initial Snapshot V1
    const snapshot = await snapshotRepository.save(
      workbook.id,
      1,
      initialSnapshot,
      "Initial Workbook State (V1)"
    );

    // 3. Create initial Version V1
    const version = await versionRepository.create(
      workbook.id,
      1,
      snapshot.id,
      undefined,
      undefined,
      "Initial creation"
    );

    return { workbook, snapshot, version };
  }

  /**
   * Load workbook by database UUID or Univer Unit ID
   */
  async loadWorkbook(idOrUnitId: string): Promise<{
    workbook: WorkbookEntity;
    worksheets: any[];
    snapshot: SnapshotEntity | null;
    uncompactedOperations: OperationEntity[];
    effectiveVersion: number;
    reconstructedData: IWorkbookData | null;
  }> {
    // 1. Check in-memory cache first (INSTANT < 1ms response on warm loads)
    const cached = getCachedWorkbook(idOrUnitId);
    if (cached && cached.reconstructedData) {
      return {
        workbook: cached.workbook,
        worksheets: cached.worksheets,
        snapshot: cached.snapshot,
        uncompactedOperations: cached.uncompactedOperations,
        effectiveVersion: cached.effectiveVersion,
        reconstructedData: cached.reconstructedData,
      };
    }

    // 2. High-performance single database query: loads workbook and latest snapshot together
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrUnitId);
    const workbook = await prisma.workbook.findFirst({
      where: isUuid ? { OR: [{ id: idOrUnitId }, { unitId: idOrUnitId }] } : { unitId: idOrUnitId },
      include: {
        worksheets: {
          orderBy: { position: "asc" },
        },
        snapshots: {
          orderBy: { versionNumber: "desc" },
          take: 1,
          include: {
            versions: {
              select: { endOperationSeq: true },
              take: 1,
            },
          },
        },
      },
    });

    if (!workbook) {
      throw new Error(`Workbook not found with identifier: ${idOrUnitId}`);
    }

    const latestSnapshot = (workbook.snapshots?.[0] || null) as unknown as SnapshotEntity | null;
    const startSeq = (latestSnapshot as any)?.versions?.[0]?.endOperationSeq
      ? (latestSnapshot as any).versions[0].endOperationSeq + 1
      : 1;

    // Only query operations if currentVersion is ahead of snapshot
    let uncompactedOps: OperationEntity[] = [];
    if (workbook.currentVersion > (latestSnapshot?.versionNumber || 0)) {
      uncompactedOps = (await prisma.workbookOperation.findMany({
        where: {
          workbookId: workbook.id,
          sequenceNumber: { gte: startSeq },
        },
        orderBy: { sequenceNumber: "asc" },
      })) as unknown as OperationEntity[];
    }

    let reconstructedData: IWorkbookData | null = null;
    if (latestSnapshot && (latestSnapshot as any).snapshotData) {
      const snapData = (latestSnapshot as any).snapshotData;
      try {
        reconstructedData = typeof snapData === "string" ? JSON.parse(snapData) : snapData;
      } catch (e) {
        console.error("loadWorkbook: Failed to parse snapshotData string:", e);
        reconstructedData = snapData;
      }
    }
    let worksheets: any[] = (workbook as any).worksheets || [];

    if (reconstructedData) {
      if (typeof reconstructedData === "string") {
        try {
          reconstructedData = JSON.parse(reconstructedData);
        } catch {
          // ignore
        }
      }
      if (uncompactedOps.length > 0) {
        reconstructedData = this.applyOperationsToSnapshot(reconstructedData, uncompactedOps);
      }
    }
    if (worksheets.length === 0) {
      worksheets = await worksheetRepository.findByWorkbookId(workbook.id);
    }

    // Fallback: If no snapshot has been saved yet, reconstruct initial workbook data from worksheets table or default sheet
    if (!reconstructedData) {
      const sheets: Record<string, any> = {};
      const sheetOrder: string[] = [];

      if (worksheets.length > 0) {
        for (const ws of worksheets) {
          const sId = ws.sheetId || ws.id;
          sheetOrder.push(sId);
          sheets[sId] = {
            id: sId,
            name: ws.name || "Sheet1",
            tabColor: ws.tabColor || "",
            hidden: ws.hidden || 0,
            rowCount: ws.rowCount || 100,
            columnCount: ws.columnCount || 26,
            zoomRatio: 1,
            scrollTop: 0,
            scrollLeft: 0,
            defaultColumnWidth: 88,
            defaultRowHeight: 24,
            status: 1,
            cellData: (ws.cellData as any) || {},
            rowData: (ws.rowData as any) || {},
            columnData: (ws.columnData as any) || {},
            mergeData: (ws.mergeData as any) || [],
          };
        }
      } else {
        const defaultSheetId = "sheet-01";
        sheetOrder.push(defaultSheetId);
        sheets[defaultSheetId] = {
          id: defaultSheetId,
          name: "Sheet1",
          tabColor: "",
          hidden: 0,
          rowCount: 100,
          columnCount: 26,
          zoomRatio: 1,
          scrollTop: 0,
          scrollLeft: 0,
          defaultColumnWidth: 88,
          defaultRowHeight: 24,
          status: 1,
          cellData: {},
          rowData: {},
          columnData: {},
          mergeData: [],
        };
      }

      reconstructedData = {
        id: workbook.unitId || workbook.id,
        unitId: workbook.unitId || workbook.id,
        name: workbook.name,
        appVersion: "3.0.0-alpha",
        locale: "en-US",
        styles: (workbook.styles as any) || {},
        sheetOrder,
        sheets,
      };

      if (uncompactedOps.length > 0) {
        reconstructedData = this.applyOperationsToSnapshot(reconstructedData, uncompactedOps);
      }
    }

    if (reconstructedData) {
      reconstructedData.name = workbook.name;
      const stateToCache = {
        workbook: workbook as unknown as WorkbookEntity,
        worksheets,
        snapshot: latestSnapshot,
        uncompactedOperations: uncompactedOps,
        effectiveVersion: workbook.currentVersion,
        reconstructedData,
        cachedAt: Date.now(),
      };
      setCachedWorkbook(workbook.id, stateToCache);
      if (workbook.unitId && workbook.unitId !== workbook.id) {
        setCachedWorkbook(workbook.unitId, stateToCache);
      }

      // Auto-compact if uncompacted operations exceed 60 to prevent DB latency & memory bloat on Render
      if (uncompactedOps.length >= 60) {
        const lastOpSeq = uncompactedOps[uncompactedOps.length - 1]?.sequenceNumber || workbook.currentVersion;
        this.triggerAutoCompaction(workbook.id, reconstructedData, lastOpSeq);
      }
    }

    return {
      workbook: workbook as unknown as WorkbookEntity,
      worksheets,
      snapshot: latestSnapshot,
      uncompactedOperations: uncompactedOps,
      effectiveVersion: workbook.currentVersion,
      reconstructedData,
    };
  }

  /**
   * Save a new full checkpoint snapshot
   */
  async saveSnapshot(dto: SaveSnapshotDto): Promise<{
    snapshot: SnapshotEntity;
    version: VersionEntity;
  }> {
    const workbook = await workbookRepository.findById(dto.workbookId);
    if (!workbook) {
      throw new Error(`Workbook not found: ${dto.workbookId}`);
    }

    const latestVersion = await versionRepository.findLatestVersion(dto.workbookId);
    const newVersionNumber = (latestVersion?.versionNumber || 0) + 1;

    const rawSnapData = typeof dto.snapshotData === "string" ? JSON.parse(dto.snapshotData) : dto.snapshotData;
    const snapData = sanitizeWorkbookFormulas(rawSnapData);

    // 1. Sync relational worksheets table in PostgreSQL
    if (snapData && snapData.sheets) {
      await worksheetRepository.syncWorksheets(dto.workbookId, snapData.sheets);
    }

    // 2. Persist Snapshot Record
    const snapshot = await snapshotRepository.save(
      dto.workbookId,
      newVersionNumber,
      snapData,
      dto.description
    );

    // 3. Find end operation sequence for this compaction checkpoint
    const lastOp = await operationRepository.findLatest(dto.workbookId);
    const endOpSeq = lastOp ? lastOp.sequenceNumber : undefined;

    // 4. Create Version Record
    const version = await versionRepository.create(
      dto.workbookId,
      newVersionNumber,
      snapshot.id,
      latestVersion?.endOperationSeq ? latestVersion.endOperationSeq + 1 : 1,
      endOpSeq,
      dto.description || `Snapshot compaction at sequence ${endOpSeq || 0}`
    );

    // 5. Update currentVersion on Workbook entity without regressing monotonic sequence
    const targetVersion = Math.max(workbook.currentVersion, endOpSeq || 0, newVersionNumber);
    await workbookRepository.updateCurrentVersion(dto.workbookId, targetVersion);

    // Invalidate stale in-memory cache so next load gets the compacted snapshot
    invalidateWorkbookCache(dto.workbookId);
    if (workbook.unitId) {
      invalidateWorkbookCache(workbook.unitId);
    }

    return { snapshot, version };
  }

  /**
   * Internal helper to trigger auto-compaction asynchronously with concurrency deduplication
   */
  private triggerAutoCompaction(workbookId: string, snapshotData: any, sequenceNumber: number) {
    if (activeCompactionSet.has(workbookId)) return;
    activeCompactionSet.add(workbookId);
    this.saveSnapshot({
      workbookId,
      snapshotData,
      description: `Auto-compaction checkpoint at sequence ${sequenceNumber}`,
    })
      .catch((err) => console.warn("Background auto-compaction notice:", err?.message || err))
      .finally(() => {
        activeCompactionSet.delete(workbookId);
      });
  }

  /**
   * Append an atomic operation mutation to the immutable event log
   */
  async appendOperation(dto: AppendOperationDto): Promise<{
    operation: OperationEntity;
    newVersion: number;
  }> {
    const workbook = await workbookRepository.findById(dto.workbookId);
    if (!workbook) {
      throw new Error(`Workbook not found: ${dto.workbookId}`);
    }

    // Append to operation event log
    const operation = await operationRepository.append(dto);
    const updatedWb = await workbookRepository.incrementVersion(workbook.id, workbook.currentVersion);

    // Update in-memory cache incrementally without heavy database re-queries
    const cached = workbookMemoryCache.get(dto.workbookId) || (workbook.unitId ? workbookMemoryCache.get(workbook.unitId) : null);
    if (cached) {
      cached.effectiveVersion = updatedWb.currentVersion;
      cached.cachedAt = Date.now();
      if (!cached.uncompactedOperations) {
        cached.uncompactedOperations = [];
      }
      cached.uncompactedOperations.push(operation);
      if (cached.reconstructedData) {
        cached.reconstructedData = this.applyOperationsToSnapshot(cached.reconstructedData, [operation]);
      }
      if (cached.uncompactedOperations.length >= 80 && cached.reconstructedData) {
        const lastOpSeq = cached.uncompactedOperations[cached.uncompactedOperations.length - 1]?.sequenceNumber || updatedWb.currentVersion;
        this.triggerAutoCompaction(dto.workbookId, cached.reconstructedData, lastOpSeq);
      }
    }

    // Trigger downstream connection propagation asynchronously (if not originating from connection engine)
    if (!dto.actor?.startsWith("connection-engine")) {
      const p = (dto.payload as any) || {};
      const subUnitId = p.subUnitId || p.sheetId || p.params?.subUnitId || p.params?.sheetId || p.unitId;
      if (subUnitId && activePropagationHandler) {
        activePropagationHandler({
          sourceWorkbookId: dto.workbookId,
          sourceWorksheetId: String(subUnitId),
          originOpId: operation.id,
          depth: 0,
        }).catch(err => console.error("Active connection propagation error:", err));
      }
    }

    // Broadcast operation to all connected SSE clients in real-time
    workbookEventBus.broadcastOperation(
      dto.workbookId,
      operation,
      updatedWb.currentVersion,
      dto.actor
    );

    return {
      operation,
      newVersion: updatedWb.currentVersion,
    };
  }

  /**
   * Append a batch of operations atomically to the event log in a single high-speed transaction
   */
  async appendOperationsBatch(params: {
    workbookId: string;
    operations: Array<{
      commandId: string;
      operationType?: string;
      payload: any;
    }>;
    baseVersion: number;
    actor?: string;
    clientId?: string;
  }): Promise<{
    operations: OperationEntity[];
    newVersion: number;
  }> {
    const { workbookId, operations: rawOps, baseVersion, actor, clientId } = params;
    if (rawOps.length === 0) {
      const wb = await workbookRepository.findById(workbookId);
      return { operations: [], newVersion: wb?.currentVersion || baseVersion };
    }

    const workbook = await workbookRepository.findById(workbookId);
    if (!workbook) {
      throw new Error(`Workbook not found: ${workbookId}`);
    }

    const dtos = rawOps.map((opItem) => {
      const payload = opItem.payload ? JSON.parse(JSON.stringify(opItem.payload)) : {};
      if (payload.cellValue && typeof payload.cellValue === "object") {
        for (const rStr of Object.keys(payload.cellValue)) {
          const r = parseInt(rStr, 10);
          const rowObj = payload.cellValue[rStr];
          if (rowObj && typeof rowObj === "object") {
            for (const cStr of Object.keys(rowObj)) {
              const c = parseInt(cStr, 10);
              const cell = rowObj[cStr];
              if (cell && cell.f) {
                cell.f = sanitizeCircularFormula(cell.f, r, c);
              }
            }
          }
        }
      }
      return {
        workbookId,
        commandId: opItem.commandId,
        operationType: (opItem.operationType as 'MUTATION' | 'COMMAND' | 'OPERATION') || "MUTATION",
        payload,
        baseVersion,
        actor,
      };
    });

    const savedOps = await operationRepository.appendBatch(dtos);

    const latestSeq = savedOps.length > 0 ? savedOps[savedOps.length - 1].sequenceNumber : workbook.currentVersion;
    const finalVersion = Math.max(workbook.currentVersion + 1, latestSeq);
    const updatedWb = await workbookRepository.updateCurrentVersion(workbook.id, finalVersion);

    // Update in-memory cache incrementally
    const cached = workbookMemoryCache.get(workbookId) || (workbook.unitId ? workbookMemoryCache.get(workbook.unitId) : null);
    if (cached) {
      cached.effectiveVersion = updatedWb.currentVersion;
      cached.cachedAt = Date.now();
      if (!cached.uncompactedOperations) {
        cached.uncompactedOperations = [];
      }
      cached.uncompactedOperations.push(...savedOps);
      if (cached.reconstructedData) {
        cached.reconstructedData = this.applyOperationsToSnapshot(cached.reconstructedData, savedOps);
      }
      if (cached.uncompactedOperations.length >= 80 && cached.reconstructedData) {
        const lastOpSeq = cached.uncompactedOperations[cached.uncompactedOperations.length - 1]?.sequenceNumber || updatedWb.currentVersion;
        this.triggerAutoCompaction(workbookId, cached.reconstructedData, lastOpSeq);
      }
    }

    // Broadcast batch to all connected SSE clients in real-time
    workbookEventBus.broadcastBatchOperations(
      workbookId,
      savedOps,
      updatedWb.currentVersion,
      actor,
      clientId
    );

    return {
      operations: savedOps,
      newVersion: updatedWb.currentVersion,
    };
  }

  /**
   * Restore workbook state to an exact historical version
   */
  async restoreVersion(dto: RestoreVersionDto): Promise<{
    reconstructedData: IWorkbookData;
    targetVersion: number;
    baseSnapshotVersion: number;
    operationsReplayed: number;
  }> {
    const workbook = await workbookRepository.findById(dto.workbookId);
    if (!workbook) {
      throw new Error(`Workbook not found: ${dto.workbookId}`);
    }

    // Find closest base snapshot <= targetVersion
    const baseSnapshot = await snapshotRepository.findClosestBaseSnapshot(
      dto.workbookId,
      dto.targetVersion
    );

    if (!baseSnapshot) {
      throw new Error(
        `Cannot find base snapshot to reconstruct version ${dto.targetVersion} for workbook ${dto.workbookId}`
      );
    }

    const opsToReplay = await operationRepository.findBetweenSequences(
      dto.workbookId,
      baseSnapshot.versionNumber + 1,
      dto.targetVersion
    );

    const reconstructed = this.applyOperationsToSnapshot(
      baseSnapshot.snapshotData,
      opsToReplay
    );

    return {
      reconstructedData: reconstructed,
      targetVersion: dto.targetVersion,
      baseSnapshotVersion: baseSnapshot.versionNumber,
      operationsReplayed: opsToReplay.length,
    };
  }

  /**
   * Replay operations on top of a snapshot state with complete multi-cell range formatting expansion
   */
  public applyOperationsToSnapshot(
    base: IWorkbookData | string | null | undefined,
    operations: OperationEntity[]
  ): IWorkbookData {
    let parsed: any = base;
    if (typeof parsed === "string") {
      try {
        parsed = JSON.parse(parsed);
      } catch (err) {
        console.error("applyOperationsToSnapshot: Failed to parse string base:", err);
        parsed = {};
      }
    }
    // Deep clone
    const cloned: IWorkbookData = JSON.parse(JSON.stringify(parsed || {}));
    if (!cloned.styles) cloned.styles = {};
    if (!cloned.sheets) cloned.sheets = {};
    if (!cloned.sheetOrder) cloned.sheetOrder = Object.keys(cloned.sheets);

    for (const op of operations) {
      try {
        const p = op.payload as any;
        if (!p) continue;

        // Sync workbook-level styles dictionary if included in operation payload
        if (p.workbookStyles && typeof p.workbookStyles === "object") {
          for (const [sKey, sVal] of Object.entries(p.workbookStyles)) {
            if (sVal && typeof sVal === "object") {
              const normalized = normalizeStyleObject(sVal) || sVal;
              cloned.styles[sKey] = normalized;
            }
          }
        }

        // 1. CELL VALUES & STYLES (Supports single cell and full range formatting commands)
        if (
          op.commandId === "sheet.command.set-range-values" ||
          op.commandId === "sheet.mutation.set-range-values" ||
          op.commandId === "sheet.command.set-style" ||
          op.commandId === "sheet.mutation.set-style" ||
          op.commandId === "sheet.command.set-range-style" ||
          op.commandId === "sheet.command.set-range-bold" ||
          op.commandId === "sheet.command.set-bold" ||
          op.commandId === "sheet.command.set-range-italic" ||
          op.commandId === "sheet.command.set-italic" ||
          op.commandId === "sheet.command.set-range-underline" ||
          op.commandId === "sheet.command.set-underline" ||
          op.commandId === "sheet.command.set-range-stroke" ||
          op.commandId === "sheet.command.set-stroke" ||
          op.commandId === "sheet.command.set-range-fontsize" ||
          op.commandId === "sheet.command.set-font-size" ||
          op.commandId === "sheet.command.set-range-font-family" ||
          op.commandId === "sheet.command.set-font-family" ||
          op.commandId === "sheet.command.set-range-text-color" ||
          op.commandId === "sheet.command.set-text-color" ||
          op.commandId === "sheet.command.reset-text-color" ||
          op.commandId === "sheet.command.set-background-color" ||
          op.commandId === "sheet.command.reset-background-color" ||
          op.commandId === "sheet.command.set-border-basic" ||
          op.commandId === "sheet.command.set-border" ||
          op.commandId === "sheet.command.set-border-color" ||
          op.commandId === "sheet.command.set-border-position" ||
          op.commandId === "sheet.command.set-border-style" ||
          op.commandId === "sheet.command.set-horizontal-text-align" ||
          op.commandId === "sheet.command.set-vertical-text-align" ||
          op.commandId === "sheet.command.set-text-wrap" ||
          op.commandId === "sheet.command.set-numfmt-value" ||
          op.commandId === "sheet.mutation.set.numfmt" ||
          op.commandId === "sheet.mutation.set-numfmt-mutation" ||
          op.commandId === "sheet.command.paste" ||
          op.commandId === "sheet.command.paste-short-key" ||
          op.commandId === "sheet.command.paste-value" ||
          op.commandId === "sheet.command.paste-format" ||
          op.commandId === "sheet.command.paste-besides-border" ||
          op.commandId === "sheet.command.paste-col-width" ||
          op.commandId === "univer.command.paste" ||
          op.commandId === "sheet.command.auto-fill" ||
          op.commandId === "sheet.command.refill" ||
          op.commandId === "sheet.command.clear-selection-format"
        ) {
          const sheetId = p.sheetId || p.subUnitId || p.params?.subUnitId || Object.keys(cloned.sheets)[0];
          let cellValue = p.cellValue;
          const ranges = p.ranges || (p.range ? [p.range] : []);

          const is2DMatrix = (obj: any) => {
            if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
            const keys = Object.keys(obj);
            if (keys.length === 0) return false;
            return keys.some(k => /^\d+$/.test(k) && typeof obj[k] === "object" && obj[k] !== null);
          };

          // If not a 2D matrix, extract style patch and build 2D matrix across ranges
          if (!is2DMatrix(cellValue)) {
            let stylePatch: Record<string, any> | null = null;
            if (p.style) {
              stylePatch = normalizeStyleObject(p.style);
            } else if (op.commandId.includes("bold") || op.commandId.endsWith(".set-bold")) {
              stylePatch = { bl: (p.value === false || p.value?.bl === 0) ? 0 : 1 };

            } else if (op.commandId.includes("italic") || op.commandId.endsWith(".set-italic")) {
              stylePatch = { it: (p.value === false || p.value?.it === 0) ? 0 : 1 };
            } else if (op.commandId.includes("underline") || op.commandId.endsWith(".set-underline")) {
              stylePatch = { ul: { s: (p.value === false || p.value?.ul?.s === 0) ? 0 : 1 } };
            } else if (op.commandId.includes("stroke") || op.commandId.endsWith(".set-stroke")) {
              stylePatch = { st: { s: (p.value === false || p.value?.st?.s === 0) ? 0 : 1 } };
            } else if (op.commandId.includes("text-color")) {
              const colorStr = typeof p.value === "string" ? p.value : p.value?.rgb || p.color || p.value?.cl?.rgb;
              stylePatch = { cl: colorStr ? { rgb: colorStr } : null };
            } else if (op.commandId.includes("background-color")) {
              const bgStr = typeof p.value === "string" ? p.value : p.value?.rgb || p.color || p.value?.bg?.rgb;
              stylePatch = { bg: bgStr ? { rgb: bgStr } : null };
            } else if (op.commandId.includes("font-size") || op.commandId.includes("fontsize")) {
              stylePatch = { fs: Number(p.value || p.fontSize || 11) };
            } else if (op.commandId.includes("font-family")) {
              stylePatch = { ff: String(p.value || p.fontFamily || "Arial") };
            } else if (op.commandId.includes("horizontal-text-align")) {
              stylePatch = { ht: p.value };
            } else if (op.commandId.includes("vertical-text-align")) {
              stylePatch = { vt: p.value };
            } else if (op.commandId.includes("text-wrap")) {
              stylePatch = { tb: p.value };
            } else if (op.commandId.includes("numfmt")) {
              const patternStr = typeof p.value === "string" ? p.value : p.value?.pattern || p.pattern;
              stylePatch = { n: { pattern: patternStr } };
            } else if (p.borderInfo || op.commandId.includes("border")) {
              stylePatch = { bd: p.borderInfo || p.value };
            }

            if (stylePatch && ranges.length > 0) {
              cellValue = {};
              for (const rObj of ranges) {
                const startRow = rObj.startRow ?? 0;
                const endRow = rObj.endRow ?? startRow;
                const startCol = rObj.startColumn ?? 0;
                const endCol = rObj.endColumn ?? startCol;
                for (let r = startRow; r <= endRow; r++) {
                  if (!cellValue[r]) cellValue[r] = {};
                  for (let c = startCol; c <= endCol; c++) {
                    cellValue[r][c] = { s: stylePatch };
                  }
                }
              }
            } else if (p.value !== undefined && ranges.length > 0 && !stylePatch) {
              cellValue = {};
              for (const rObj of ranges) {
                const startRow = rObj.startRow ?? 0;
                const endRow = rObj.endRow ?? startRow;
                const startCol = rObj.startColumn ?? 0;
                const endCol = rObj.endColumn ?? startCol;
                for (let r = startRow; r <= endRow; r++) {
                  if (!cellValue[r]) cellValue[r] = {};
                  for (let c = startCol; c <= endCol; c++) {
                    cellValue[r][c] = typeof p.value === "object" ? { ...p.value } : { v: p.value };
                  }
                }
              }
            }
          }

          if (sheetId && cloned.sheets[sheetId] && cellValue && typeof cellValue === "object") {
            const sheet = cloned.sheets[sheetId];
            if (!sheet.cellData) sheet.cellData = {};

            for (const [r, rowObj] of Object.entries(cellValue as Record<string, any>)) {
              const rNum = parseInt(r, 10);
              if (isNaN(rNum) || !rowObj) continue;
              if (!sheet.cellData[rNum]) sheet.cellData[rNum] = {};

              for (const [c, cellVal] of Object.entries(rowObj as Record<string, any>)) {
                const cNum = parseInt(c, 10);
                if (isNaN(cNum)) continue;

                const existingCell = sheet.cellData[rNum][cNum] || {};
                let updatedCell = { ...existingCell };

                // 1. Value, Formula, Type Updates
                if (cellVal && cellVal.v !== undefined) updatedCell.v = cellVal.v;
                if (cellVal && cellVal.f !== undefined) updatedCell.f = cellVal.f;
                if (cellVal && cellVal.t !== undefined) updatedCell.t = cellVal.t;
                if (cellVal && cellVal.si !== undefined) updatedCell.si = cellVal.si;
                if (cellVal && cellVal.p !== undefined) updatedCell.p = cellVal.p;

                // 2. Style Composition & Shared Style Dictionary
                if (cellVal && cellVal.s !== undefined) {
                  if (cellVal.s === null) {
                    delete updatedCell.s;
                  } else if (typeof cellVal.s === "object" && cellVal.s !== null) {
                    // Extract existing style object
                    let existingStyleObj: Record<string, any> = {};
                    if (typeof existingCell.s === "string" && cloned.styles[existingCell.s]) {
                      existingStyleObj = { ...cloned.styles[existingCell.s] };
                    } else if (typeof existingCell.s === "object" && existingCell.s !== null) {
                      existingStyleObj = { ...existingCell.s };
                    }

                    // Normalize incoming style patch (unwrapping any { type, value })
                    const normalizedPatch = normalizeStyleObject(cellVal.s) || cellVal.s;

                    // Compose styles: existing properties are preserved unless explicitly overridden
                    const composedStyle = { ...existingStyleObj, ...normalizedPatch };
                    // Clean out any accidental type/value residual keys
                    delete composedStyle.type;
                    delete composedStyle.value;

                    const styleKey = getDeterministicStyleKey(composedStyle);
                    cloned.styles[styleKey] = composedStyle;
                    updatedCell.s = styleKey;
                  } else if (typeof cellVal.s === "string") {
                    updatedCell.s = cellVal.s;
                  }
                }

                sheet.cellData[rNum][cNum] = updatedCell;
              }
            }
          }
        }

        // 2. CLEAR SELECTION
        else if (
          op.commandId === "sheet.command.clear-selection-all" ||
          op.commandId === "sheet.command.clear-selection-content" ||
          op.commandId === "sheet.command.auto-clear-content"
        ) {
          const sheetId = p.sheetId || p.subUnitId || Object.keys(cloned.sheets)[0];
          const ranges = p.ranges || (p.range ? [p.range] : []);
          const sheet = cloned.sheets[sheetId];
          if (sheet && sheet.cellData) {
            for (const range of ranges) {
              const startRow = range.startRow ?? 0;
              const endRow = range.endRow ?? startRow;
              const startCol = range.startColumn ?? 0;
              const endCol = range.endColumn ?? startCol;
              for (let r = startRow; r <= endRow; r++) {
                if (sheet.cellData[r]) {
                  for (let c = startCol; c <= endCol; c++) {
                    delete sheet.cellData[r][c];
                  }
                }
              }
            }
          }
        }

        // 3. WORKSHEET INSERTION
        else if (
          op.commandId === "sheet.command.insert-sheet" ||
          op.commandId === "sheet.mutation.insert-sheet"
        ) {
          const newSheet = p.sheet || p;
          if (newSheet && (newSheet.id || newSheet.sheetId || newSheet.subUnitId)) {
            const sid = newSheet.id || newSheet.sheetId || newSheet.subUnitId;
            const rawName = newSheet.name || `Sheet${Object.keys(cloned.sheets).length + 1}`;
            const cleanName = rawName.replace(/^sheets\.tabs\.sheet(\d*)$/i, (_: string, num: string) => `Sheet${num || Object.keys(cloned.sheets).length + 1}`);

            cloned.sheets[sid] = {
              id: sid,
              name: cleanName,
              rowCount: newSheet.rowCount || 1000,
              columnCount: newSheet.columnCount || 20,
              cellData: newSheet.cellData || {},
              rowData: newSheet.rowData || {},
              columnData: newSheet.columnData || {},
              mergeData: newSheet.mergeData || [],
            };
            const insertIdx = p.index !== undefined ? p.index : cloned.sheetOrder.length;
            if (!cloned.sheetOrder.includes(sid)) {
              cloned.sheetOrder.splice(insertIdx, 0, sid);
            }
          }
        }

        // 4. WORKSHEET REMOVAL
        else if (
          op.commandId === "sheet.command.remove-sheet" ||
          op.commandId === "sheet.mutation.remove-sheet" ||
          op.commandId === "sheet.command.remove-sheet-confirm"
        ) {
          const sheetId = p.subUnitId || p.sheetId || p.id;
          if (sheetId) {
            delete cloned.sheets[sheetId];
            cloned.sheetOrder = cloned.sheetOrder.filter((id) => id !== sheetId);
          }
        }

        // 5. WORKSHEET RENAME
        else if (
          op.commandId === "sheet.command.set-worksheet-name" ||
          op.commandId === "sheet.mutation.set-worksheet-name"
        ) {
          const sheetId = p.subUnitId || p.sheetId || p.id || Object.keys(cloned.sheets)[0];
          const rawName = p.name || p.worksheetName;
          const cleanName = rawName ? rawName.replace(/^sheets\.tabs\.sheet(\d*)$/i, (_: string, num: string) => `Sheet${num || 1}`) : "";
          if (sheetId && cloned.sheets[sheetId] && cleanName) {
            cloned.sheets[sheetId].name = cleanName;
          }
        }

        // 6. WORKSHEET REORDER
        else if (
          op.commandId === "sheet.command.set-worksheet-order" ||
          op.commandId === "sheet.mutation.set-worksheet-order"
        ) {
          if (Array.isArray(p.order)) {
            cloned.sheetOrder = p.order;
          }
        }

        // 7. WORKSHEET TAB COLOR
        else if (
          op.commandId === "sheet.command.set-tab-color" ||
          op.commandId === "sheet.mutation.set-tab-color"
        ) {
          const sheetId = p.subUnitId || p.sheetId;
          if (sheetId && cloned.sheets[sheetId]) {
            cloned.sheets[sheetId].tabColor = p.color || null;
          }
        }

        // 8. ROW HEIGHT
        else if (
          op.commandId === "sheet.command.set-row-height" ||
          op.commandId === "sheet.mutation.set-row-height" ||
          op.commandId === "sheet.mutation.set-worksheet-row-height"
        ) {
          const sheetId = p.sheetId || p.subUnitId || Object.keys(cloned.sheets)[0];
          const rowIndex = p.rowIndex !== undefined ? p.rowIndex : p.row !== undefined ? p.row : p.index;
          const height = p.height !== undefined ? p.height : p.h;
          if (sheetId && cloned.sheets[sheetId] && rowIndex !== undefined && height !== undefined) {
            if (!cloned.sheets[sheetId].rowData) cloned.sheets[sheetId].rowData = {};
            cloned.sheets[sheetId].rowData![rowIndex] = { h: height };
          }
        }

        // 9. COLUMN WIDTH
        else if (
          op.commandId === "sheet.command.set-col-width" ||
          op.commandId === "sheet.mutation.set-col-width" ||
          op.commandId === "sheet.mutation.set-worksheet-col-width"
        ) {
          const sheetId = p.sheetId || p.subUnitId || Object.keys(cloned.sheets)[0];
          const colIndex = p.colIndex !== undefined ? p.colIndex : p.col !== undefined ? p.col : p.index;
          const width = p.width !== undefined ? p.width : p.w;
          if (sheetId && cloned.sheets[sheetId] && colIndex !== undefined && width !== undefined) {
            if (!cloned.sheets[sheetId].columnData) cloned.sheets[sheetId].columnData = {};
            cloned.sheets[sheetId].columnData![colIndex] = { w: width };
          }
        }

        // 10. MERGES
        else if (
          op.commandId === "sheet.command.add-worksheet-merge" ||
          op.commandId === "sheet.command.add-worksheet-merge-all" ||
          op.commandId === "sheet.command.add-worksheet-merge-horizontal" ||
          op.commandId === "sheet.command.add-worksheet-merge-vertical" ||
          op.commandId === "sheet.mutation.add-worksheet-merge"
        ) {
          const sheetId = p.sheetId || p.subUnitId || Object.keys(cloned.sheets)[0];
          const ranges = p.ranges || (p.range ? [p.range] : []);
          if (sheetId && cloned.sheets[sheetId] && ranges.length > 0) {
            if (!cloned.sheets[sheetId].mergeData) cloned.sheets[sheetId].mergeData = [];
            cloned.sheets[sheetId].mergeData!.push(...ranges);
          }
        } else if (
          op.commandId === "sheet.command.remove-worksheet-merge" ||
          op.commandId === "sheet.mutation.remove-worksheet-merge"
        ) {
          const sheetId = p.sheetId || p.subUnitId || Object.keys(cloned.sheets)[0];
          const ranges = p.ranges || (p.range ? [p.range] : []);
          if (sheetId && cloned.sheets[sheetId] && cloned.sheets[sheetId].mergeData) {
            cloned.sheets[sheetId].mergeData = cloned.sheets[sheetId].mergeData!.filter(
              (m: any) => !ranges.some((r: any) => r.startRow === m.startRow && r.startColumn === m.startColumn)
            );
          }
        }

        // 11. FREEZE PANES
        else if (
          op.commandId === "sheet.command.set-frozen" ||
          op.commandId === "sheet.mutation.set-frozen" ||
          op.commandId === "sheet.command.set-row-frozen" ||
          op.commandId === "sheet.command.set-col-frozen"
        ) {
          const sheetId = p.sheetId || p.subUnitId || Object.keys(cloned.sheets)[0];
          if (sheetId && cloned.sheets[sheetId]) {
            cloned.sheets[sheetId].freeze = {
              xSplit: p.xSplit !== undefined ? p.xSplit : p.colIndex !== undefined ? p.colIndex + 1 : 0,
              ySplit: p.ySplit !== undefined ? p.ySplit : p.rowIndex !== undefined ? p.rowIndex + 1 : 0,
              startRow: p.startRow ?? -1,
              startColumn: p.startColumn ?? -1,
            };
          }
        } else if (
          op.commandId === "sheet.command.cancel-frozen" ||
          op.commandId === "sheet.command.set-frozen-cancel"
        ) {
          const sheetId = p.sheetId || p.subUnitId || Object.keys(cloned.sheets)[0];
          if (sheetId && cloned.sheets[sheetId]) {
            cloned.sheets[sheetId].freeze = { xSplit: 0, ySplit: 0, startRow: -1, startColumn: -1 };
          }
        }
      } catch (err) {
        console.warn(`Failed to replay operation ${op.sequenceNumber} (${op.commandId}):`, err);
      }
    }

    return sanitizeWorkbookFormulas(cloned);
  }

  /**
   * Version History List
   */
  async getVersionHistory(workbookId: string): Promise<VersionEntity[]> {
    return versionRepository.listHistory(workbookId);
  }

  /**
   * Create a blank workbook with default Sheet1
   */
  async createBlankWorkbook(options?: { name?: string; description?: string }): Promise<{
    workbook: WorkbookEntity;
    snapshot: SnapshotEntity;
    version: VersionEntity;
  }> {
    const unitId = `wb_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const name = options?.name?.trim() || "Untitled spreadsheet";
    
    const blankWorkbookData: IWorkbookData = {
      id: unitId,
      unitId,
      name,
      appVersion: "0.2.15",
      locale: "enUS",
      sheetOrder: ["sheet-1"],
      styles: {},
      sheets: {
        "sheet-1": {
          id: "sheet-1",
          name: "Sheet1",
          rowCount: 100,
          columnCount: 26,
          cellData: {},
        },
      },
    };

    return this.createWorkbook({
      unitId,
      name,
      description: options?.description || undefined,
      initialData: blankWorkbookData,
    });
  }

  /**
   * Import a Univer IWorkbookData JSON object into PostgreSQL
   */
  async importWorkbook(
    rawJson: any,
    options?: { name?: string; description?: string }
  ): Promise<{
    workbook: WorkbookEntity;
    snapshot: SnapshotEntity;
    version: VersionEntity;
  }> {
    if (!rawJson || typeof rawJson !== "object") {
      throw new Error("Invalid workbook JSON payload");
    }

    const unitId = `wb_imported_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const name = options?.name?.trim() || rawJson.name || "Imported Spreadsheet";

    // Ensure valid sheet structure
    let sheets: Record<string, IWorksheetData> = {};
    let sheetOrder: string[] = [];

    if (rawJson.sheets && typeof rawJson.sheets === "object" && Object.keys(rawJson.sheets).length > 0) {
      sheets = rawJson.sheets;
      sheetOrder = Array.isArray(rawJson.sheetOrder) && rawJson.sheetOrder.length > 0
        ? rawJson.sheetOrder
        : Object.keys(sheets);
    } else {
      sheets = {
        "sheet-1": {
          id: "sheet-1",
          name: "Sheet1",
          rowCount: 100,
          columnCount: 26,
          cellData: {},
        },
      };
      sheetOrder = ["sheet-1"];
    }

    const importedData: IWorkbookData = {
      id: unitId,
      unitId,
      name,
      appVersion: rawJson.appVersion || "0.2.15",
      locale: rawJson.locale || "enUS",
      sheetOrder,
      styles: rawJson.styles || {},
      sheets,
    };

    return this.createWorkbook({
      unitId,
      name,
      description: options?.description || `Imported on ${new Date().toLocaleDateString()}`,
      initialData: importedData,
    });
  }

  /**
   * Export reconstructed IWorkbookData JSON for download
   */
  async exportWorkbook(idOrUnitId: string): Promise<{
    workbook: WorkbookEntity;
    reconstructedData: IWorkbookData;
  }> {
    const loaded = await this.loadWorkbook(idOrUnitId);
    if (!loaded.reconstructedData) {
      throw new Error("Failed to reconstruct workbook data for export");
    }
    return {
      workbook: loaded.workbook,
      reconstructedData: loaded.reconstructedData,
    };
  }

  /**
   * Update workbook metadata
   */
  async updateWorkbookMetadata(
    id: string,
    data: { name?: string; description?: string }
  ): Promise<WorkbookEntity> {
    invalidateWorkbookCache(id);
    const updated = await workbookRepository.updateMetadata(id, data);
    if (updated.unitId && updated.unitId !== id) {
      invalidateWorkbookCache(updated.unitId);
    }
    return updated;
  }

  /**
   * Diagnostic statistics for database health
   */
  async getDatabaseStats(): Promise<DatabaseStats> {
    const [workbooksCount, worksheetsCount, snapshotsCount, operationsCount, versionsCount, totalSnapshotBytes] =
      await Promise.all([
        workbookRepository.count(),
        worksheetRepository.count(),
        snapshotRepository.count(),
        operationRepository.count(),
        versionRepository.count(),
        snapshotRepository.totalBytes(),
      ]);

    return {
      connected: true,
      databaseName: "PostgreSQL",
      workbooksCount,
      worksheetsCount,
      snapshotsCount,
      operationsCount,
      versionsCount,
      totalSnapshotBytes,
      latestOperationSeq: operationsCount,
    };
  }
}

export const workbookPersistenceService = new WorkbookPersistenceService();
