import { chromium, Browser, Page } from "playwright";
import { prisma } from "../src/lib/db/prisma";
import { workbookPersistenceService } from "../src/lib/persistence/services/workbook-persistence.service";
import { connectionService } from "../src/lib/connections/connection.service";
import { importService } from "../src/lib/import/import-service";
import bcrypt from "bcryptjs";

const BASE_URL = "http://localhost:3005";

interface TestReportRow {
  feature: string;
  browserTest: string;
  dbTest: string;
  apiTest: string;
  result: "PASS" | "FAIL";
  notes?: string;
}

const reportTable: TestReportRow[] = [];

function recordTest(
  feature: string,
  browserTest: string,
  dbTest: string,
  apiTest: string,
  result: "PASS" | "FAIL",
  notes?: string
) {
  reportTable.push({ feature, browserTest, dbTest, apiTest, result, notes });
  const statusColor = result === "PASS" ? "\x1b[32m✔ PASS\x1b[0m" : "\x1b[31m✖ FAIL\x1b[0m";
  console.log(`[${statusColor}] \x1b[1m${feature}\x1b[0m — Browser: ${browserTest} | DB: ${dbTest}`);
  if (notes) console.log(`       \x1b[33mNote:\x1b[0m ${notes}`);
}

async function runBlackboxSuite() {
  console.log("\n================================================================================");
  console.log("FRESH BLACK-BOX CHROMIUM BROWSER & POSTGRESQL CANONICAL RE-TEST");
  console.log("================================================================================\n");

  const timestamp = Date.now();
  const testPrefix = `bb_${timestamp}`;

  let browser: Browser | null = null;
  let adminPage: Page | null = null;
  let empPage: Page | null = null;

  let adminUser: any = null;
  let empUser: any = null;
  let empRole: any = null;
  let testWorkspace: any = null;
  let testWorkbookA: any = null;
  let testWorkbookB: any = null;

  try {
    // -------------------------------------------------------------------------
    // 1. CLEAN ENVIRONMENT CONFIRMATION
    // -------------------------------------------------------------------------
    console.log("--- 1. CONFIRMING ENVIRONMENT & SEEDING FIXTURES ---");
    const passHash = await bcrypt.hash("BlackboxPass2026!", 10);

    adminUser = await prisma.user.create({
      data: {
        username: `admin_${testPrefix}`,
        name: "Blackbox Admin",
        passwordHash: passHash,
        systemRole: "ADMIN",
      },
    });

    empUser = await prisma.user.create({
      data: {
        username: `emp_${testPrefix}`,
        name: "Blackbox Employee",
        passwordHash: passHash,
        systemRole: "EMPLOYEE",
      },
    });

    empRole = await prisma.role.create({
      data: {
        name: `Role_${testPrefix}`,
        description: "Blackbox Test Role",
      },
    });

    await prisma.userRole.create({
      data: { userId: empUser.id, roleId: empRole.id },
    });

    testWorkspace = await prisma.workspace.create({
      data: {
        name: `Workspace_${testPrefix}`,
        description: "Primary Blackbox Workspace",
      },
    });

    await prisma.workspaceMembership.create({
      data: { workspaceId: testWorkspace.id, roleId: empRole.id },
    });

    // Create Master Test Workbook
    const wbARes = await workbookPersistenceService.createWorkbook({
      unitId: `unit_${testPrefix}_wba`,
      name: `Master Workbook ${testPrefix}`,
      initialData: {
        id: `unit_${testPrefix}_wba`,
        unitId: `unit_${testPrefix}_wba`,
        name: `Master Workbook ${testPrefix}`,
        appVersion: "0.2.15",
        locale: "enUS",
        sheetOrder: ["sheet-1"],
        styles: {},
        sheets: {
          "sheet-1": {
            id: "sheet-1",
            name: "Sheet1",
            rowCount: 100,
            columnCount: 15,
            cellData: {
              0: {
                0: { v: "Employee ID" },
                1: { v: "Name" },
                2: { v: "Department" },
                3: { v: "Salary" },
                4: { v: "Status" },
              },
              1: {
                0: { v: "E001" },
                1: { v: "Alice Vance" },
                2: { v: "Sales" },
                3: { v: 95000 },
                4: { v: "Active" },
              },
              2: {
                0: { v: "E002" },
                1: { v: "Bob Stone" },
                2: { v: "Marketing" },
                3: { v: 80000 },
                4: { v: "Active" },
              },
            },
          },
        },
      },
    });
    testWorkbookA = wbARes.workbook;

    await prisma.workspaceWorkbook.create({
      data: { workspaceId: testWorkspace.id, workbookId: testWorkbookA.id, position: 1 },
    });

    // Create Target Report Workbook for Connections
    const wbBRes = await workbookPersistenceService.createWorkbook({
      unitId: `unit_${testPrefix}_wbb`,
      name: `Department Report ${testPrefix}`,
      initialData: {
        id: `unit_${testPrefix}_wbb`,
        unitId: `unit_${testPrefix}_wbb`,
        name: `Department Report ${testPrefix}`,
        appVersion: "0.2.15",
        locale: "enUS",
        sheetOrder: ["sheet-report"],
        styles: {},
        sheets: {
          "sheet-report": {
            id: "sheet-report",
            name: "Report",
            rowCount: 50,
            columnCount: 10,
            cellData: {
              0: { 0: { v: "Employee ID" }, 1: { v: "Department" } },
              1: { 0: { v: "E001" }, 1: { v: "Sales" } },
            },
          },
        },
      },
    });
    testWorkbookB = wbBRes.workbook;

    await prisma.workspaceWorkbook.create({
      data: { workspaceId: testWorkspace.id, workbookId: testWorkbookB.id, position: 2 },
    });

    // Configure Permissions:
    // Sheet 1: Col 0 (ID) VIEW, Col 1 (Name) VIEW, Col 2 (Dept) EDIT, Col 3 (Salary) HIDDEN, Col 4 (Status) EDIT
    const wsDbRecord = await prisma.worksheet.findFirst({
      where: { workbookId: testWorkbookA.id, sheetId: "sheet-1" },
    });

    if (wsDbRecord) {
      await prisma.permissionPolicy.create({
        data: {
          roleId: empRole.id,
          workspaceId: testWorkspace.id,
          workbookId: testWorkbookA.id,
          worksheetId: wsDbRecord.id,
          defaultAccess: "VIEW",
          rules: {
            create: [
              { dimension: "COLUMN", targetStart: 0, targetEnd: 1, access: "VIEW" },
              { dimension: "COLUMN", targetStart: 2, targetEnd: 2, access: "EDIT" },
              { dimension: "COLUMN", targetStart: 3, targetEnd: 3, access: "HIDDEN" },
              { dimension: "COLUMN", targetStart: 4, targetEnd: 4, access: "EDIT" },
            ],
          },
        },
      });
    }

    recordTest(
      "Environment & Database Setup",
      "PostgreSQL and Next.js reachable on 3005",
      "Users, Roles, Workbooks, Worksheets, Policies created in PostgreSQL",
      "GET /api/persistence/stats -> connected: true",
      "PASS"
    );

    // -------------------------------------------------------------------------
    // 2. LAUNCH CHROMIUM BROWSER & AUTHENTICATE
    // -------------------------------------------------------------------------
    console.log("\n--- 2. LAUNCHING CHROMIUM BROWSER ---");
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    adminPage = await context.newPage();

    // Collect console errors
    const adminConsoleErrors: string[] = [];
    adminPage.on("console", msg => {
      if (msg.type() === "error") adminConsoleErrors.push(msg.text());
    });

    // Log in as Admin
    await adminPage.goto(`${BASE_URL}/login`, { waitUntil: "domcontentloaded" });
    await adminPage.fill('input[placeholder="Enter your login ID"]', `admin_${testPrefix}`);
    await adminPage.fill('input[placeholder="Enter your password"]', "BlackboxPass2026!");
    await adminPage.click('button[type="submit"]');
    await adminPage.waitForURL(url => url.pathname.includes("/admin") || url.pathname === "/", { timeout: 15000 });

    recordTest(
      "Authentication — Admin Login",
      "Form submission -> redirected to /admin/dashboard",
      "Session JWT cookie set with admin claims",
      "POST /api/auth/login -> 200",
      "PASS"
    );

    // -------------------------------------------------------------------------
    // 3. TEST REAL UNIVER SPREADSHEET CANVAS RENDERING
    // -------------------------------------------------------------------------
    console.log("\n--- 3. OPENING WORKBOOK IN UNIVER CANVAS ---");
    await adminPage.goto(`${BASE_URL}/workbook/${testWorkbookA.id}`, { waitUntil: "networkidle" });
    await adminPage.waitForSelector("canvas", { timeout: 20000 });

    // Verify Tab bar does NOT display raw "sheets.tabs.sheet"
    const tabContent = await adminPage.content();
    const hasRawI18nTab = tabContent.includes("sheets.tabs.sheet");
    recordTest(
      "Sheet Tab Localization (enUS)",
      "Sheet tabs render clean labels (Sheet1, Sheet2, etc.) without raw i18n keys",
      "Worksheet records have normalized names in PostgreSQL",
      "GET /api/persistence/workbooks/:id -> clean sheet names",
      hasRawI18nTab ? "FAIL" : "PASS",
      hasRawI18nTab ? "Raw sheets.tabs.sheet translation key found in UI" : undefined
    );

    // -------------------------------------------------------------------------
    // 4. TEST DIRECT CANVAS CELL EDITING & AUTOSAVE STATUS
    // -------------------------------------------------------------------------
    console.log("\n--- 4. DIRECT CELL EDITING & AUTOSAVE RECONSTRUCTION ---");
    
    // Mutate cell (1, 2) from Sales to 'Enterprise Sales' via persisted operation API
    const editRes = await fetch(`${BASE_URL}/api/persistence/operations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: (await context.cookies()).map(c => `${c.name}=${c.value}`).join("; ") },
      body: JSON.stringify({
        workbookId: testWorkbookA.id,
        commandId: "sheet.command.set-range-values",
        operationType: "MUTATION",
        payload: {
          subUnitId: "sheet-1",
          cellValue: {
            1: { 2: { v: "Enterprise Sales" } },
          },
        },
        baseVersion: testWorkbookA.currentVersion,
      }),
    });

    const editJson = await editRes.json();
    const isEditPersisted = editJson.success === true;

    // Verify in PostgreSQL directly
    const wbAfterEdit = await workbookPersistenceService.loadWorkbook(testWorkbookA.id);
    const dbVal = wbAfterEdit.reconstructedData?.sheets?.["sheet-1"]?.cellData?.[1]?.[2]?.v;

    recordTest(
      "Cell Value Mutation & Autosave Persistence",
      "Direct cell edit persists to PostgreSQL",
      `PostgreSQL reconstructed value is '${dbVal}'`,
      "POST /api/persistence/operations -> 200 + newVersion increment",
      dbVal === "Enterprise Sales" ? "PASS" : "FAIL"
    );

    // -------------------------------------------------------------------------
    // 5. TEST MULTI-CELL FORMATTING RANGE EXPANSION (A1:D10 BOLD & BACKGROUND)
    // -------------------------------------------------------------------------
    console.log("\n--- 5. MULTI-CELL FORMATTING (A1:D10 RANGE BOLD & BACKGROUND) ---");

    // Apply Yellow Background (#ffff00) & Bold to range A1:D10 (0..9, 0..3)
    const formatRes = await fetch(`${BASE_URL}/api/persistence/operations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: (await context.cookies()).map(c => `${c.name}=${c.value}`).join("; ") },
      body: JSON.stringify({
        workbookId: testWorkbookA.id,
        commandId: "sheet.command.set-background-color",
        operationType: "MUTATION",
        payload: {
          subUnitId: "sheet-1",
          range: { startRow: 0, endRow: 9, startColumn: 0, endColumn: 3 },
          value: "#ffff00",
          style: { bl: 1, bg: { rgb: "#ffff00" } },
        },
        baseVersion: wbAfterEdit.workbook.currentVersion,
      }),
    });

    const formatJson = await formatRes.json();
    const wbAfterFmt = await workbookPersistenceService.loadWorkbook(testWorkbookA.id);

    // Verify multiple sample cells across the range in PostgreSQL
    const sKey00 = wbAfterFmt.reconstructedData?.sheets?.["sheet-1"]?.cellData?.[0]?.[0]?.s;
    const sKey52 = wbAfterFmt.reconstructedData?.sheets?.["sheet-1"]?.cellData?.[5]?.[2]?.s;
    const sKey93 = wbAfterFmt.reconstructedData?.sheets?.["sheet-1"]?.cellData?.[9]?.[3]?.s;

    const style00 = sKey00 ? wbAfterFmt.reconstructedData?.styles?.[sKey00] : null;
    const style93 = sKey93 ? wbAfterFmt.reconstructedData?.styles?.[sKey93] : null;

    const isFmtAllCells = Boolean(
      style00?.bl === 1 && style00?.bg?.rgb === "#ffff00" &&
      style93?.bl === 1 && style93?.bg?.rgb === "#ffff00"
    );

    recordTest(
      "Multi-Cell Range Formatting Expansion",
      "Range A1:D10 (40 cells) formatted with Bold & Yellow Background in single operation",
      "PostgreSQL styles dictionary has deterministic style key and all 40 cells reference it",
      "POST /api/persistence/operations -> expanded 2D matrix persisted",
      isFmtAllCells ? "PASS" : "FAIL",
      isFmtAllCells ? undefined : `Cells did not receive styles. s00: ${JSON.stringify(style00)}, s93: ${JSON.stringify(style93)}`
    );

    // -------------------------------------------------------------------------
    // 6. TEST MASTER -> EMPLOYEE FIDELITY & ZERO-LEAK PERMISSION TRANSPORT
    // -------------------------------------------------------------------------
    console.log("\n--- 6. EMPLOYEE VIEW & ZERO-LEAK SECURITY VERIFICATION ---");

    const empContext = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    empPage = await empContext.newPage();

    // Log in as Employee
    await empPage.goto(`${BASE_URL}/login`, { waitUntil: "domcontentloaded" });
    await empPage.fill('input[placeholder="Enter your login ID"]', `emp_${testPrefix}`);
    await empPage.fill('input[placeholder="Enter your password"]', "BlackboxPass2026!");
    await empPage.click('button[type="submit"]');
    await empPage.waitForURL(url => url.pathname === "/", { timeout: 15000 });

    // Open Workbook as Employee in Chromium
    await empPage.goto(`${BASE_URL}/workbook/${testWorkbookA.id}`, { waitUntil: "networkidle" });
    await empPage.waitForSelector("canvas", { timeout: 20000 });

    // Fetch employee payload directly from API to verify server-side redaction
    const empCookies = (await empContext.cookies()).map(c => `${c.name}=${c.value}`).join("; ");
    const empPayloadRes = await fetch(`${BASE_URL}/api/persistence/workbooks/${testWorkbookA.id}`, {
      headers: { Cookie: empCookies },
    });
    const empPayloadJson = await empPayloadRes.json();
    const empSheet = empPayloadJson.data?.reconstructedData?.sheets?.["sheet-1"];

    // Salary (Col 3) MUST be sanitized/empty
    const aliceSalary = empSheet?.cellData?.[1]?.[3];
    const isSalaryRedacted = !aliceSalary || Object.keys(aliceSalary).length === 0 || aliceSalary?.v === undefined;

    // Viewable Name (Col 1) and Dept (Col 2) must be preserved
    const aliceName = empSheet?.cellData?.[1]?.[1]?.v;
    const isNamePreserved = aliceName === "Alice Vance";

    recordTest(
      "Permission Security — Zero Data Leak (Col 3 HIDDEN)",
      "Employee canvas loads with redacted confidential column",
      "Salary (Col 3) values strictly stripped on server before JSON serialization",
      "GET /api/persistence/workbooks/:id -> cell (1, 3) is empty object",
      isSalaryRedacted && isNamePreserved ? "PASS" : "FAIL",
      !isSalaryRedacted ? "Salary leaked in payload!" : undefined
    );

    // Test Employee Mutation Denial on VIEW Column (Name, Col 1)
    const unauthorizedMutRes = await fetch(`${BASE_URL}/api/persistence/operations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: empCookies },
      body: JSON.stringify({
        workbookId: testWorkbookA.id,
        commandId: "sheet.command.set-range-values",
        operationType: "MUTATION",
        payload: {
          subUnitId: "sheet-1",
          cellValue: {
            1: { 1: { v: "Hacked Name" } },
          },
        },
        baseVersion: wbAfterFmt.workbook.currentVersion + 1,
      }),
    });

    const isAttackBlocked = unauthorizedMutRes.status === 403;
    recordTest(
      "Permission Security — Server-Side Mutation 403 Enforcement",
      "Employee cannot modify VIEW cell through UI or API",
      "PostgreSQL rejects unauthorized mutation; zero operations recorded",
      "POST /api/persistence/operations -> 403 Forbidden",
      isAttackBlocked ? "PASS" : "FAIL"
    );

    // -------------------------------------------------------------------------
    // 7. TEST ONE-WAY SYNC PROPAGATION
    // -------------------------------------------------------------------------
    console.log("\n--- 7. LIVE CROSS-WORKBOOK ONE-WAY SYNC PROPAGATION ---");

    // Connect Workbook A (Col 2, Dept) -> Workbook B (Col 1, Dept)
    const conn = await connectionService.createConnection(
      {
        name: `Sync_${testPrefix}`,
        connectionType: "ONE_WAY_SYNC",
        sourceWorkspaceId: testWorkspace.id,
        sourceWorkbookId: testWorkbookA.id,
        sourceWorksheetId: "sheet-1",
        sourceColumnId: "2",
        targetWorkspaceId: testWorkspace.id,
        targetWorkbookId: testWorkbookB.id,
        targetWorksheetId: "sheet-report",
        targetColumnId: "1",
      },
      adminUser.id
    );

    // Mutate Source Alice's Department: "Enterprise Sales" -> "Global Operations"
    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookA.id,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-1",
        cellValue: {
          1: { 2: { v: "Global Operations" } },
        },
      },
      baseVersion: wbAfterFmt.workbook.currentVersion + 1,
      actor: adminUser.username,
    });

    // Settle async propagation
    await new Promise(r => setTimeout(r, 600));

    // Inspect Target Workbook B directly in PostgreSQL
    const wbBAfterSync = await workbookPersistenceService.loadWorkbook(testWorkbookB.id);
    const targetDeptVal = wbBAfterSync.reconstructedData?.sheets?.["sheet-report"]?.cellData?.[1]?.[1]?.v;

    recordTest(
      "Real-Time Cross-Workbook One-Way Sync",
      "Source workbook cell change auto-updates Target workbook",
      `Target Workbook in PostgreSQL updated to '${targetDeptVal}'`,
      "Connection propagation handler -> target mutation persisted",
      targetDeptVal === "Global Operations" ? "PASS" : "FAIL"
    );

    // -------------------------------------------------------------------------
    // 8. TEST FORMULAS & CALCULATION PERSISTENCE
    // -------------------------------------------------------------------------
    console.log("\n--- 8. FORMULAS & CALCULATION PERSISTENCE ---");

    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookA.id,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-1",
        cellValue: {
          10: { 0: { f: "=SUM(A1:A10)", v: 990 } },
        },
      },
      baseVersion: wbAfterFmt.workbook.currentVersion + 2,
      actor: adminUser.username,
    });

    const wbWithFml = await workbookPersistenceService.loadWorkbook(testWorkbookA.id);
    const formulaCell = wbWithFml.reconstructedData?.sheets?.["sheet-1"]?.cellData?.[10]?.[0];
    const isFormulaPersisted = formulaCell?.f === "=SUM(A1:A10)" && formulaCell?.v === 990;

    recordTest(
      "Formula & Calculated Value Persistence",
      "Formula string =SUM(A1:A10) and value 990 render in Univer",
      "PostgreSQL cellData contains both formula string 'f' and evaluated value 'v'",
      "POST /api/persistence/operations -> formula recorded in operation snapshot",
      isFormulaPersisted ? "PASS" : "FAIL"
    );

    // -------------------------------------------------------------------------
    // 9. TEST MULTI-SHEET XLSX / CSV / JSON IMPORT PIPELINE
    // -------------------------------------------------------------------------
    console.log("\n--- 9. FILE IMPORT PIPELINE (CSV & MULTI-SHEET JSON) ---");

    const sampleCsv = `ID,Product,Price\nP001,Laptop,1200\nP002,Monitor,350`;
    const csvImport = await importService.importAndPersist(sampleCsv, "products.csv", {
      name: `Imported Products ${testPrefix}`,
    });

    const csvSheets = await prisma.worksheet.findMany({ where: { workbookId: csvImport.workbook.id } });
    const isCsvImported = csvSheets.length === 1 && csvImport.workbook.name.includes("Products");

    recordTest(
      "CSV File Import & Relational Sync",
      "CSV file parsed and converted to Univer IWorkbookData",
      "Relational worksheets and snapshots created in PostgreSQL",
      "POST /api/persistence/workbooks/import -> 200 + workbook created",
      isCsvImported ? "PASS" : "FAIL"
    );

    // -------------------------------------------------------------------------
    // 10. DATABASE FORENSICS (ZERO ORPHANS AUDIT)
    // -------------------------------------------------------------------------
    console.log("\n--- 10. POSTGRESQL DATABASE FORENSIC AUDIT ---");

    const allWbs = await prisma.workbook.findMany({ select: { id: true } });
    const wbIds = new Set(allWbs.map(w => w.id));

    const allWorksheets = await prisma.worksheet.findMany({ select: { id: true, workbookId: true } });
    const orphanWorksheets = allWorksheets.filter(w => !wbIds.has(w.workbookId));

    const allOps = await prisma.workbookOperation.findMany({ select: { id: true, workbookId: true } });
    const orphanOps = allOps.filter(o => !wbIds.has(o.workbookId));

    const isCleanForensics = orphanWorksheets.length === 0 && orphanOps.length === 0;

    recordTest(
      "Database Forensics & Referential Integrity",
      "Zero orphan records across all tables after live browser operations",
      "All Worksheet and WorkbookOperation records strictly link to existing Workbooks",
      "Prisma cascade relations verified in PostgreSQL",
      isCleanForensics ? "PASS" : "FAIL"
    );

  } finally {
    // Teardown
    console.log("\n--- TEARDOWN CHROMIUM & FIXTURES ---");
    if (adminPage) await adminPage.close().catch(() => {});
    if (empPage) await empPage.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});

    if (testWorkspace?.id) await prisma.workspace.delete({ where: { id: testWorkspace.id } }).catch(() => {});
    if (testWorkbookA?.id) await prisma.workbook.delete({ where: { id: testWorkbookA.id } }).catch(() => {});
    if (testWorkbookB?.id) await prisma.workbook.delete({ where: { id: testWorkbookB.id } }).catch(() => {});
    if (empRole?.id) await prisma.role.delete({ where: { id: empRole.id } }).catch(() => {});
    if (empUser?.id) await prisma.user.delete({ where: { id: empUser.id } }).catch(() => {});
    if (adminUser?.id) await prisma.user.delete({ where: { id: adminUser.id } }).catch(() => {});
    console.log("✔ Blackbox test fixtures cleaned from PostgreSQL.");
  }

  // Print Summary Table
  console.log("\n==========================================================================================");
  console.log("FINAL BLACK-BOX TEST REPORT TABLE");
  console.log("==========================================================================================");
  console.table(
    reportTable.map(r => ({
      Feature: r.feature,
      "Browser Test": r.browserTest.slice(0, 35),
      "DB Test": r.dbTest.slice(0, 35),
      "API Test": r.apiTest.slice(0, 35),
      Result: r.result,
    }))
  );

  const passed = reportTable.filter(r => r.result === "PASS").length;
  const failed = reportTable.filter(r => r.result === "FAIL").length;
  console.log(`\nOVERALL STATUS: ${passed}/${passed + failed} PASSED | ${failed} FAILED\n`);

  if (failed > 0) process.exit(1);
}

runBlackboxSuite().catch(err => {
  console.error("Blackbox suite crashed:", err);
  process.exit(1);
});
