import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { workbookPersistenceService } from "../lib/persistence/services/workbook-persistence.service";
import { workbookRepository } from "../lib/persistence/repositories/workbook.repository";
import { worksheetRepository } from "../lib/persistence/repositories/worksheet.repository";
import { snapshotRepository } from "../lib/persistence/repositories/snapshot.repository";
import { operationRepository } from "../lib/persistence/repositories/operation.repository";
import { versionRepository } from "../lib/persistence/repositories/version.repository";
import { IWorkbookData } from "../lib/persistence/types";

describe("Univer Production-Grade Persistence Architecture - Laboratory Test Suite", () => {
  const testUnitId = `wb_test_${Date.now()}`;
  let workbookId: string;

  const initialWorkbookData: IWorkbookData = {
    id: testUnitId,
    unitId: testUnitId,
    name: "Persistence Lab Test Spreadsheet",
    appVersion: "0.2.15",
    locale: "enUS",
    sheetOrder: ["sheet-1", "sheet-2"],
    styles: {
      s_header: { bl: 1, fs: 12, bg: { rgb: "#1e293b" }, cl: { rgb: "#ffffff" } },
      s_num: { n: { pattern: "$#,##0.00" } },
    },
    sheets: {
      "sheet-1": {
        id: "sheet-1",
        name: "Financial Data",
        rowCount: 100,
        columnCount: 20,
        tabColor: "#10b981",
        freeze: { xSplit: 0, ySplit: 1, startRow: 1, startColumn: 0 },
        mergeData: [{ startRow: 0, endRow: 0, startColumn: 0, endColumn: 3 }],
        rowData: { 0: { h: 36 } },
        columnData: { 0: { w: 150 } },
        cellData: {
          0: { 0: { v: "Q3 FINANCIAL REPORT", s: "s_header" } },
          1: { 0: { v: "Gross Sales" }, 1: { v: 500000, s: "s_num" } },
          2: { 0: { v: "Cost of Goods" }, 1: { v: 200000, s: "s_num" } },
          3: { 0: { v: "Net Profit" }, 1: { v: 300000, f: "=B2-B3", s: "s_num" } },
        },
      },
      "sheet-2": {
        id: "sheet-2",
        name: "Summary Notes",
        rowCount: 50,
        columnCount: 10,
        cellData: {
          0: { 0: { v: "Notes & Annotations" } },
        },
      },
    },
  };

  afterAll(async () => {
    if (workbookId) {
      await workbookRepository.delete(workbookId).catch(() => {});
    }
  });

  // ==========================================================================
  // TEST 1: Create Workbook → Save → Reload → Workbook Survives
  // ==========================================================================
  it("TEST 1: Create workbook in Univer → Save → Reload → Workbook survives", async () => {
    const created = await workbookPersistenceService.createWorkbook({
      unitId: testUnitId,
      name: "Persistence Lab Test Spreadsheet",
      description: "Automated test workbook",
      initialData: initialWorkbookData,
    });

    expect(created.workbook).toBeDefined();
    expect(created.workbook.id).toBeDefined();
    expect(created.workbook.unitId).toBe(testUnitId);
    expect(created.snapshot.versionNumber).toBe(1);
    expect(created.version.versionNumber).toBe(1);

    workbookId = created.workbook.id;

    // Reload from Database
    const loaded = await workbookPersistenceService.loadWorkbook(workbookId);
    expect(loaded.workbook.name).toBe("Persistence Lab Test Spreadsheet");
    expect(loaded.snapshot).toBeDefined();
    expect(loaded.snapshot?.snapshotData.sheetOrder).toEqual(["sheet-1", "sheet-2"]);
    expect(loaded.worksheets.length).toBe(2);
  });

  // ==========================================================================
  // TEST 2: Edit Cell → Operation Captured → Database Updated → Reload
  // ==========================================================================
  it("TEST 2: Edit a cell → operation captured → database updated → reload → edit survives", async () => {
    const opResult = await workbookPersistenceService.appendOperation({
      workbookId,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: {
        sheetId: "sheet-1",
        cellValue: {
          1: { 1: { v: 550000 } }, // Updated Gross Sales from 500k to 550k
        },
      },
      baseVersion: 1,
      actor: "test-runner",
    });

    expect(opResult.operation.sequenceNumber).toBe(1);
    expect(opResult.newVersion).toBe(2);

    // Reload and check reconstructed state
    const loaded = await workbookPersistenceService.loadWorkbook(workbookId);
    expect(loaded.uncompactedOperations.length).toBe(1);
    expect(loaded.reconstructedData?.sheets["sheet-1"].cellData?.[1]?.[1]?.v).toBe(550000);
  });

  // ==========================================================================
  // TEST 3: Change Formula → Formula Persists → Reload → Formula Exists
  // ==========================================================================
  it("TEST 3: Change formula → formula persists → reload → formula exists", async () => {
    await workbookPersistenceService.appendOperation({
      workbookId,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: {
        sheetId: "sheet-1",
        cellValue: {
          3: { 1: { v: 350000, f: "=B2*0.65" } }, // Changed formula from "=B2-B3" to "=B2*0.65"
        },
      },
      baseVersion: 2,
    });

    const loaded = await workbookPersistenceService.loadWorkbook(workbookId);
    const cell = loaded.reconstructedData?.sheets["sheet-1"].cellData?.[3]?.[1];
    expect(cell?.f).toBe("=B2*0.65");
  });

  // ==========================================================================
  // TEST 4: Change Formatting → Style Persists → Reload
  // ==========================================================================
  it("TEST 4: Change formatting → style persists → reload → formatting exists", async () => {
    // Modify styles in snapshot
    const currentData = (await workbookPersistenceService.loadWorkbook(workbookId)).reconstructedData!;
    currentData.styles["s_highlight"] = {
      bl: 1,
      bg: { rgb: "#fef08a" },
      cl: { rgb: "#854d0e" },
    };
    currentData.sheets["sheet-1"].cellData![3][1].s = "s_highlight";

    const saved = await workbookPersistenceService.saveSnapshot({
      workbookId,
      snapshotData: currentData,
      changeSummary: "Applied s_highlight style to profit cell",
    });

    expect(saved.snapshot.snapshotData.styles["s_highlight"]).toBeDefined();

    const reloaded = await workbookPersistenceService.loadWorkbook(workbookId);
    expect(reloaded.snapshot?.snapshotData.styles["s_highlight"]?.bg?.rgb).toBe("#fef08a");
    expect(reloaded.snapshot?.snapshotData.sheets["sheet-1"].cellData?.[3]?.[1]?.s).toBe("s_highlight");
  });

  // ==========================================================================
  // TEST 5: Merge Cells → Merge Persists → Reload → Merge Exists
  // ==========================================================================
  it("TEST 5: Merge cells → merge persists → reload → merge exists", async () => {
    await workbookPersistenceService.appendOperation({
      workbookId,
      commandId: "sheet.command.add-worksheet-merge",
      operationType: "COMMAND",
      payload: {
        sheetId: "sheet-1",
        ranges: [{ startRow: 4, endRow: 4, startColumn: 0, endColumn: 2 }],
      },
      baseVersion: 3,
    });

    const loaded = await workbookPersistenceService.loadWorkbook(workbookId);
    const merges = loaded.reconstructedData?.sheets["sheet-1"].mergeData;
    expect(merges).toBeDefined();
    expect(merges?.some((m) => m.startRow === 4 && m.endColumn === 2)).toBe(true);
  });

  // ==========================================================================
  // TEST 6: Change Row Height → Persists → Reload
  // ==========================================================================
  it("TEST 6: Change row height → persists → reload", async () => {
    await workbookPersistenceService.appendOperation({
      workbookId,
      commandId: "sheet.command.set-row-height",
      operationType: "MUTATION",
      payload: {
        sheetId: "sheet-1",
        rowIndex: 1,
        height: 42,
      },
      baseVersion: 4,
    });

    const loaded = await workbookPersistenceService.loadWorkbook(workbookId);
    expect(loaded.reconstructedData?.sheets["sheet-1"].rowData?.[1]?.h).toBe(42);
  });

  // ==========================================================================
  // TEST 7: Change Column Width → Persists → Reload
  // ==========================================================================
  it("TEST 7: Change column width → persists → reload", async () => {
    await workbookPersistenceService.appendOperation({
      workbookId,
      commandId: "sheet.command.set-col-width",
      operationType: "MUTATION",
      payload: {
        sheetId: "sheet-1",
        colIndex: 1,
        width: 185,
      },
      baseVersion: 5,
    });

    const loaded = await workbookPersistenceService.loadWorkbook(workbookId);
    expect(loaded.reconstructedData?.sheets["sheet-1"].columnData?.[1]?.w).toBe(185);
  });

  // ==========================================================================
  // TEST 8: Freeze Pane → Persists → Reload
  // ==========================================================================
  it("TEST 8: Freeze pane → persists → reload", async () => {
    const currentData = (await workbookPersistenceService.loadWorkbook(workbookId)).reconstructedData!;
    currentData.sheets["sheet-1"].freeze = {
      xSplit: 1,
      ySplit: 2,
      startRow: 2,
      startColumn: 1,
    };

    await workbookPersistenceService.saveSnapshot({
      workbookId,
      snapshotData: currentData,
      changeSummary: "Updated freeze panes to x:1, y:2",
    });

    const loaded = await workbookPersistenceService.loadWorkbook(workbookId);
    expect(loaded.snapshot?.snapshotData.sheets["sheet-1"].freeze?.xSplit).toBe(1);
    expect(loaded.snapshot?.snapshotData.sheets["sheet-1"].freeze?.ySplit).toBe(2);
  });

  // ==========================================================================
  // TEST 9: Create Multiple Sheets → Persist → Reload → Order Preserved
  // ==========================================================================
  it("TEST 9: Create multiple sheets → persist → reload → order preserved", async () => {
    const currentData = (await workbookPersistenceService.loadWorkbook(workbookId)).reconstructedData!;
    currentData.sheetOrder = ["sheet-1", "sheet-3", "sheet-2"];
    currentData.sheets["sheet-3"] = {
      id: "sheet-3",
      name: "Audit Trail",
      rowCount: 50,
      columnCount: 10,
      cellData: { 0: { 0: { v: "Audit Log Header" } } },
    };

    await workbookPersistenceService.saveSnapshot({
      workbookId,
      snapshotData: currentData,
      changeSummary: "Added Audit Trail tab and reordered sheets",
    });

    const loaded = await workbookPersistenceService.loadWorkbook(workbookId);
    expect(loaded.snapshot?.snapshotData.sheetOrder).toEqual(["sheet-1", "sheet-3", "sheet-2"]);
    expect(loaded.worksheets.length).toBe(3);
  });

  // ==========================================================================
  // TEST 10: Create Snapshot → Modify → Verify Versions are Distinct
  // ==========================================================================
  it("TEST 10: Create snapshot → modify workbook → create another snapshot → verify versions are distinct", async () => {
    const history = await workbookPersistenceService.getVersionHistory(workbookId);
    expect(history.length).toBeGreaterThanOrEqual(3);

    const v1 = await snapshotRepository.findByVersion(workbookId, 1);
    const latest = await snapshotRepository.findLatest(workbookId);

    expect(v1).toBeDefined();
    expect(latest).toBeDefined();
    expect(v1?.checksum).not.toBe(latest?.checksum);
    expect(v1?.versionNumber).toBe(1);
    expect(latest?.versionNumber).toBeGreaterThan(1);

    // Test Historical Reconstruction to V1
    const restoredV1 = await workbookPersistenceService.restoreVersion({
      workbookId,
      targetVersion: 1,
    });

    expect(restoredV1.reconstructedData.sheetOrder).toEqual(["sheet-1", "sheet-2"]);
    expect(restoredV1.reconstructedData.sheets["sheet-1"].cellData?.[1]?.[1]?.v).toBe(500000);
  });
});
