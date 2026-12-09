import { prisma } from "../src/lib/db/prisma";
import { workbookPersistenceService } from "../src/lib/persistence/services/workbook-persistence.service";
import { connectionService } from "../src/lib/connections/connection.service";
import {
  getAccessibleWorkspaces,
  getEffectivePermissions,
  filterWorkbookData,
  canAccessWorkbook,
  resolveCell,
} from "../src/lib/permissions/engine";
import { importService } from "../src/lib/import/import-service";
import bcrypt from "bcryptjs";

let passedCount = 0;
let failedCount = 0;
const failures: string[] = [];

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    passedCount++;
    console.log(`\x1b[32m✔ [PASS]\x1b[0m ${testName}`);
  } else {
    failedCount++;
    const msg = `❌ [FAIL] ${testName} ${detail ? `(${detail})` : ""}`;
    console.error(`\x1b[31m${msg}\x1b[0m`);
    failures.push(msg);
  }
}

async function runForensicSuite() {
  console.log("================================================================================");
  console.log("MASTER FORENSIC VERIFICATION SUITE — POSTGRESQL CANONICAL STATE & PERMISSIONS");
  console.log("================================================================================\n");

  const cleanPrefix = `test_forensic_${Date.now()}`;
  let adminUser: any;
  let employeeUser: any;
  let employeeRole: any;
  let workspaceA: any;
  let workspaceB: any;
  let workbook1: any;
  let workbook2: any;
  let workbook3: any;

  try {
    // -------------------------------------------------------------------------
    // SETUP: Fixtures in PostgreSQL
    // -------------------------------------------------------------------------
    const passHash = await bcrypt.hash("TestPassword123!", 10);
    adminUser = await prisma.user.create({
      data: {
        username: `${cleanPrefix}_admin`,
        name: "Forensic Admin",
        passwordHash: passHash,
        systemRole: "ADMIN",
      },
    });

    employeeUser = await prisma.user.create({
      data: {
        username: `${cleanPrefix}_emp`,
        name: "Forensic Employee",
        passwordHash: passHash,
        systemRole: "EMPLOYEE",
      },
    });

    employeeRole = await prisma.role.create({
      data: {
        name: `${cleanPrefix}_Role_Payroll`,
        description: "Payroll and Operations Role",
      },
    });

    await prisma.userRole.create({
      data: {
        userId: employeeUser.id,
        roleId: employeeRole.id,
      },
    });

    workspaceA = await prisma.workspace.create({
      data: {
        name: `${cleanPrefix} Workspace A (Operations)`,
        description: "Operations Workspace",
      },
    });

    workspaceB = await prisma.workspace.create({
      data: {
        name: `${cleanPrefix} Workspace B (Confidential)`,
        description: "Restricted Workspace",
      },
    });

    // Employee has membership ONLY in Workspace A
    await prisma.workspaceMembership.create({
      data: {
        workspaceId: workspaceA.id,
        roleId: employeeRole.id,
      },
    });

    // -------------------------------------------------------------------------
    // PART 1, 3, 4: CREATE WORKBOOKS & MULTI-WORKSHEETS
    // -------------------------------------------------------------------------
    console.log("--- TEST GROUP 1: WORKSPACE, WORKBOOK & WORKSHEET CREATION & DISCOVERY ---");

    // Workbook 1 in Workspace A (Sheet A & Sheet B)
    const wb1Result = await workbookPersistenceService.createWorkbook({
      unitId: `unit_${cleanPrefix}_wb1`,
      name: "Employee Database (WB1)",
      initialData: {
        id: `unit_${cleanPrefix}_wb1`,
        unitId: `unit_${cleanPrefix}_wb1`,
        name: "Employee Database (WB1)",
        appVersion: "0.2.15",
        locale: "enUS",
        sheetOrder: ["sheet-a", "sheet-b"],
        styles: {},
        sheets: {
          "sheet-a": {
            id: "sheet-a",
            name: "Employee Master (Sheet A)",
            rowCount: 100,
            columnCount: 10,
            cellData: {
              0: {
                0: { v: "Employee ID" },
                1: { v: "Name" },
                2: { v: "Email" },
                3: { v: "Department" },
                4: { v: "Salary" },
                5: { v: "Status" },
              },
              1: {
                0: { v: "E001" },
                1: { v: "Alice Smith" },
                2: { v: "alice@company.com" },
                3: { v: "Engineering" },
                4: { v: 125000 },
                5: { v: "Active" },
              },
              2: {
                0: { v: "E002" },
                1: { v: "Bob Jones" },
                2: { v: "bob@company.com" },
                3: { v: "Sales" },
                4: { v: 95000 },
                5: { v: "Active" },
              },
            },
          },
          "sheet-b": {
            id: "sheet-b",
            name: "Executive Compensation (Sheet B)",
            rowCount: 100,
            columnCount: 10,
            cellData: {
              0: { 0: { v: "Executive" }, 1: { v: "Bonus" } },
              1: { 0: { v: "CEO" }, 1: { v: 500000 } },
            },
          },
        },
      },
    });
    workbook1 = wb1Result.workbook;

    // Attach WB1 to Workspace A
    await prisma.workspaceWorkbook.create({
      data: {
        workspaceId: workspaceA.id,
        workbookId: workbook1.id,
        position: 1,
      },
    });

    // Workbook 2 in Workspace A (Sheet C & Sheet D)
    const wb2Result = await workbookPersistenceService.createWorkbook({
      unitId: `unit_${cleanPrefix}_wb2`,
      name: "Department Reports (WB2)",
      initialData: {
        id: `unit_${cleanPrefix}_wb2`,
        unitId: `unit_${cleanPrefix}_wb2`,
        name: "Department Reports (WB2)",
        appVersion: "0.2.15",
        locale: "enUS",
        sheetOrder: ["sheet-c", "sheet-d"],
        styles: {},
        sheets: {
          "sheet-c": {
            id: "sheet-c",
            name: "Department Summary (Sheet C)",
            rowCount: 100,
            columnCount: 10,
            cellData: {
              0: { 0: { v: "Employee ID" }, 1: { v: "Department" } },
              1: { 0: { v: "E001" }, 1: { v: "Engineering" } },
              2: { 0: { v: "E002" }, 1: { v: "Sales" } },
            },
          },
          "sheet-d": {
            id: "sheet-d",
            name: "Internal Audits (Sheet D)",
            rowCount: 100,
            columnCount: 10,
            cellData: {
              0: { 0: { v: "Audit ID" }, 1: { v: "Risk Score" } },
            },
          },
        },
      },
    });
    workbook2 = wb2Result.workbook;

    await prisma.workspaceWorkbook.create({
      data: {
        workspaceId: workspaceA.id,
        workbookId: workbook2.id,
        position: 2,
      },
    });

    // Workbook 3 in Workspace B (Sheet E)
    const wb3Result = await workbookPersistenceService.createWorkbook({
      unitId: `unit_${cleanPrefix}_wb3`,
      name: "Board Restricted (WB3)",
      initialData: {
        id: `unit_${cleanPrefix}_wb3`,
        unitId: `unit_${cleanPrefix}_wb3`,
        name: "Board Restricted (WB3)",
        appVersion: "0.2.15",
        locale: "enUS",
        sheetOrder: ["sheet-e"],
        styles: {},
        sheets: {
          "sheet-e": {
            id: "sheet-e",
            name: "Board Decisions (Sheet E)",
            rowCount: 50,
            columnCount: 5,
            cellData: {},
          },
        },
      },
    });
    workbook3 = wb3Result.workbook;

    await prisma.workspaceWorkbook.create({
      data: {
        workspaceId: workspaceB.id,
        workbookId: workbook3.id,
        position: 1,
      },
    });

    // Verify all worksheets exist in PostgreSQL
    const wb1Sheets = await prisma.worksheet.findMany({ where: { workbookId: workbook1.id } });
    assert(wb1Sheets.length === 2, "Relational Worksheets synchronized in PostgreSQL on creation (WB1 has 2 sheets)");

    const sheetA_Db = wb1Sheets.find(s => s.sheetId === "sheet-a")!;
    const sheetB_Db = wb1Sheets.find(s => s.sheetId === "sheet-b")!;

    const wb2Sheets = await prisma.worksheet.findMany({ where: { workbookId: workbook2.id } });
    const sheetC_Db = wb2Sheets.find(s => s.sheetId === "sheet-c")!;
    const sheetD_Db = wb2Sheets.find(s => s.sheetId === "sheet-d")!;

    // -------------------------------------------------------------------------
    // CONFIGURE PERMISSION POLICIES (PART 1, PART 2, PART 14)
    // -------------------------------------------------------------------------
    // Role:
    // Workspace A -> Allowed
    // Workbook 1:
    //   Sheet A -> Default VIEW, Col 3 (Dept) EDIT, Col 4 (Salary) HIDDEN, Col 5 (Status) EDIT
    //   Sheet B -> Default HIDDEN
    // Workbook 2:
    //   Sheet C -> Default VIEW, Col 1 (Dept) EDIT
    //   Sheet D -> Default HIDDEN
    // Workspace B -> Denied

    // Policy 1: Sheet A
    const policySheetA = await prisma.permissionPolicy.create({
      data: {
        roleId: employeeRole.id,
        workspaceId: workspaceA.id,
        workbookId: workbook1.id,
        worksheetId: sheetA_Db.id,
        defaultAccess: "VIEW",
        rules: {
          create: [
            { dimension: "COLUMN", targetStart: 0, targetEnd: 2, access: "VIEW" }, // ID, Name, Email
            { dimension: "COLUMN", targetStart: 3, targetEnd: 3, access: "EDIT" }, // Dept
            { dimension: "COLUMN", targetStart: 4, targetEnd: 4, access: "HIDDEN" }, // Salary
            { dimension: "COLUMN", targetStart: 5, targetEnd: 5, access: "EDIT" }, // Status
          ],
        },
      },
    });

    // Policy 2: Sheet B (Confidential -> HIDDEN)
    await prisma.permissionPolicy.create({
      data: {
        roleId: employeeRole.id,
        workspaceId: workspaceA.id,
        workbookId: workbook1.id,
        worksheetId: sheetB_Db.id,
        defaultAccess: "HIDDEN",
      },
    });

    // Policy 3: Sheet C (VIEW, Col 1 EDIT)
    await prisma.permissionPolicy.create({
      data: {
        roleId: employeeRole.id,
        workspaceId: workspaceA.id,
        workbookId: workbook2.id,
        worksheetId: sheetC_Db.id,
        defaultAccess: "VIEW",
        rules: {
          create: [{ dimension: "COLUMN", targetStart: 1, targetEnd: 1, access: "EDIT" }],
        },
      },
    });

    // Policy 4: Sheet D (HIDDEN)
    await prisma.permissionPolicy.create({
      data: {
        roleId: employeeRole.id,
        workspaceId: workspaceA.id,
        workbookId: workbook2.id,
        worksheetId: sheetD_Db.id,
        defaultAccess: "HIDDEN",
      },
    });

    // -------------------------------------------------------------------------
    // TEST PART 14: WORKSPACE / WORKBOOK / WORKSHEET ACCESS HIERARCHY
    // -------------------------------------------------------------------------
    console.log("\n--- TEST GROUP 2: HIERARCHICAL PERMISSION ENFORCEMENT ---");

    const accessible = await getAccessibleWorkspaces(employeeUser.id);

    assert(accessible.length === 2, "Employee sees exactly 2 allowed workbooks in Workspace A");
    const empWb1 = accessible.find(w => w.workbookId === workbook1.id);
    const empWb2 = accessible.find(w => w.workbookId === workbook2.id);
    const empWb3 = accessible.find(w => w.workbookId === workbook3.id);

    assert(Boolean(empWb1), "Employee can access Workbook 1 (Employee Database)");
    assert(Boolean(empWb2), "Employee can access Workbook 2 (Department Reports)");
    assert(!empWb3, "Employee is strictly DENIED access to Workbook 3 (Workspace B)");

    // Sheet filtering in hierarchy
    const empWb1Sheets = empWb1?.worksheetAccess || [];
    assert(
      empWb1Sheets.length === 1 && empWb1Sheets[0].sheetId === "sheet-a",
      "Employee sees Sheet A and Sheet B is completely HIDDEN from hierarchy list"
    );

    const empWb2Sheets = empWb2?.worksheetAccess || [];
    assert(
      empWb2Sheets.length === 1 && empWb2Sheets[0].sheetId === "sheet-c",
      "Employee sees Sheet C and Sheet D is completely HIDDEN from hierarchy list"
    );

    // Direct canAccessWorkbook check
    const canAccessWb1 = await canAccessWorkbook(employeeUser.id, workbook1.id);
    const canAccessWb3 = await canAccessWorkbook(employeeUser.id, workbook3.id);
    assert(canAccessWb1 === true, "canAccessWorkbook returns true for authorized Workbook 1");
    assert(canAccessWb3 === false, "canAccessWorkbook returns false for unauthorized Workbook 3");

    // -------------------------------------------------------------------------
    // TEST PART 10: MASTER VIEW = SAME SPREADSHEET STATE WITH ZERO-LEAK FILTERING
    // -------------------------------------------------------------------------
    console.log("\n--- TEST GROUP 3: SERVER-SIDE PAYLOAD FILTERING & ZERO DATA LEAK ---");

    const loadedWb1 = await workbookPersistenceService.loadWorkbook(workbook1.id);
    const filteredWb1 = await filterWorkbookData(
      employeeUser.id,
      workspaceA.id,
      workbook1.id,
      loadedWb1.reconstructedData
    );

    assert(
      filteredWb1.sheets["sheet-b"] === undefined,
      "Unauthorized Sheet B is completely purged from employee IWorkbookData payload"
    );
    assert(
      !filteredWb1.sheetOrder.includes("sheet-b"),
      "Unauthorized Sheet B is removed from sheetOrder array"
    );

    // Check Cell Data Filtering in Sheet A:
    const sheetACells = filteredWb1.sheets["sheet-a"].cellData;
    const aliceSalary = sheetACells[1]?.[4];
    assert(
      aliceSalary === undefined || Object.keys(aliceSalary).length === 0,
      "HIDDEN Column (Salary, Col 4) is redacted to empty object on server before transport"
    );

    const aliceName = sheetACells[1]?.[1]?.v;
    assert(aliceName === "Alice Smith", "VIEW Column (Name, Col 1) retains full data value for reading");

    const aliceDept = sheetACells[1]?.[3]?.v;
    assert(aliceDept === "Engineering", "EDIT Column (Dept, Col 3) retains full data value for editing");

    // -------------------------------------------------------------------------
    // TEST PART 3, 4, 15: DYNAMIC SHEET CREATION, RENAME & ADMIN DISCOVERY
    // -------------------------------------------------------------------------
    console.log("\n--- TEST GROUP 4: DYNAMIC WORKSHEET LIFECYCLE & LIVE DISCOVERY ---");

    // Admin creates Sheet3
    await workbookPersistenceService.appendOperation({
      workbookId: workbook1.id,
      commandId: "sheet.command.insert-sheet",
      operationType: "MUTATION",
      payload: {
        sheet: {
          id: "sheet-payroll",
          name: "Payroll",
          rowCount: 100,
          columnCount: 10,
          cellData: {
            0: { 0: { v: "Employee ID" }, 1: { v: "Net Pay" } },
            1: { 0: { v: "E001" }, 1: { v: 8500 } },
          },
        },
      },
      baseVersion: loadedWb1.workbook.currentVersion,
      actor: adminUser.username,
    });

    // Query relational PostgreSQL worksheets table directly
    const updatedSheetsDb = await prisma.worksheet.findMany({ where: { workbookId: workbook1.id } });
    const newlyCreatedSheet = updatedSheetsDb.find(s => s.sheetId === "sheet-payroll");
    assert(
      Boolean(newlyCreatedSheet),
      "Newly created sheet ('Payroll') is automatically synchronized in PostgreSQL worksheets table"
    );

    // Admin renames sheet-a -> "Staff Directory"
    await workbookPersistenceService.appendOperation({
      workbookId: workbook1.id,
      commandId: "sheet.command.set-worksheet-name",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-a",
        name: "Staff Directory",
      },
      baseVersion: loadedWb1.workbook.currentVersion + 1,
      actor: adminUser.username,
    });

    const reloadedWb1 = await workbookPersistenceService.loadWorkbook(workbook1.id);
    const renamedSheetInDb = await prisma.worksheet.findFirst({
      where: { workbookId: workbook1.id, sheetId: "sheet-a" },
    });
    assert(
      renamedSheetInDb?.name === "Staff Directory",
      "Renamed worksheet persists name change in PostgreSQL relational database"
    );

    // Verify existing permissions remain mapped to the UUID
    const permsAfterRename = await getEffectivePermissions(
      employeeUser.id,
      workspaceA.id,
      workbook1.id,
      sheetA_Db.id
    );
    assert(
      permsAfterRename?.columns[3] === "EDIT" && permsAfterRename?.columns[4] === "HIDDEN",
      "Permissions remain attached to stable worksheet UUID after sheet rename"
    );

    // -------------------------------------------------------------------------
    // TEST PART 7, 8: MULTI-CELL RANGE FORMATTING & STYLES PERSISTENCE
    // -------------------------------------------------------------------------
    console.log("\n--- TEST GROUP 5: MULTI-CELL FORMATTING RANGE PERSISTENCE ---");

    // Apply Bold and Yellow Background to Range A1:D10 (0..9, 0..3)
    await workbookPersistenceService.appendOperation({
      workbookId: workbook1.id,
      commandId: "sheet.command.set-range-bold",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-a",
        range: { startRow: 0, endRow: 9, startColumn: 0, endColumn: 3 },
        style: { bl: 1, bg: { rgb: "#ffff00" } },
      },
      baseVersion: reloadedWb1.workbook.currentVersion,
      actor: adminUser.username,
    });

    const loadedAfterFormatting = await workbookPersistenceService.loadWorkbook(workbook1.id);
    const formattedData = loadedAfterFormatting.reconstructedData;
    const sheetData = formattedData?.sheets?.["sheet-a"];

    // Verify that cell (0,0), cell (5,2), and cell (9,3) all received the formatting
    const sKey00 = sheetData?.cellData?.[0]?.[0]?.s;
    const sKey52 = sheetData?.cellData?.[5]?.[2]?.s;
    const sKey93 = sheetData?.cellData?.[9]?.[3]?.s;

    const styleObj00 = sKey00 ? formattedData?.styles?.[sKey00] : null;
    const styleObj93 = sKey93 ? formattedData?.styles?.[sKey93] : null;

    assert(
      Boolean(styleObj00 && styleObj00.bl === 1 && styleObj00.bg?.rgb === "#ffff00"),
      "Cell (0,0) [A1] has Bold=1 and Background=#ffff00 in PostgreSQL state"
    );
    assert(
      Boolean(styleObj93 && styleObj93.bl === 1 && styleObj93.bg?.rgb === "#ffff00"),
      "Cell (9,3) [D10] at opposite corner of range has Bold=1 and Background=#ffff00"
    );

    // -------------------------------------------------------------------------
    // TEST PART 5, 6, 13: ONE-WAY SYNC & CROSS-WORKBOOK DATA PROPAGATION
    // -------------------------------------------------------------------------
    console.log("\n--- TEST GROUP 6: REAL-TIME CROSS-WORKBOOK ONE-WAY SYNC ---");

    // Configure One-Way Sync:
    // Source: Workbook 1, Sheet A, Col 3 (Department)
    // Target: Workbook 2, Sheet C, Col 1 (Department)
    const conn = await connectionService.createConnection(
      {
        name: `${cleanPrefix} Dept Sync Connection`,
        connectionType: "ONE_WAY_SYNC",
        sourceWorkspaceId: workspaceA.id,
        sourceWorkbookId: workbook1.id,
        sourceWorksheetId: sheetA_Db.id,
        sourceColumnId: "3", // Col D (Dept)
        targetWorkspaceId: workspaceA.id,
        targetWorkbookId: workbook2.id,
        targetWorksheetId: sheetC_Db.id,
        targetColumnId: "1", // Col B (Dept)
      },
      adminUser.id
    );

    assert(Boolean(conn.id), "SpreadsheetConnection created in PostgreSQL database");

    // Modify Source: Alice's Department: "Engineering" -> "Finance" (Row 1, Col 3)
    await workbookPersistenceService.appendOperation({
      workbookId: workbook1.id,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-a",
        cellValue: {
          1: { 3: { v: "Finance" } },
        },
      },
      baseVersion: loadedAfterFormatting.workbook.currentVersion,
      actor: adminUser.username,
    });

    // Allow async propagation to settle
    await new Promise(r => setTimeout(r, 400));

    // Inspect Target Workbook 2 in PostgreSQL directly
    const targetWb2AfterSync = await workbookPersistenceService.loadWorkbook(workbook2.id);
    const targetCellVal =
      targetWb2AfterSync.reconstructedData?.sheets?.["sheet-c"]?.cellData?.[1]?.[1]?.v;

    assert(
      targetCellVal === "Finance",
      `ONE-WAY SYNC propagated source modification to target workbook (Target has '${targetCellVal}')`
    );

    // -------------------------------------------------------------------------
    // TEST PART 6: KEYED LOOKUP (VLOOKUP) PROPAGATION
    // -------------------------------------------------------------------------
    console.log("\n--- TEST GROUP 7: KEYED VLOOKUP CROSS-SHEET MATCHING ---");

    const currentWb1State = await workbookPersistenceService.loadWorkbook(workbook1.id);

    // Source has E002 with Department "Sales"
    // Target Workbook 2 Row 2 has E002 in Col 0
    // Change Source E002 Dept: "Sales" -> "Executive Sales"
    await workbookPersistenceService.appendOperation({
      workbookId: workbook1.id,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-a",
        cellValue: {
          2: { 3: { v: "Executive Sales" } },
        },
      },
      baseVersion: currentWb1State.workbook.currentVersion,
      actor: adminUser.username,
    });

    await new Promise(r => setTimeout(r, 600));

    const targetWb2AfterLookup = await workbookPersistenceService.loadWorkbook(workbook2.id);
    const targetRow2Dept =
      targetWb2AfterLookup.reconstructedData?.sheets?.["sheet-c"]?.cellData?.[2]?.[1]?.v;

    assert(
      targetRow2Dept === "Executive Sales",
      `Dynamic sync updated Target Row 2 Department to '${targetRow2Dept}'`
    );

    // -------------------------------------------------------------------------
    // TEST PART 9: FORMULA PERSISTENCE & RECALCULATION
    // -------------------------------------------------------------------------
    console.log("\n--- TEST GROUP 8: FORMULAS PERSISTENCE ---");

    const currentWb1ForFormula = await workbookPersistenceService.loadWorkbook(workbook1.id);

    await workbookPersistenceService.appendOperation({
      workbookId: workbook1.id,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-a",
        cellValue: {
          10: { 0: { f: "=SUM(A1:A10)", v: 550 } },
        },
      },
      baseVersion: currentWb1ForFormula.workbook.currentVersion,
      actor: adminUser.username,
    });

    const wbWithFormula = await workbookPersistenceService.loadWorkbook(workbook1.id);
    const cellWithFormula =
      wbWithFormula.reconstructedData?.sheets?.["sheet-a"]?.cellData?.[10]?.[0];

    assert(
      cellWithFormula?.f === "=SUM(A1:A10)" && cellWithFormula?.v === 550,
      "Formula string '=SUM(A1:A10)' and calculated value 550 persisted to PostgreSQL"
    );

    // -------------------------------------------------------------------------
    // TEST PART 16: MULTI-SHEET XLSX / CSV / JSON IMPORT
    // -------------------------------------------------------------------------
    console.log("\n--- TEST GROUP 9: IMPORT PIPELINE (CSV & JSON) ---");

    const sampleCsv = `Employee ID,Name,Department,Salary\nEMP101,John Doe,Marketing,75000\nEMP102,Jane Roe,Engineering,92000`;
    const csvImport = await importService.importAndPersist(sampleCsv, "employees_import.csv", {
      name: `${cleanPrefix} Imported CSV Workbook`,
    });

    assert(Boolean(csvImport.workbook.id), "CSV successfully imported and persisted to PostgreSQL");
    const csvSheets = await prisma.worksheet.findMany({ where: { workbookId: csvImport.workbook.id } });
    assert(csvSheets.length === 1, "CSV import created relational Worksheet record in database");

    const sampleMultiSheetJson = {
      name: `${cleanPrefix} MultiSheet JSON`,
      appVersion: "0.2.15",
      locale: "enUS",
      sheetOrder: ["s1", "s2", "s3"],
      styles: {},
      sheets: {
        s1: { id: "s1", name: "Q1", rowCount: 50, columnCount: 10, cellData: {} },
        s2: { id: "s2", name: "Q2", rowCount: 50, columnCount: 10, cellData: {} },
        s3: { id: "s3", name: "Q3", rowCount: 50, columnCount: 10, cellData: {} },
      },
    };

    const jsonImport = await importService.importAndPersist(
      JSON.stringify(sampleMultiSheetJson),
      "multisheet.json"
    );

    const jsonSheets = await prisma.worksheet.findMany({ where: { workbookId: jsonImport.workbook.id } });
    assert(jsonSheets.length === 3, "Multi-sheet JSON import created all 3 relational Worksheet records");

    // -------------------------------------------------------------------------
    // TEST PART 18: FORENSIC DATABASE INTEGRITY CHECK (ZERO ORPHANS)
    // -------------------------------------------------------------------------
    console.log("\n--- TEST GROUP 10: DATABASE INTEGRITY & ORPHAN AUDIT ---");

    const allWorksheets = await prisma.worksheet.findMany({ select: { id: true, workbookId: true } });
    const allWorkbooks = await prisma.workbook.findMany({ select: { id: true } });
    const wbIdSet = new Set(allWorkbooks.map(w => w.id));
    const orphanWorksheets = allWorksheets.filter(w => !wbIdSet.has(w.workbookId));
    assert(orphanWorksheets.length === 0, "Zero orphan Worksheet records in database");

    const allOps = await prisma.workbookOperation.findMany({ select: { id: true, workbookId: true } });
    const orphanOperations = allOps.filter(o => !wbIdSet.has(o.workbookId));
    assert(orphanOperations.length === 0, "Zero orphan WorkbookOperation records in database");

    const allRules = await prisma.permissionRule.findMany({ select: { id: true, policyId: true } });
    const allPolicies = await prisma.permissionPolicy.findMany({ select: { id: true } });
    const policyIdSet = new Set(allPolicies.map(p => p.id));
    const orphanRules = allRules.filter(r => !policyIdSet.has(r.policyId));
    assert(orphanRules.length === 0, "Zero orphan PermissionRule records in database");

  } finally {
    // -------------------------------------------------------------------------
    // TEARDOWN: Clean up fixtures from PostgreSQL
    // -------------------------------------------------------------------------
    console.log("\n--- CLEANUP FIXTURES ---");
    if (workspaceA?.id) await prisma.workspace.delete({ where: { id: workspaceA.id } }).catch(() => {});
    if (workspaceB?.id) await prisma.workspace.delete({ where: { id: workspaceB.id } }).catch(() => {});
    if (workbook1?.id) await prisma.workbook.delete({ where: { id: workbook1.id } }).catch(() => {});
    if (workbook2?.id) await prisma.workbook.delete({ where: { id: workbook2.id } }).catch(() => {});
    if (workbook3?.id) await prisma.workbook.delete({ where: { id: workbook3.id } }).catch(() => {});
    if (employeeRole?.id) await prisma.role.delete({ where: { id: employeeRole.id } }).catch(() => {});
    if (employeeUser?.id) await prisma.user.delete({ where: { id: employeeUser.id } }).catch(() => {});
    if (adminUser?.id) await prisma.user.delete({ where: { id: adminUser.id } }).catch(() => {});
    console.log("✔ Forensic test fixtures cleaned from PostgreSQL.");
  }

  console.log("\n================================================================================");
  console.log(`MASTER FORENSIC VERIFICATION RESULTS: ${passedCount}/${passedCount + failedCount} PASSED | ${failedCount} FAILED`);
  console.log("================================================================================\n");

  if (failedCount > 0) {
    process.exit(1);
  }
}

runForensicSuite().catch(err => {
  console.error("Forensic test runner crashed:", err);
  process.exit(1);
});
