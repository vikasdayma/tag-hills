import { prisma } from "@/lib/db/prisma";
import {
  workbookPersistenceService,
  registerConnectionPropagationHandler,
} from "../persistence/services/workbook-persistence.service";
import { worksheetRepository } from "../persistence/repositories/worksheet.repository";
import {
  CreateConnectionDto,
  UpdateConnectionDto,
  ConnectionFilterDto,
  ConnectionValidationResult,
  SpreadsheetConnectionEntity,
  ConnectionType,
  ConnectionStatus,
} from "./types";

export class ConnectionService {
  /**
   * Validate connection parameters before creation or update
   */
  async validateConnection(dto: Partial<CreateConnectionDto>): Promise<ConnectionValidationResult> {
    const errors: string[] = [];
    const warnings: string[] = [];
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!dto.name || dto.name.trim().length === 0) {
      errors.push("Connection name is required.");
    }

    if (!dto.sourceWorkbookId) {
      errors.push("Source workbook is required.");
    }

    if (!dto.targetWorkbookId) {
      errors.push("Target workbook is required.");
    }

    if (dto.sourceColumnId === undefined || dto.sourceColumnId === null || String(dto.sourceColumnId).trim() === "") {
      errors.push("Source column mapping is required.");
    }

    if (dto.targetColumnId === undefined || dto.targetColumnId === null || String(dto.targetColumnId).trim() === "") {
      errors.push("Target column mapping is required.");
    }

    // Verify source workbook exists
    if (dto.sourceWorkbookId && uuidRegex.test(dto.sourceWorkbookId)) {
      const sourceWb = await prisma.workbook.findUnique({
        where: { id: dto.sourceWorkbookId },
        include: { worksheets: true },
      });
      if (!sourceWb) {
        errors.push("Source workbook does not exist.");
      } else {
        if (!dto.sourceWorksheetId && sourceWb.worksheets.length > 0) {
          dto.sourceWorksheetId = sourceWb.worksheets[0].id;
        }
        const sourceWs = sourceWb.worksheets.find(
          w => w.id === dto.sourceWorksheetId || w.sheetId === dto.sourceWorksheetId
        );
        if (!sourceWs) errors.push("Source worksheet does not exist in the selected workbook.");
      }
    } else if (dto.sourceWorkbookId) {
      errors.push("Invalid source workbook ID format.");
    }

    // Verify target workbook exists
    if (dto.targetWorkbookId && uuidRegex.test(dto.targetWorkbookId)) {
      const targetWb = await prisma.workbook.findUnique({
        where: { id: dto.targetWorkbookId },
        include: { worksheets: true },
      });
      if (!targetWb) {
        errors.push("Target workbook does not exist.");
      } else {
        if (!dto.targetWorksheetId && targetWb.worksheets.length > 0) {
          dto.targetWorksheetId = targetWb.worksheets[0].id;
        }
        const targetWs = targetWb.worksheets.find(
          w => w.id === dto.targetWorksheetId || w.sheetId === dto.targetWorksheetId
        );
        if (!targetWs) errors.push("Target worksheet does not exist in the selected workbook.");
      }
    } else if (dto.targetWorkbookId) {
      errors.push("Invalid target workbook ID format.");
    }

    // Lookup specific validation
    if (dto.connectionType === "LOOKUP") {
      if (
        dto.lookupConfig?.sourceKeyCol === undefined ||
        dto.lookupConfig?.sourceKeyCol === null ||
        String(dto.lookupConfig.sourceKeyCol).trim() === "" ||
        dto.lookupConfig?.targetKeyCol === undefined ||
        dto.lookupConfig?.targetKeyCol === null ||
        String(dto.lookupConfig.targetKeyCol).trim() === ""
      ) {
        errors.push("Lookup connection requires both Source Key Column and Target Key Column mappings.");
      }
    }

    // Check if source and target map to the exact same column
    if (
      dto.sourceWorkbookId &&
      dto.targetWorkbookId &&
      dto.sourceWorkbookId === dto.targetWorkbookId &&
      dto.sourceWorksheetId === dto.targetWorksheetId &&
      String(dto.sourceColumnId) === String(dto.targetColumnId)
    ) {
      errors.push("Source and target cannot be the exact same column");
    }

