import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "../src/lib/db/prisma";
import { workbookPersistenceService } from "../src/lib/persistence/services/workbook-persistence.service";
import { IWorkbookData } from "../src/lib/persistence/types";

describe("Complete Univer Spreadsheet Feature and Persistence Matrix Suite", { timeout: 45000 }, () => {
  let testWorkbookId: string;
  let testUnitId: string;

  beforeAll(async () => {
    testUnitId = `wb_feature_test_${Date.now()}`;
    const initialData: IWorkbookData = {
      id: testUnitId,
      unitId: testUnitId,
      name: "Feature Verification Matrix",
      appVersion: "0.2.14",
      locale: "enUS",
      sheetOrder: ["sheet-main"],
      styles: {},
      sheets: {
        "sheet-main": {
          id: "sheet-main",
          name: "MainSheet",
          rowCount: 100,
          columnCount: 20,
          cellData: {
            "0": {
              "0": { v: "Item" },
              "1": { v: "Quantity" },
              "2": { v: "Unit Price" },
              "3": { v: "Total" },
            },
            "1": {
              "0": { v: "Apples" },
              "1": { v: 10 },
              "2": { v: 2.5 },
              "3": { f: "=B2*C2", v: 25 },
            },
            "2": {
              "0": { v: "Oranges" },
              "1": { v: 5 },
              "2": { v: 3.0 },
              "3": { f: "=B3*C3", v: 15 },
            },
          },
        },
      },
    };

    const res = await workbookPersistenceService.createWorkbook({
      unitId: testUnitId,
      name: "Feature Verification Matrix",
      initialData,
    });
    testWorkbookId = res.workbook.id;
  });

  afterAll(async () => {
    try {
      if (testWorkbookId) {
        await prisma.workbookOperation.deleteMany({ where: { workbookId: testWorkbookId } });
        await prisma.workbookSnapshot.deleteMany({ where: { workbookId: testWorkbookId } });
        await prisma.workbookVersion.deleteMany({ where: { workbookId: testWorkbookId } });
        await prisma.worksheet.deleteMany({ where: { workbookId: testWorkbookId } });
        await prisma.workbook.deleteMany({ where: { id: testWorkbookId } });
      }
    } catch {}
  });

  test("1. Bold (bl) Formatting Mutation and Persistence", async () => {
    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookId,
      commandId: "sheet.command.set-range-bold",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-main",
        cellValue: {
          "0": {
            "0": { s: { bl: 1 } },
          },
        },
      },
      baseVersion: 1,
      actor: "test-user",
    });

    const loaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    const cell = loaded.reconstructedData?.sheets["sheet-main"]?.cellData?.[0]?.[0];
    expect(cell).toBeDefined();
    expect(typeof cell.s).toBe("string");
    const styleObj = loaded.reconstructedData?.styles[cell.s];
    expect(styleObj?.bl).toBe(1);
  });

  test("2. Font Color (cl) and Background (bg) Formatting", async () => {
    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookId,
      commandId: "sheet.command.set-range-text-color",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-main",
        cellValue: {
          "1": {
            "0": { s: { cl: { rgb: "#ff0000" }, bg: { rgb: "#ffff00" } } },
          },
        },
      },
      baseVersion: 2,
      actor: "test-user",
    });

    const loaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    const cell = loaded.reconstructedData?.sheets["sheet-main"]?.cellData?.[1]?.[0];
    expect(cell).toBeDefined();
    const styleObj = loaded.reconstructedData?.styles[cell.s];
    expect(styleObj?.cl?.rgb).toBe("#ff0000");
    expect(styleObj?.bg?.rgb).toBe("#ffff00");
  });

  test("3. Style Composition: Adding Italic to a Bold cell PRESERVES Bold", async () => {
    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookId,
      commandId: "sheet.command.set-range-italic",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-main",
        cellValue: {
          "0": {
            "0": { s: { it: 1 } },
          },
        },
      },
      baseVersion: 3,
      actor: "test-user",
    });

    const loaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    const cell = loaded.reconstructedData?.sheets["sheet-main"]?.cellData?.[0]?.[0];
    expect(cell).toBeDefined();
    const styleObj = loaded.reconstructedData?.styles[cell.s];
    expect(styleObj?.bl).toBe(1);
    expect(styleObj?.it).toBe(1);
  });

  test("4. Style Composition: Changing Font Color to Blue PRESERVES Background and Existing Styles", async () => {
    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookId,
      commandId: "sheet.command.set-range-text-color",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-main",
        cellValue: {
          "1": {
            "0": { s: { cl: { rgb: "#0000ff" } } },
          },
        },
      },
      baseVersion: 4,
      actor: "test-user",
    });

    const loaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    const cell = loaded.reconstructedData?.sheets["sheet-main"]?.cellData?.[1]?.[0];
    expect(cell).toBeDefined();
    const styleObj = loaded.reconstructedData?.styles[cell.s];
    expect(styleObj?.cl?.rgb).toBe("#0000ff");
    expect(styleObj?.bg?.rgb).toBe("#ffff00");
  });

  test("5. Underline (ul), Strikethrough (st), Font Family (ff), Font Size (fs)", async () => {
    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookId,
      commandId: "sheet.command.set-range-fontsize",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-main",
        cellValue: {
          "0": {
            "1": { s: { ul: { s: 1 }, st: { s: 1 }, ff: "Times New Roman", fs: 16 } },
          },
        },
      },
      baseVersion: 5,
      actor: "test-user",
    });

    const loaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    const cell = loaded.reconstructedData?.sheets["sheet-main"]?.cellData?.[0]?.[1];
    expect(cell).toBeDefined();
    const styleObj = loaded.reconstructedData?.styles[cell.s];
    expect(styleObj?.ul?.s).toBe(1);
    expect(styleObj?.st?.s).toBe(1);
    expect(styleObj?.ff).toBe("Times New Roman");
    expect(styleObj?.fs).toBe(16);
  });

  test("6. Horizontal (ht) and Vertical (vt) Text Alignment", async () => {
    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookId,
      commandId: "sheet.command.set-horizontal-text-align",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-main",
        cellValue: {
          "0": {
            "2": { s: { ht: 2, vt: 2 } },
          },
        },
      },
      baseVersion: 6,
      actor: "test-user",
    });

    const loaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    const cell = loaded.reconstructedData?.sheets["sheet-main"]?.cellData?.[0]?.[2];
    expect(cell).toBeDefined();
    const styleObj = loaded.reconstructedData?.styles[cell.s];
    expect(styleObj?.ht).toBe(2);
    expect(styleObj?.vt).toBe(2);
  });

  test("7. Cell Borders (bd) and Text Wrapping (tb)", async () => {
    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookId,
      commandId: "sheet.command.set-border-basic",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-main",
        cellValue: {
          "0": {
            "3": {
              s: {
                tb: 2,
                bd: {
                  b: { cl: { rgb: "#000000" }, s: 1 },
                  t: { cl: { rgb: "#000000" }, s: 1 },
                },
              },
            },
          },
        },
      },
      baseVersion: 7,
      actor: "test-user",
    });

    const loaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    const cell = loaded.reconstructedData?.sheets["sheet-main"]?.cellData?.[0]?.[3];
    expect(cell).toBeDefined();
    const styleObj = loaded.reconstructedData?.styles[cell.s];
    expect(styleObj?.tb).toBe(2);
    expect(styleObj?.bd?.b?.s).toBe(1);
    expect(styleObj?.bd?.t?.s).toBe(1);
  });

  test("8. Formulas (f) and Formula Calculation Persistence", async () => {
    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookId,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-main",
        cellValue: {
          "3": {
            "2": { v: "Grand Total" },
            "3": { f: "=SUM(D2:D3)", v: 40 },
          },
        },
      },
      baseVersion: 8,
      actor: "test-user",
    });

    const loaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    const cell = loaded.reconstructedData?.sheets["sheet-main"]?.cellData?.[3]?.[3];
    expect(cell).toBeDefined();
    expect(cell.f).toBe("=SUM(D2:D3)");
    expect(cell.v).toBe(40);
  });

  test("9. Merged Cells (mergeData) Mutation and Persistence", async () => {
    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookId,
      commandId: "sheet.command.add-worksheet-merge",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-main",
        range: { startRow: 3, endRow: 3, startColumn: 0, endColumn: 1 },
      },
      baseVersion: 9,
      actor: "test-user",
    });

    const loaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    const merges = loaded.reconstructedData?.sheets["sheet-main"]?.mergeData;
    expect(merges).toBeDefined();
    expect(merges?.length).toBeGreaterThan(0);
    expect(merges?.[0].startRow).toBe(3);
    expect(merges?.[0].endColumn).toBe(1);
  });

  test("10. Row Heights (rowData) and Column Widths (columnData)", async () => {
    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookId,
      commandId: "sheet.command.set-row-height",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-main",
        rowIndex: 0,
        height: 36,
      },
      baseVersion: 10,
      actor: "test-user",
    });

    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookId,
      commandId: "sheet.command.set-col-width",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-main",
        colIndex: 0,
        width: 180,
      },
      baseVersion: 11,
      actor: "test-user",
    });

    const loaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    const sheet = loaded.reconstructedData?.sheets["sheet-main"];
    expect(sheet?.rowData?.[0]?.h).toBe(36);
    expect(sheet?.columnData?.[0]?.w).toBe(180);
  });

  test("11. Freeze Panes (freeze) Mutation and Persistence", async () => {
    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookId,
      commandId: "sheet.command.set-row-frozen",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-main",
        rowIndex: 0,
      },
      baseVersion: 12,
      actor: "test-user",
    });

    const loaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    const freeze = loaded.reconstructedData?.sheets["sheet-main"]?.freeze;
    expect(freeze).toBeDefined();
    expect(freeze?.ySplit).toBe(1);
  });

  test("12. Sheet Insertion, Rename and Order Mutations", async () => {
    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookId,
      commandId: "sheet.command.insert-sheet",
      operationType: "MUTATION",
      payload: {
        sheet: {
          id: "sheet-summary",
          name: "Q4 Summary",
          rowCount: 50,
          columnCount: 10,
          cellData: {},
        },
      },
      baseVersion: 13,
      actor: "test-user",
    });

    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookId,
      commandId: "sheet.command.set-worksheet-name",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-summary",
        name: "Annual Summary 2026",
      },
      baseVersion: 14,
      actor: "test-user",
    });

    const loaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    expect(loaded.reconstructedData?.sheets["sheet-summary"]).toBeDefined();
    expect(loaded.reconstructedData?.sheets["sheet-summary"]?.name).toBe("Annual Summary 2026");
    expect(loaded.reconstructedData?.sheetOrder).toContain("sheet-summary");
  });

  test("13. Checkpoint Snapshot Save and Exact Reconstruction Across Restarts", async () => {
    const loadedBeforeSnapshot = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    expect(loadedBeforeSnapshot.reconstructedData).toBeDefined();

    const snapResult = await workbookPersistenceService.saveSnapshot({
      workbookId: testWorkbookId,
      snapshotData: loadedBeforeSnapshot.reconstructedData!,
      changeSummary: "Checkpoint Snapshot after all formatting tests",
    });

    expect(snapResult.snapshot).toBeDefined();
    expect(snapResult.version).toBeDefined();

    const reloaded = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    expect(reloaded.snapshot).not.toBeNull();
    expect(reloaded.reconstructedData).toBeDefined();

    const sheet = reloaded.reconstructedData!.sheets["sheet-main"];
    const style00 = reloaded.reconstructedData!.styles[sheet.cellData[0][0].s];
    expect(style00.bl).toBe(1);
    expect(style00.it).toBe(1);

    const style10 = reloaded.reconstructedData!.styles[sheet.cellData[1][0].s];
    expect(style10.cl.rgb).toBe("#0000ff");
    expect(style10.bg.rgb).toBe("#ffff00");

    expect(sheet.cellData[3][3].f).toBe("=SUM(D2:D3)");
    expect(sheet.rowData[0].h).toBe(36);
    expect(sheet.columnData[0].w).toBe(180);
    expect(sheet.freeze?.ySplit).toBe(1);
  });
});
