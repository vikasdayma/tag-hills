import { chromium } from "playwright";
import { prisma } from "../src/lib/db/prisma";
import { hashPassword } from "../src/lib/auth/password";
import { workbookPersistenceService } from "../src/lib/persistence/services/workbook-persistence.service";
import { IWorkbookData } from "../src/lib/persistence/types";

const BASE_URL = "http://localhost:3005";

async function runConnectionsBrowserSuite() {
  console.log("================================================================================");
  console.log("STARTING PLAYWRIGHT REAL BROWSER CONNECTIONS & ACCOUNT EXPERIENCE TEST");
  console.log(`Targeting Live Server: ${BASE_URL}`);
  console.log("================================================================================");

  let sourceWbId: string | null = null;
  let targetWbId: string | null = null;

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });

  try {
    // 1. Create Admin User
    await prisma.user.upsert({
      where: { username: "conn_test_admin" },
      create: {
        username: "conn_test_admin",
        name: "Connection Admin",
        passwordHash: await hashPassword("AdminPassword123!"),
        systemRole: "ADMIN",
        status: "ACTIVE",
      },
      update: {
        passwordHash: await hashPassword("AdminPassword123!"),
        status: "ACTIVE",
      },
    });

    // 2. Create Employee User
    await prisma.user.upsert({
      where: { username: "conn_test_emp" },
      create: {
        username: "conn_test_emp",
        name: "Connection Employee",
        employeeId: "EMP-3001",
        passwordHash: await hashPassword("EmpPassword123!"),
        systemRole: "EMPLOYEE",
        status: "ACTIVE",
      },
      update: {
        passwordHash: await hashPassword("EmpPassword123!"),
        status: "ACTIVE",
      },
    });

    // 3. Create Source & Target Workbooks
    const srcUnitId = `wb_browser_src_${Date.now()}`;
    const tgtUnitId = `wb_browser_tgt_${Date.now()}`;

    const srcRes = await workbookPersistenceService.createWorkbook({
      unitId: srcUnitId,
      name: "Source Directory",
      initialData: {
        id: srcUnitId,
        unitId: srcUnitId,
        name: "Source Directory",
        appVersion: "0.2.14",
        locale: "enUS",
        sheetOrder: ["sheet-1"],
        styles: {},
        sheets: {
          "sheet-1": {
            id: "sheet-1",
            name: "Directory",
            rowCount: 20,
            columnCount: 5,
            cellData: {
              "0": { "0": { v: "ID" }, "1": { v: "Department" } },
              "1": { "0": { v: "E01" }, "1": { v: "Engineering" } },
              "2": { "0": { v: "E02" }, "1": { v: "Design" } },
            },
          },
        },
      },
    });
    sourceWbId = srcRes.workbook.id;

    const tgtRes = await workbookPersistenceService.createWorkbook({
      unitId: tgtUnitId,
      name: "Target Operations",
      initialData: {
        id: tgtUnitId,
        unitId: tgtUnitId,
        name: "Target Operations",
        appVersion: "0.2.14",
        locale: "enUS",
        sheetOrder: ["sheet-1"],
        styles: {},
        sheets: {
          "sheet-1": {
            id: "sheet-1",
            name: "Operations",
            rowCount: 20,
            columnCount: 5,
            cellData: {
              "0": { "0": { v: "ID" }, "1": { v: "Department" } },
              "1": { "0": { v: "E02" }, "1": { v: "" } },
              "2": { "0": { v: "E01" }, "1": { v: "" } },
            },
          },
        },
      },
    });
    targetWbId = tgtRes.workbook.id;

    // 4. Admin Test: Login & Access Connections Manager
    console.log("\n[STEP 1] Testing Admin Connection Manager Navigation...");
    const page = await context.newPage();
    page.on("pageerror", (err) => console.log(`   [Browser Console Error] ${err.message}`));

    await page.goto(`${BASE_URL}/login`);
    await page.fill('input[placeholder="Enter your login ID"]', "conn_test_admin");
    await page.fill('input[placeholder="Enter your password"]', "AdminPassword123!");
    await page.click('button[type="submit"]');
    await page.waitForURL(url => url.pathname.includes("/admin"), { timeout: 15000 });

    // Navigate to Connections
    await page.goto(`${BASE_URL}/admin/connections`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('h1:has-text("Spreadsheet Connections")', { timeout: 15000 });
    console.log("   ✔ Admin Connections Page Mounted Successfully");

    // Click "New Connection" button
    await page.click('button:has-text("New Connection")');
    await page.waitForSelector('h2:has-text("Create Spreadsheet Connection")', { timeout: 10000 });
    console.log("   ✔ Create Connection Wizard Modal Opened");

    await page.screenshot({ path: "screenshots/admin_connections_wizard.png" });

    // 5. Employee Test: Login, Account Profile, My Workspaces, and Logout
    console.log("\n[STEP 2] Testing Employee Account Profile & Navigation...");
    await page.goto(`${BASE_URL}/login`);
    await page.fill('input[placeholder="Enter your login ID"]', "conn_test_emp");
    await page.fill('input[placeholder="Enter your password"]', "EmpPassword123!");
    await page.click('button[type="submit"]');
    await page.waitForURL(url => url.pathname === "/", { timeout: 15000 });

    // Verify Account Dropdown is present
    await page.waitForSelector('button:has-text("Connection Employee"), button:has-text("EMPLOYEE")', { timeout: 10000 });
    console.log("   ✔ Employee Account Header Pill Visible");

    // Visit /account
    await page.goto(`${BASE_URL}/account`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('h1:has-text("Account & Security Profile")', { timeout: 15000 });
    await page.waitForSelector('h3:has-text("Change Account Password")', { timeout: 10000 });
    console.log("   ✔ Employee Account Profile & Password Page Verified");

    // Visit /workspaces
    await page.goto(`${BASE_URL}/workspaces`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('h1:has-text("My Workspaces")', { timeout: 15000 });
    console.log("   ✔ Employee My Workspaces Page Verified");

    await page.screenshot({ path: "screenshots/employee_account_profile.png" });

    // 6. Test Logout Flow
    console.log("\n[STEP 3] Testing Employee Logout Flow...");
    await page.goto(`${BASE_URL}/`);
    await page.waitForSelector('button:has-text("Connection Employee"), button:has-text("EMPLOYEE")', { timeout: 10000 });
    // Click account dropdown
    await page.click('button:has-text("Connection Employee"), button:has-text("EMPLOYEE")');
    await page.waitForSelector('button:has-text("Sign Out")', { timeout: 8000 });
    await page.click('button:has-text("Sign Out")');
    await page.waitForURL(url => url.pathname === "/login", { timeout: 15000 });
    console.log("   ✔ Logout Successfully Redirected to /login");

    console.log("\n================================================================================");
    console.log("✔ ALL PLAYWRIGHT REAL BROWSER CONNECTIONS & ACCOUNT TESTS PASSED 100%!");
    console.log("================================================================================");
  } finally {
    await browser.close();
    try {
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
      await prisma.user.deleteMany({
        where: { username: { in: ["conn_test_admin", "conn_test_emp"] } },
      });
    } catch {}
  }
}

runConnectionsBrowserSuite().catch((err) => {
  console.error("Browser Connections Suite Failed:", err);
  process.exit(1);
});
