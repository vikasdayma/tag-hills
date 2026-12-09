import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "../src/lib/db/prisma";
import { workbookPersistenceService } from "../src/lib/persistence/services/workbook-persistence.service";
import { connectionService } from "../src/lib/connections/connection.service";
import { IWorkbookData } from "../src/lib/persistence/types";

describe("Connected Workbooks and Cross-Sheet/Cross-Workbook Relationships Suite", { timeout: 45000 }, () => {
  let sourceWbId: string;
  let targetWbId: string;
  let sourceUnitId: string;
  let targetUnitId: string;
  let connectionId: string;

  beforeAll(async () => {
    sourceUnitId = `wb_conn_src_${Date.now()}`;
    targetUnitId = `wb_conn_tgt_${Date.now()}`;

    // Source Workbook: Employees (Col 0: ID, Col 1: Name, Col 2: Department, Col 3: Salary)
    const sourceData: IWorkbookData = {
      id: sourceUnitId,
      unitId: sourceUnitId,
      name: "HR Employees Roster",
      appVersion: "0.2.14",
      locale: "enUS",
      sheetOrder: ["sheet-employees"],
      styles: {},
      sheets: {
        "sheet-employees": {
          id: "sheet-employees",
          name: "Employees",
          rowCount: 50,
          columnCount: 10,
          cellData: {
            "0": {
              "0": { v: "Employee ID" },
              "1": { v: "Name" },
              "2": { v: "Department" },
              "3": { v: "Salary" },
            },
            "1": {
              "0": { v: "101" },
              "1": { v: "Rahul" },
              "2": { v: "Engineering" },
              "3": { v: 120000 },
            },
            "2": {
              "0": { v: "102" },
              "1": { v: "Priya" },
              "2": { v: "Design" },
              "3": { v: 110000 },
            },
            "3": {
              "0": { v: "103" },
              "1": { v: "Amit" },
              "2": { v: "Marketing" },
              "3": { v: 95000 },
            },
          },
        },
      },
    };

    // Target Workbook: Payroll (Col 0: Employee ID, Col 1: Name, Col 2: Department [Empty])
    const targetData: IWorkbookData = {
      id: targetUnitId,
      unitId: targetUnitId,
      name: "Finance Payroll",
      appVersion: "0.2.14",
      locale: "enUS",
      sheetOrder: ["sheet-payroll"],
      styles: {},
      sheets: {
        "sheet-payroll": {
          id: "sheet-payroll",
          name: "Payroll",
          rowCount: 50,
          columnCount: 10,
          cellData: {
            "0": {
              "0": { v: "Employee ID" },
              "1": { v: "Name" },
              "2": { v: "Department" },
            },
            "1": {
              "0": { v: "102" }, // Priya
              "1": { v: "Priya" },
              "2": { v: "" }, // To be populated via LOOKUP
            },
            "2": {
              "0": { v: "101" }, // Rahul
              "1": { v: "Rahul" },
              "2": { v: "" }, // To be populated via LOOKUP
            },
          },
        },
      },
    };

    const srcRes = await workbookPersistenceService.createWorkbook({
      unitId: sourceUnitId,
      name: "HR Employees Roster",
      initialData: sourceData,
    });
    sourceWbId = srcRes.workbook.id;

    const tgtRes = await workbookPersistenceService.createWorkbook({
      unitId: targetUnitId,
      name: "Finance Payroll",
      initialData: targetData,
    });
    targetWbId = tgtRes.workbook.id;
  });

  afterAll(async () => {
    try {
      if (connectionId) {
        await prisma.spreadsheetConnection.deleteMany({ where: { id: connectionId } });
      }
      if (sourceWbId) {
        await prisma.workbookOperation.deleteMany({ where: { workbookId: sourceWbId } });
        await prisma.workbookSnapshot.deleteMany({ where: { workbookId: sourceWbId } });
        await prisma.workbookVersion.deleteMany({ where: { workbookId: sourceWbId } });
        await prisma.worksheet.deleteMany({ where: { workbookId: sourceWbId } });
        await prisma.workbook.deleteMany({ where: { id: sourceWbId } });
      }
      if (targetWbId) {
        await prisma.workbookOperation.deleteMany({ where: { workbookId: targetWbId } });
        await prisma.workbookSnapshot.deleteMany({ where: { workbookId: targetWbId } });
        await prisma.workbookVersion.deleteMany({ where: { workbookId: targetWbId } });
        await prisma.worksheet.deleteMany({ where: { workbookId: targetWbId } });
        await prisma.workbook.deleteMany({ where: { id: targetWbId } });
      }
    } catch {}
  });

  test("1. Connection Validation Rejects Invalid Config and Circular Dependencies", async () => {
    // Missing required fields
    const invalidRes = await connectionService.validateConnection({
      name: "",
      connectionType: "LOOKUP",
      sourceWorkbookId: sourceWbId,
      sourceWorksheetId: "sheet-employees",
      sourceColumnId: "0",
      targetWorkbookId: "",
      targetWorksheetId: "",
      targetColumnId: "",
    });
    expect(invalidRes.valid).toBe(false);
    expect(invalidRes.errors.length).toBeGreaterThan(0);

    // Direct loop on same column
    const directLoop = await connectionService.validateConnection({
      name: "Direct Loop",
      connectionType: "REFERENCE",
      sourceWorkbookId: sourceWbId,
      sourceWorksheetId: "sheet-employees",
      sourceColumnId: "0",
      targetWorkbookId: sourceWbId,
      targetWorksheetId: "sheet-employees",
      targetColumnId: "0",
    });
    expect(directLoop.valid).toBe(false);
    expect(directLoop.errors[0]).toContain("Source and target cannot be the exact same");
  });

  test("2. Create Valid LOOKUP Connection (HR Employees.Department -> Finance Payroll.Department)", async () => {
    const created = await connectionService.createConnection({
      name: "HR to Payroll Department Lookup",
      description: "Lookups employee department by Employee ID",
      connectionType: "LOOKUP",
      sourceWorkbookId: sourceWbId,
      sourceWorksheetId: "sheet-employees",
      sourceColumnId: "2",
      sourceColumnName: "Department",
      targetWorkbookId: targetWbId,
      targetWorksheetId: "sheet-payroll",
      targetColumnId: "2",
      targetColumnName: "Department",
      lookupConfig: {
        sourceKeyCol: "0", // Source Employee ID
        targetKeyCol: "0", // Target Employee ID
        returnCol: "2",   // Source Department
      },
    });

    expect(created.id).toBeDefined();
    expect(created.status).toBe("ACTIVE");
    connectionId = created.id;

    // Verify lookup result on target workbook:
    // Target Row 1 has ID 102 (Priya) -> Should get "Design"
    // Target Row 2 has ID 101 (Rahul) -> Should get "Engineering"
    const loadedTarget = await workbookPersistenceService.loadWorkbook(targetWbId);
    const cellRow1 = loadedTarget.reconstructedData?.sheets["sheet-payroll"]?.cellData?.[1]?.[2];
    const cellRow2 = loadedTarget.reconstructedData?.sheets["sheet-payroll"]?.cellData?.[2]?.[2];

    expect(cellRow1?.v).toBe("Design");
    expect(cellRow2?.v).toBe("Engineering");
  });

  test("3. Source Mutation Triggers Connection Change Propagation to Target", async () => {
    // Rahul (ID 101) transfers from Engineering -> "Product Architecture" in Source
    await workbookPersistenceService.appendOperation({
      workbookId: sourceWbId,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-employees",
        cellValue: {
          "1": {
            "2": { v: "Product Architecture" },
          },
        },
      },
      baseVersion: 1,
      actor: "hr-manager",
    });

    // Manually trigger or await connection propagation
    await connectionService.propagateChange({
      sourceWorkbookId: sourceWbId,
      sourceWorksheetId: "sheet-employees",
      originOpId: "test-mutation",
    });

    // Verify target workbook received the updated department for Rahul (Row 2 in target)
    const loadedTarget = await workbookPersistenceService.loadWorkbook(targetWbId);
    const cellRahulDept = loadedTarget.reconstructedData?.sheets["sheet-payroll"]?.cellData?.[2]?.[2];
    expect(cellRahulDept?.v).toBe("Product Architecture");
  });

  test("4. Live Preview Simulates Connection Accurately", async () => {
    const preview = await connectionService.generateLivePreview({
      name: "HR to Payroll Department Lookup",
      connectionType: "LOOKUP",
      sourceWorkbookId: sourceWbId,
      sourceWorksheetId: "sheet-employees",
      sourceColumnId: "2",
      targetWorkbookId: targetWbId,
      targetWorksheetId: "sheet-payroll",
      targetColumnId: "2",
      lookupConfig: {
        sourceKeyCol: "0",
        targetKeyCol: "0",
        returnCol: "2",
      },
    });

    expect(preview.sourceHeaders).toBeDefined();
    expect(preview.targetHeaders).toBeDefined();
    expect(preview.simulatedRows.length).toBeGreaterThan(0);
    // Simulated Row 0 (Priya - ID 102) has Department "Design"
    expect(preview.simulatedRows[0][2]).toBe("Design");
  });

  test("5. Disabling Connection Prevents Downstream Mutation", async () => {
    await connectionService.updateConnection(connectionId, { status: "DISABLED" });

    // Mutate source again
    await workbookPersistenceService.appendOperation({
      workbookId: sourceWbId,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-employees",
        cellValue: {
          "2": {
            "2": { v: "Creative Director" }, // Priya's dept
          },
        },
      },
      baseVersion: 2,
      actor: "hr-manager",
    });

    await connectionService.propagateChange({
      sourceWorkbookId: sourceWbId,
      sourceWorksheetId: "sheet-employees",
    });

    // Target should still have "Design" because connection is DISABLED
    const loadedTarget = await workbookPersistenceService.loadWorkbook(targetWbId);
    const cellPriyaDept = loadedTarget.reconstructedData?.sheets["sheet-payroll"]?.cellData?.[1]?.[2];
    expect(cellPriyaDept?.v).toBe("Design");
  });
});