    // Cycle detection in connection graph
    if (
      dto.sourceWorkbookId &&
      uuidRegex.test(dto.sourceWorkbookId) &&
      dto.targetWorkbookId &&
      uuidRegex.test(dto.targetWorkbookId)
    ) {
      const isCycle = await this.detectCycle(
        dto.sourceWorkbookId,
        dto.sourceWorksheetId || "",
        dto.targetWorkbookId,
        dto.targetWorksheetId || ""
      );
      if (isCycle) {
        errors.push("Circular connection detected! Target worksheet already feeds back into source worksheet.");
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * DFS Cycle detection across existing active connections
   */
  private async detectCycle(
    sourceWbId: string,
    sourceWsId: string,
    targetWbId: string,
    targetWsId: string
  ): Promise<boolean> {
    // If source and target are the exact same worksheet, intra-sheet column mapping is valid
    if (sourceWbId === targetWbId && sourceWsId === targetWsId) {
      return false;
    }

    const allConnections = await prisma.spreadsheetConnection.findMany({
      where: { status: "ACTIVE" },
      select: {
        sourceWorkbookId: true,
        sourceWorksheetId: true,
        targetWorkbookId: true,
        targetWorksheetId: true,
      },
    });

    const adj = new Map<string, string[]>();
    for (const c of allConnections) {
      const u = `${c.sourceWorkbookId}:${c.sourceWorksheetId}`;
      const v = `${c.targetWorkbookId}:${c.targetWorksheetId}`;
      if (!adj.has(u)) adj.set(u, []);
      adj.get(u)!.push(v);
    }

    const startNode = `${targetWbId}:${targetWsId}`;
    const targetNode = `${sourceWbId}:${sourceWsId}`;
    const visited = new Set<string>();
    const stack = [startNode];

    while (stack.length > 0) {
      const curr = stack.pop()!;
      if (curr === targetNode) return true;
      if (!visited.has(curr)) {
        visited.add(curr);
        const neighbors = adj.get(curr) || [];
        for (const n of neighbors) {
          if (!visited.has(n)) stack.push(n);
        }
      }
    }

    return false;
  }

  /**
   * Generate real live side-by-side preview of source, target, and simulated connected result
   */
  async generateLivePreview(dto: CreateConnectionDto) {
    const sourceWb = await workbookPersistenceService.loadWorkbook(dto.sourceWorkbookId);
    const targetWb = await workbookPersistenceService.loadWorkbook(dto.targetWorkbookId);

    const sourceData = sourceWb.reconstructedData;
    const targetData = targetWb.reconstructedData;

    const sDbSheets = await prisma.worksheet.findMany({ where: { workbookId: dto.sourceWorkbookId } });
    const matchedSourceDb = sDbSheets.find(w => w.id === dto.sourceWorksheetId || w.sheetId === dto.sourceWorksheetId);
    const sWsEntries = Object.entries(sourceData?.sheets || {});
    const sWsMatch = sWsEntries.find(([k, s]: any) => k === dto.sourceWorksheetId || s.id === dto.sourceWorksheetId || (matchedSourceDb && (k === matchedSourceDb.sheetId || s.id === matchedSourceDb.sheetId || k === matchedSourceDb.id))) || sWsEntries[0];
    const sWs = sWsMatch ? (sWsMatch[1] as any) : ({} as any);

    const tDbSheets = await prisma.worksheet.findMany({ where: { workbookId: dto.targetWorkbookId } });
    const matchedTargetDb = tDbSheets.find(w => w.id === dto.targetWorksheetId || w.sheetId === dto.targetWorksheetId);
    const tWsEntries = Object.entries(targetData?.sheets || {});
    const tWsMatch = tWsEntries.find(([k, s]: any) => k === dto.targetWorksheetId || s.id === dto.targetWorksheetId || (matchedTargetDb && (k === matchedTargetDb.sheetId || s.id === matchedTargetDb.sheetId || k === matchedTargetDb.id))) || tWsEntries[0];
    const tWs = tWsMatch ? (tWsMatch[1] as any) : ({} as any);

    const sourceCells = sWs?.cellData || {};
    const targetCells = tWs?.cellData || {};

    const sourceCol = parseInt(String(dto.sourceColumnId), 10);
    const targetCol = parseInt(String(dto.targetColumnId), 10);

    const sRow0 = sWs?.cellData?.[0] || sWs?.cellData?.["0"] || {};
    const tRow0 = tWs?.cellData?.[0] || tWs?.cellData?.["0"] || {};

    const sourceHeaders = Object.entries(sRow0).map(([k, v]: [string, any]) => ({
      index: parseInt(k, 10),
      label: v?.v ? String(v.v) : `Column ${String.fromCharCode(65 + parseInt(k, 10))}`,
    }));
    const targetHeaders = Object.entries(tRow0).map(([k, v]: [string, any]) => ({
      index: parseInt(k, 10),
      label: v?.v ? String(v.v) : `Column ${String.fromCharCode(65 + parseInt(k, 10))}`,
    }));

    const previewRows: Array<{
      row: number;
      sourceVal: any;
      targetValBefore: any;
      targetValAfter: any;
    }> = [];

    for (let r = 0; r <= 6; r++) {
      const sVal = (sourceCells as any)[r]?.[sourceCol]?.v ?? (sourceCells as any)[String(r)]?.[String(sourceCol)]?.v ?? "";
      const tValBefore = (targetCells as any)[r]?.[targetCol]?.v ?? (targetCells as any)[String(r)]?.[String(targetCol)]?.v ?? "";
      const tValAfter = r === 0 ? tValBefore : (dto.connectionType === "ONE_WAY_SYNC" || dto.connectionType === "REFERENCE" ? sVal : tValBefore);

      previewRows.push({
        row: r,
        sourceVal: sVal,
        targetValBefore: tValBefore,
        targetValAfter: tValAfter,
      });
    }

    const simulatedRows: any[][] = [];
    const maxTargetCols = Math.max(tWs?.columnCount || 6, 6);

    // Build source lookup map if LOOKUP
    const sourceLookupMap = new Map<string, any>();
    if (dto.connectionType === "LOOKUP" && dto.lookupConfig) {
      const sKeyCol = parseInt(String(dto.lookupConfig.sourceKeyCol || 0), 10);
      const retCol = parseInt(String(dto.lookupConfig.returnCol ?? dto.sourceColumnId), 10);
      for (const [rKey, rowObj] of Object.entries<any>(sourceCells)) {
        const rNum = parseInt(rKey, 10);
        if (rNum === 0) continue;
        const kVal = rowObj?.[sKeyCol]?.v ?? rowObj?.[String(sKeyCol)]?.v;
        const rVal = rowObj?.[retCol]?.v ?? rowObj?.[String(retCol)]?.v;
        if (kVal !== undefined && kVal !== null && rVal !== undefined) {
          sourceLookupMap.set(String(kVal).trim().toLowerCase(), rVal);
        }
      }
    }

    const tRowKeys = Object.keys(targetCells)
      .map(k => parseInt(k, 10))
      .filter(k => k > 0)
      .sort((a, b) => a - b);
    const rowsToSimulate = tRowKeys.length > 0 ? tRowKeys : [1, 2, 3, 4, 5];

    for (const r of rowsToSimulate) {
      const rowArr: any[] = [];
      const rowObj = (targetCells as any)[r] || (targetCells as any)[String(r)] || {};
      for (let c = 0; c < maxTargetCols; c++) {
        let cellVal = rowObj?.[c]?.v ?? rowObj?.[String(c)]?.v ?? "";
        if (c === targetCol) {
          if (dto.connectionType === "LOOKUP" && dto.lookupConfig) {
            const tKeyCol = parseInt(String(dto.lookupConfig.targetKeyCol || 0), 10);
            const targetKeyVal = rowObj?.[tKeyCol]?.v ?? rowObj?.[String(tKeyCol)]?.v;
            if (targetKeyVal !== undefined && targetKeyVal !== null) {
              const matched = sourceLookupMap.get(String(targetKeyVal).trim().toLowerCase());
              if (matched !== undefined) cellVal = matched;
            }
          } else if (dto.connectionType === "ONE_WAY_SYNC" || dto.connectionType === "REFERENCE") {
            const sVal = (sourceCells as any)[r]?.[sourceCol]?.v ?? (sourceCells as any)[String(r)]?.[String(sourceCol)]?.v;
            if (sVal !== undefined) cellVal = sVal;
          }
        }
        rowArr.push(cellVal);
      }
      simulatedRows.push(rowArr);
    }

    return {
      connectionType: dto.connectionType,
      sourceWorkbookName: sourceWb.workbook.name,
      targetWorkbookName: targetWb.workbook.name,
      sourceHeaders,
      targetHeaders,
      previewRows,
      simulatedRows,
    };
  }

  /**
   * Create a new spreadsheet connection and perform initial data synchronization
   */
  async createConnection(
    dto: CreateConnectionDto,
    createdById?: string,
    actorName?: string
  ): Promise<SpreadsheetConnectionEntity> {
    const validation = await this.validateConnection(dto);
    if (!validation.valid) {
      throw new Error(`Connection validation failed: ${validation.errors.join(", ")}`);
    }

    // Find source and target column display names if available
    let sourceColName = dto.sourceColumnName;
    let targetColName = dto.targetColumnName;

    try {
      const [sourceWb, targetWb] = await Promise.all([
        workbookPersistenceService.loadWorkbook(dto.sourceWorkbookId),
        workbookPersistenceService.loadWorkbook(dto.targetWorkbookId),
      ]);

      if (!sourceColName && sourceWb.reconstructedData) {
        const sWs = Object.values(sourceWb.reconstructedData.sheets || {})[0];
        const sColIdx = parseInt(String(dto.sourceColumnId), 10);
        const cell0 = sWs?.cellData?.["0"]?.[sColIdx] || sWs?.cellData?.[0]?.[sColIdx];
        sourceColName = cell0?.v ? String(cell0.v) : `Column ${String.fromCharCode(65 + sColIdx)}`;
      }

      if (!targetColName && targetWb.reconstructedData) {
        const tWs = Object.values(targetWb.reconstructedData.sheets || {})[0];
        const tColIdx = parseInt(String(dto.targetColumnId), 10);
        const cell0 = tWs?.cellData?.["0"]?.[tColIdx] || tWs?.cellData?.[0]?.[tColIdx];
        targetColName = cell0?.v ? String(cell0.v) : `Column ${String.fromCharCode(65 + tColIdx)}`;
      }
    } catch {
      // Fallback
    }

    const created = await prisma.spreadsheetConnection.create({
      data: {
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        connectionType: dto.connectionType || "LOOKUP",
        status: "ACTIVE",
        sourceWorkspaceId: dto.sourceWorkspaceId || null,
        sourceWorkbookId: dto.sourceWorkbookId,
        sourceWorksheetId: dto.sourceWorksheetId,
        sourceColumnId: String(dto.sourceColumnId),
        sourceColumnName: sourceColName || null,
        targetWorkspaceId: dto.targetWorkspaceId || null,
        targetWorkbookId: dto.targetWorkbookId,
        targetWorksheetId: dto.targetWorksheetId,
        targetColumnId: String(dto.targetColumnId),
        targetColumnName: targetColName || null,
        lookupConfig: (dto.lookupConfig as any) || null,
        syncDirection: dto.syncDirection || "ONE_WAY",
        createdById: createdById || null,
      },
    });

    // Trigger immediate initial data synchronization
    await this.propagateChange({
      sourceWorkbookId: dto.sourceWorkbookId,
      sourceWorksheetId: dto.sourceWorksheetId,
      depth: 0,
    });

    return created as unknown as SpreadsheetConnectionEntity;
  }

  /**
   * List connections with optional filtering
   */
  async listConnections(filter?: ConnectionFilterDto): Promise<SpreadsheetConnectionEntity[]> {
    const where: any = {};

    if (filter?.workbookId) {
      where.OR = [
        { sourceWorkbookId: filter.workbookId },
        { targetWorkbookId: filter.workbookId },
      ];
    }

    if (filter?.workspaceId) {
      where.OR = [
        { sourceWorkspaceId: filter.workspaceId },
        { targetWorkspaceId: filter.workspaceId },
      ];
    }

    if (filter?.status) {
      where.status = filter.status;
    }

    if (filter?.connectionType) {
      where.connectionType = filter.connectionType;
    }

    const records = await prisma.spreadsheetConnection.findMany({
      where,
      include: {
        sourceWorkbook: { select: { id: true, name: true, unitId: true } },
        targetWorkbook: { select: { id: true, name: true, unitId: true } },
        createdBy: { select: { id: true, name: true, username: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return records as unknown as SpreadsheetConnectionEntity[];
  }

  /**
   * Get single connection by ID
   */
  async getConnection(id: string): Promise<SpreadsheetConnectionEntity | null> {
    const record = await prisma.spreadsheetConnection.findUnique({
      where: { id },
      include: {
        sourceWorkbook: { select: { id: true, name: true, unitId: true } },
        targetWorkbook: { select: { id: true, name: true, unitId: true } },
        createdBy: { select: { id: true, name: true, username: true } },
      },
    });

    return (record as unknown as SpreadsheetConnectionEntity) || null;
  }

  /**
   * Update connection configuration or toggle status
   */
  async updateConnection(
    id: string,
    dto: UpdateConnectionDto,
    actorId?: string,
    actorName?: string
  ): Promise<SpreadsheetConnectionEntity> {
    const existing = await prisma.spreadsheetConnection.findUnique({ where: { id } });
    if (!existing) {
      throw new Error(`Connection not found: ${id}`);
    }

    const updated = await prisma.spreadsheetConnection.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name.trim() }),
        ...(dto.description !== undefined && { description: dto.description?.trim() || null }),
        ...(dto.connectionType !== undefined && { connectionType: dto.connectionType }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.lookupConfig !== undefined && { lookupConfig: dto.lookupConfig as any }),
        ...(dto.syncDirection !== undefined && { syncDirection: dto.syncDirection }),
      },
      include: {
        sourceWorkbook: { select: { id: true, name: true, unitId: true } },
        targetWorkbook: { select: { id: true, name: true, unitId: true } },
      },
    });

    // If status re-enabled to ACTIVE, re-sync data
    if (dto.status === "ACTIVE" && existing.status !== "ACTIVE") {
      await this.propagateChange({
        sourceWorkbookId: updated.sourceWorkbookId,
        sourceWorksheetId: updated.sourceWorksheetId,
        depth: 0,
      });
    }

    return updated as unknown as SpreadsheetConnectionEntity;
  }

  /**
   * Delete a spreadsheet connection
   */
  async deleteConnection(
    id: string,
    actorId?: string,
    actorName?: string
  ): Promise<{ success: boolean }> {
    const existing = await prisma.spreadsheetConnection.findUnique({ where: { id } });
    if (!existing) return { success: false };

    await prisma.spreadsheetConnection.delete({ where: { id } });
    return { success: true };
  }

  /**
   * Manually trigger on-demand sync for a specific connection
   */
  async manualSyncConnection(connectionId: string): Promise<{ success: boolean; rowsUpdated: number; message: string }> {
    const conn = await prisma.spreadsheetConnection.findUnique({
      where: { id: connectionId },
      include: { sourceWorkbook: true, targetWorkbook: true },
    });
    if (!conn) throw new Error("Connection not found");

    await this.propagateChange({
      sourceWorkbookId: conn.sourceWorkbookId,
      sourceWorksheetId: conn.sourceWorksheetId,
      depth: 0,
    });

    await prisma.spreadsheetConnection.update({
      where: { id: connectionId },
      data: { lastSyncAt: new Date(), status: "ACTIVE", errorMessage: null },
    });

    return {
      success: true,
      rowsUpdated: 1,
      message: `Connection "${conn.name}" synchronized successfully.`,
    };
  }

  /**
   * Real-Time Connection Propagation Engine (One-Way Sync, Two-Way Sync, Reference, Lookup)
   */
  async propagateChange(params: {
    sourceWorkbookId: string;
    sourceWorksheetId: string;
    originOpId?: string;
    depth?: number;
  }): Promise<void> {
    const depth = params.depth || 0;
    if (depth > 6) {
      console.warn(`Connection propagation recursion depth exceeded at workbook ${params.sourceWorkbookId}`);
      return;
    }

    // Find all active connections originating from this source (or reverse for TWO_WAY_SYNC)
    const connections = await prisma.spreadsheetConnection.findMany({
      where: {
        OR: [
          { sourceWorkbookId: params.sourceWorkbookId, status: "ACTIVE" },
          { targetWorkbookId: params.sourceWorkbookId, connectionType: "TWO_WAY_SYNC", status: "ACTIVE" },
        ],
      },
    });

    if (connections.length === 0) return;

    // Load source workbook data
    const sourceLoaded = await workbookPersistenceService.loadWorkbook(params.sourceWorkbookId);
    if (!sourceLoaded.reconstructedData) return;

    // Resolve source worksheet against DB records and reconstructed sheets
    const sourceDbSheets = await prisma.worksheet.findMany({ where: { workbookId: params.sourceWorkbookId } });
    const matchedSourceDbWs = sourceDbSheets.find(
      w => w.id === params.sourceWorksheetId || w.sheetId === params.sourceWorksheetId
    );

    const sourceWsEntries = Object.entries(sourceLoaded.reconstructedData.sheets || {});
    const sourceWsMatch = sourceWsEntries.find(
      ([k, s]) =>
        k === params.sourceWorksheetId ||
        s.id === params.sourceWorksheetId ||
        (matchedSourceDbWs && (k === matchedSourceDbWs.sheetId || s.id === matchedSourceDbWs.sheetId || k === matchedSourceDbWs.id)) ||
        !params.sourceWorksheetId
    );
    if (!sourceWsMatch) return;
    const [, sourceWs] = sourceWsMatch;
    const sourceCellData = sourceWs.cellData || {};

    for (const conn of connections) {
      try {
        const isReverseTwoWay = conn.targetWorkbookId === params.sourceWorkbookId && conn.connectionType === "TWO_WAY_SYNC";
        const actualTargetWbId = isReverseTwoWay ? conn.sourceWorkbookId : conn.targetWorkbookId;
        const actualTargetWsId = isReverseTwoWay ? conn.sourceWorksheetId : conn.targetWorksheetId;
        const sourceCol = parseInt(isReverseTwoWay ? conn.targetColumnId : conn.sourceColumnId, 10);
        const targetCol = parseInt(isReverseTwoWay ? conn.sourceColumnId : conn.targetColumnId, 10);

        // Verify that connection applies to this source worksheet
        const configuredSourceWsId = isReverseTwoWay ? conn.targetWorksheetId : conn.sourceWorksheetId;
        if (configuredSourceWsId) {
          const isMatch =
            configuredSourceWsId === params.sourceWorksheetId ||
            (matchedSourceDbWs && (configuredSourceWsId === matchedSourceDbWs.id || configuredSourceWsId === matchedSourceDbWs.sheetId)) ||
            (sourceWsMatch && (configuredSourceWsId === sourceWsMatch[0] || configuredSourceWsId === sourceWs.id));
          if (!isMatch) continue;
        }

        // Load target workbook
        const targetLoaded = await workbookPersistenceService.loadWorkbook(actualTargetWbId);
        if (!targetLoaded.reconstructedData) continue;

        // Resolve target worksheet
        const targetDbSheets = await prisma.worksheet.findMany({ where: { workbookId: actualTargetWbId } });
        const matchedTargetDbWs = targetDbSheets.find(
          w => w.id === actualTargetWsId || w.sheetId === actualTargetWsId
        );

        const targetWsEntries = Object.entries(targetLoaded.reconstructedData.sheets || {});
        const targetWsMatch = targetWsEntries.find(
          ([k, s]) =>
            k === actualTargetWsId ||
            s.id === actualTargetWsId ||
            (matchedTargetDbWs && (k === matchedTargetDbWs.sheetId || s.id === matchedTargetDbWs.sheetId || k === matchedTargetDbWs.id)) ||
            !actualTargetWsId
        );

        if (!targetWsMatch) {
          await prisma.spreadsheetConnection.update({
            where: { id: conn.id },
            data: { status: "BROKEN", errorMessage: "Target worksheet not found" },
          });
          continue;
        }

        const [targetSheetKey, targetWs] = targetWsMatch;
        const targetCellData = targetWs.cellData || {};
        const targetUpdates: Record<string, Record<string, any>> = {};

        if (conn.connectionType === "REFERENCE" || conn.connectionType === "ONE_WAY_SYNC" || conn.connectionType === "TWO_WAY_SYNC") {
          // Row-by-row sync from source column to target column
          const allRowKeys = new Set([
            ...Object.keys(sourceCellData),
            ...Object.keys(targetCellData),
          ]);
          const maxRows = Math.max(
            ...Array.from(allRowKeys).map(k => parseInt(k, 10) || 0),
            10
          );

          for (let r = 1; r <= maxRows; r++) {
            const sourceVal =
              (sourceCellData as any)[r]?.[sourceCol]?.v ??
              (sourceCellData as any)[String(r)]?.[String(sourceCol)]?.v;

            const targetCurrentVal =
              (targetCellData as any)[r]?.[targetCol]?.v ??
              (targetCellData as any)[String(r)]?.[String(targetCol)]?.v;

            if (sourceVal !== undefined && sourceVal !== null) {
              if (sourceVal !== targetCurrentVal) {
                if (!targetUpdates[r]) targetUpdates[r] = {};
                targetUpdates[r][targetCol] = { v: sourceVal };
              }
            } else if (targetCurrentVal !== undefined && targetCurrentVal !== null && targetCurrentVal !== "") {
              // Source cell was cleared: propagate empty string to target
              if (!targetUpdates[r]) targetUpdates[r] = {};
              targetUpdates[r][targetCol] = { v: "" };
            }
          }
        } else if (conn.connectionType === "LOOKUP" && conn.lookupConfig) {
          const cfg = conn.lookupConfig as any;
          const sKeyCol = parseInt(cfg.sourceKeyCol, 10);
          const tKeyCol = parseInt(cfg.targetKeyCol, 10);
          const retCol = cfg.returnCol !== undefined ? parseInt(cfg.returnCol, 10) : sourceCol;

          // Build index of source rows by source key value
          const sourceLookupMap = new Map<string, any>();
          for (const [r, rowObj] of Object.entries<any>(sourceCellData)) {
            if (parseInt(r, 10) === 0) continue; // Skip header row
            const keyVal = rowObj?.[sKeyCol]?.v ?? rowObj?.[String(sKeyCol)]?.v;
            const retVal = rowObj?.[retCol]?.v ?? rowObj?.[String(retCol)]?.v;
            if (keyVal !== undefined && keyVal !== null && String(keyVal).trim() !== "") {
              sourceLookupMap.set(String(keyVal).trim().toLowerCase(), retVal);
            }
          }

          // Match each target row against source lookup index
          for (const [r, rowObj] of Object.entries<any>(targetCellData)) {
            const rNum = parseInt(r, 10);
            if (rNum === 0) continue; // Skip header row
            const targetKeyVal = rowObj?.[tKeyCol]?.v ?? rowObj?.[String(tKeyCol)]?.v;
            if (targetKeyVal !== undefined && targetKeyVal !== null) {
              const matchedVal = sourceLookupMap.get(String(targetKeyVal).trim().toLowerCase());
              if (matchedVal !== undefined) {
                const targetCurrentVal = rowObj?.[targetCol]?.v ?? rowObj?.[String(targetCol)]?.v;
                if (targetCurrentVal !== matchedVal) {
                  if (!targetUpdates[rNum]) targetUpdates[rNum] = {};
                  targetUpdates[rNum][targetCol] = { v: matchedVal };
                }
              }
            }
          }
        }

        // If target updates were computed, persist mutation to target workbook
        if (Object.keys(targetUpdates).length > 0) {
          await workbookPersistenceService.appendOperation({
            workbookId: actualTargetWbId,
            commandId: "sheet.command.set-range-values",
            operationType: "MUTATION",
            payload: {
              subUnitId: targetSheetKey,
              cellValue: targetUpdates,
            },
            baseVersion: targetLoaded.workbook.currentVersion,
            actor: `connection-engine:${conn.name}`,
          });

          await prisma.spreadsheetConnection.update({
            where: { id: conn.id },
            data: { lastSyncAt: new Date(), errorMessage: null },
          });

          // Recursively propagate downstream changes
          await this.propagateChange({
            sourceWorkbookId: actualTargetWbId,
            sourceWorksheetId: targetSheetKey,
            originOpId: params.originOpId,
            depth: depth + 1,
          });
        }
      } catch (err: any) {
        console.error(`Failed to propagate connection ${conn.id}:`, err);
        await prisma.spreadsheetConnection.update({
          where: { id: conn.id },
          data: { status: "ERROR", errorMessage: err?.message || "Propagation failed" },
        });
      }
    }
  }
}

export const connectionService = new ConnectionService();

registerConnectionPropagationHandler(async (params) => {
  await connectionService.propagateChange(params);
});
