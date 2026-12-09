import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import prisma from "../lib/db/prisma";
import { workbookPersistenceService } from "../lib/persistence/services/workbook-persistence.service";
import { workbookRepository } from "../lib/persistence/repositories/workbook.repository";
import { worksheetRepository } from "../lib/persistence/repositories/worksheet.repository";
import { IWorkbookData } from "../lib/persistence/types";

describe("Spreadsheet Home & Editor Product Suite - Persistence Verification", () => {
  let testWorkbookId: string;
  let testUnitId: string;

  beforeAll(async () => {
    // Verify DB connectivity
    const stats = await workbookPersistenceService.getDatabaseStats();
    expect(stats.connected).toBe(true);
  });

  afterAll(async () => {
    // Cleanup any lingering test workbooks
    if (testWorkbookId) {
      await workbookRepository.delete(testWorkbookId).catch(() => {});
    }
    await prisma.$disconnect();
  });

  it("TEST 1 & 2: Create blank workbook → Persists to PostgreSQL → Appears in listSummaries", async () => {
    const { workbook, snapshot, version } = await workbookPersistenceService.createBlankWorkbook({
      name: "My First Test Spreadsheet",
      description: "Automated product test blank spreadsheet",
    });

    testWorkbookId = workbook.id;
    testUnitId = workbook.unitId;

    expect(workbook.id).toBeDefined();
    expect(workbook.name).toBe("My First Test Spreadsheet");
    expect(snapshot.versionNumber).toBe(1);
    expect(version.versionNumber).toBe(1);

    // Verify it appears in home page list summaries
    const summaries = await workbookRepository.listSummaries();
    const found = summaries.find((s) => s.id === testWorkbookId);

    expect(found).toBeDefined();
    expect(found?.name).toBe("My First Test Spreadsheet");
    expect(found?.sheetCount).toBe(1);
    expect(found?.sheetNames).toContain("Sheet1");
  });

  it("TEST 3: Open workbook → Reconstructs genuine blank IWorkbookData (not laboratory sample)", async () => {
    const loaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);

    expect(loaded.workbook.id).toBe(testWorkbookId);
    expect(loaded.reconstructedData).toBeDefined();
    expect(loaded.reconstructedData?.sheetOrder).toEqual(["sheet-1"]);
    expect(loaded.reconstructedData?.sheets["sheet-1"].name).toBe("Sheet1");
    // Verify genuinely blank
    expect(Object.keys(loaded.reconstructedData?.sheets["sheet-1"].cellData || {}).length).toBe(0);
  });

  it("TEST 4, 5 & 6: Edit cell → Autosave mutation → Reload → Cell edit survives", async () => {
    // Perform cell edit: A1 = "Sales Total", B1 = 45000
    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookId,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: {
        sheetId: "sheet-1",
        cellValue: {
          0: {
            0: { v: "Sales Total" },
            1: { v: 45000 },
          },
        },
      },
      baseVersion: 1,
      actor: "web-editor-user",
    });

    // Reload from database
    const reloaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    const sheetData = reloaded.reconstructedData?.sheets["sheet-1"];

    expect(sheetData?.cellData?.[0]?.[0]?.v).toBe("Sales Total");
    expect(sheetData?.cellData?.[0]?.[1]?.v).toBe(45000);
  });

  it("TEST 7, 8 & 9: Rename workbook → Persists metadata → Reload → Title survives", async () => {
    const updated = await workbookPersistenceService.updateWorkbookMetadata(testWorkbookId, {
      name: "Q4 Enterprise Budget Report",
    });

    expect(updated.name).toBe("Q4 Enterprise Budget Report");

    const reloaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    expect(reloaded.workbook.name).toBe("Q4 Enterprise Budget Report");
  });

  it("TEST 10, 11 & 12: Create worksheet → Sync to DB → Reload → Sheet survives", async () => {
    // Add second sheet: "Sheet2"
    const loaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    const snapData = loaded.reconstructedData!;
    
    snapData.sheetOrder.push("sheet-2");
    snapData.sheets["sheet-2"] = {
      id: "sheet-2",
      name: "Sheet2",
      rowCount: 50,
      columnCount: 15,
      cellData: {
        0: { 0: { v: "Sheet 2 Content" } },
      },
    };

    await workbookPersistenceService.saveSnapshot({
      workbookId: testWorkbookId,
      snapshotData: snapData,
      changeSummary: "Added Sheet2",
    });

    const reloaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    expect(reloaded.reconstructedData?.sheetOrder).toContain("sheet-2");
    expect(reloaded.reconstructedData?.sheets["sheet-2"].name).toBe("Sheet2");
    expect(reloaded.reconstructedData?.sheets["sheet-2"].cellData?.[0]?.[0]?.v).toBe("Sheet 2 Content");

    // Verify relational worksheets table
    const sheetsInDb = await worksheetRepository.findByWorkbookId(testWorkbookId);
    expect(sheetsInDb.length).toBe(2);
  });

  it("TEST 13 & 14: Delete worksheet → Persists → Reload → Deleted sheet is gone", async () => {
    const loaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    const snapData = loaded.reconstructedData!;

    // Remove sheet-2
    delete snapData.sheets["sheet-2"];
    snapData.sheetOrder = snapData.sheetOrder.filter((id) => id !== "sheet-2");

    await workbookPersistenceService.saveSnapshot({
      workbookId: testWorkbookId,
      snapshotData: snapData,
      changeSummary: "Deleted Sheet2",
    });

    const reloaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    expect(reloaded.reconstructedData?.sheetOrder).not.toContain("sheet-2");
    expect(reloaded.reconstructedData?.sheets["sheet-2"]).toBeUndefined();

    const sheetsInDb = await worksheetRepository.findByWorkbookId(testWorkbookId);
    expect(sheetsInDb.length).toBe(1);
  });

  it("TEST 15, 16 & 17: Import JSON workbook → Creates new PostgreSQL record → Appears in summaries", async () => {
    const sampleImportJson: IWorkbookData = {
      id: "external-import-unit",
      unitId: "external-import-unit",
      name: "Imported Financial Model",
      appVersion: "0.2.15",
      locale: "enUS",
      sheetOrder: ["sheet-fin-1"],
      styles: {
        s_hdr: { bl: 1, fs: 12, bg: { rgb: "#0f172a" }, cl: { rgb: "#ffffff" } },
      },
      sheets: {
        "sheet-fin-1": {
          id: "sheet-fin-1",
          name: "Financials",
          rowCount: 20,
          columnCount: 10,
          cellData: {
            0: { 0: { v: "Revenue", s: "s_hdr" }, 1: { v: 100000 } },
            1: { 0: { v: "COGS", s: "s_hdr" }, 1: { v: 40000 } },
            2: { 0: { v: "Gross Profit", s: "s_hdr" }, 1: { v: 60000, f: "=B1-B2" } },
          },
        },
      },
    };

    const { workbook: importedWb } = await workbookPersistenceService.importWorkbook(sampleImportJson, {
      name: "Imported Financial Model (Clean)",
    });

    expect(importedWb.id).toBeDefined();
    expect(importedWb.unitId).not.toBe("external-import-unit"); // Fresh unit ID assigned

    // Verify it loads with all formulas and styles intact
    const loadedImport = await workbookPersistenceService.loadWorkbook(importedWb.id);
    expect(loadedImport.reconstructedData?.sheets["sheet-fin-1"].cellData?.[2]?.[1]?.f).toBe("=B1-B2");
    expect(loadedImport.reconstructedData?.styles["s_hdr"]?.bg?.rgb).toBe("#0f172a");

    // Cleanup imported workbook
    await workbookRepository.delete(importedWb.id);
  });

  it("TEST 18 & 19: Export workbook → Returns valid IWorkbookData JSON payload", async () => {
    const { workbook, reconstructedData } = await workbookPersistenceService.exportWorkbook(testWorkbookId);

    expect(workbook.id).toBe(testWorkbookId);
    expect(reconstructedData.name).toBe("Q4 Enterprise Budget Report");
    expect(reconstructedData.sheetOrder).toContain("sheet-1");
  });

  it("TEST 20 & 21: Delete workbook → Cascades → Disappears from PostgreSQL", async () => {
    await workbookRepository.delete(testWorkbookId);

    const checkWb = await workbookRepository.findById(testWorkbookId);
    expect(checkWb).toBeNull();

    const checkSheets = await worksheetRepository.findByWorkbookId(testWorkbookId);
    expect(checkSheets.length).toBe(0);

    const summaries = await workbookRepository.listSummaries();
    const found = summaries.find((s) => s.id === testWorkbookId);
    expect(found).toBeUndefined();

    testWorkbookId = "";
  });
});
