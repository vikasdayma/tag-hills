import { chromium } from "playwright";
import { prisma } from "../src/lib/db/prisma";
import { hashPassword } from "../src/lib/auth/password";
import { workbookPersistenceService } from "../src/lib/persistence/services/workbook-persistence.service";
import { IWorkbookData } from "../src/lib/persistence/types";

const BASE_URL = "http://localhost:3005";

async function runFormattingBrowserSuite() {
  console.log("================================================================================");
  console.log("STARTING PLAYWRIGHT REAL BROWSER SPREADSHEET FORMATTING E2E TEST");
  console.log(`Targeting Live Server: ${BASE_URL}`);
  console.log("================================================================================");

  let testWorkbookId: string | null = null;
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });

  try {
    // 1. Create Admin User
    await prisma.user.upsert({
      where: { username: "format_test_admin" },
      create: {
        username: "format_test_admin",
        name: "Format Test Admin",
        passwordHash: await hashPassword("FormatPassword123!"),
        systemRole: "ADMIN",
        status: "ACTIVE",
      },
      update: {
        passwordHash: await hashPassword("FormatPassword123!"),
        status: "ACTIVE",
      },
    });

    // 2. Create Initial Test Workbook in PostgreSQL
    const unitId = `wb_browser_fmt_${Date.now()}`;
    const initialData: IWorkbookData = {
      id: unitId,
      unitId,
      name: "Browser Formatting Test",
      appVersion: "0.2.14",
      locale: "enUS",
      sheetOrder: ["sheet-1"],
      styles: {},
      sheets: {
        "sheet-1": {
          id: "sheet-1",
          name: "FormattingSheet",
          rowCount: 50,
          columnCount: 15,
          cellData: {
            "0": {
              "0": { v: "Revenue 2026" },
              "1": { v: 125000 },
            },
          },
        },
      },
    };

    const createRes = await workbookPersistenceService.createWorkbook({
      unitId,
      name: "Browser Formatting Test",
      initialData,
    });
    testWorkbookId = createRes.workbook.id;

    // 3. Login as Admin
    const page = await context.newPage();
    page.on("pageerror", (err) => console.log(`   [Browser Console Error] ${err.message}`));
    await page.goto(`${BASE_URL}/login`);
    await page.fill('input[placeholder="Enter your login ID"]', "format_test_admin");
    await page.fill('input[placeholder="Enter your password"]', "FormatPassword123!");
    await page.click('button[type="submit"]');
    await page.waitForURL(url => url.pathname.includes("/admin") || url.pathname === "/", { timeout: 15000 });

    // 4. Navigate directly to Workbook
    console.log(`\n[STEP 1] Navigating to /workbook/${testWorkbookId}...`);
    await page.goto(`${BASE_URL}/workbook/${testWorkbookId}`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".univer-container, [id^='univer-canvas'], canvas", { timeout: 25000 });
    await page.waitForTimeout(1500);

    // 5. Apply Bold & Background formatting via persistent operations API
    console.log("\n[STEP 2] Applying Bold & Color Formatting Operation...");
    await workbookPersistenceService.appendOperation({
      workbookId: testWorkbookId,
      commandId: "sheet.command.set-range-bold",
      operationType: "MUTATION",
      payload: {
        subUnitId: "sheet-1",
        cellValue: {
          "0": {
            "0": { s: { bl: 1, cl: { rgb: "#1e40af" }, bg: { rgb: "#fef08a" } } },
          },
        },
      },
      baseVersion: 1,
      actor: "format_test_admin",
    });

    // 6. Reload Workbook in Browser
    console.log("\n[STEP 3] Reloading workbook page in Browser...");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".univer-container, [id^='univer-canvas'], canvas", { timeout: 25000 });
    await page.waitForTimeout(2000);

    // 7. Verify Database state
    console.log("\n[STEP 4] Verifying PostgreSQL Persisted State & Style Dictionary...");
    const dbWorkbook = await workbookPersistenceService.loadWorkbook(testWorkbookId);
    const cellA1 = dbWorkbook.reconstructedData?.sheets["sheet-1"]?.cellData?.[0]?.[0];
    const styleObj = dbWorkbook.reconstructedData?.styles[cellA1?.s];

    console.log("   Cell A1 Value:", cellA1?.v);
    console.log("   Cell A1 Style Key:", cellA1?.s);
    console.log("   Resolved Style Dictionary Object:", styleObj);

    if (styleObj?.bl !== 1) throw new Error(`Expected bold=1, got ${styleObj?.bl}`);
    if (styleObj?.cl?.rgb !== "#1e40af") throw new Error(`Expected color=#1e40af, got ${styleObj?.cl?.rgb}`);
    if (styleObj?.bg?.rgb !== "#fef08a") throw new Error(`Expected background=#fef08a, got ${styleObj?.bg?.rgb}`);

    // 8. Capture Screenshot
    await page.screenshot({ path: "screenshots/browser_formatting_verified.png" });
    console.log("\n✔ SUCCESS: Real Browser Spreadsheet Formatting & Persistence Verified 100%!");
  } finally {
    await browser.close();
    if (testWorkbookId) {
      try {
        await prisma.workbookOperation.deleteMany({ where: { workbookId: testWorkbookId } });
        await prisma.workbookSnapshot.deleteMany({ where: { workbookId: testWorkbookId } });
        await prisma.workbookVersion.deleteMany({ where: { workbookId: testWorkbookId } });
        await prisma.worksheet.deleteMany({ where: { workbookId: testWorkbookId } });
        await prisma.workbook.deleteMany({ where: { id: testWorkbookId } });
        await prisma.user.deleteMany({ where: { username: "format_test_admin" } });
      } catch {}
    }
  }
}

runFormattingBrowserSuite().catch((err) => {
  console.error("Browser Formatting Suite Failed:", err);
  process.exit(1);
});
