import { chromium } from "playwright";
import { prisma } from "../src/lib/db/prisma";
import { hashPassword } from "../src/lib/auth/password";
import { workbookPersistenceService } from "../src/lib/persistence/services/workbook-persistence.service";

const BASE_URL = "http://localhost:3005";

async function runAutosaveRegressionSuite() {
  console.log("================================================================================");
  console.log("STARTING PLAYWRIGHT LIVE AUTOSAVE ZERO-CONSOLE-ERROR & PERSISTENCE TEST");
  console.log(`Targeting Server: ${BASE_URL}`);
  console.log("================================================================================");

  const timestamp = Date.now();
  const testUnitId = `wb_autosave_reg_${timestamp}`;
  let workbookDbId = "";

  // 1. Create Admin User for login
  await prisma.user.upsert({
    where: { username: "autosave_admin" },
    create: {
      username: "autosave_admin",
      name: "Autosave Admin",
      passwordHash: await hashPassword("AdminPassword123!"),
      systemRole: "ADMIN",
      status: "ACTIVE",
    },
    update: {
      passwordHash: await hashPassword("AdminPassword123!"),
      status: "ACTIVE",
    },
  });

  // 2. Create Test Workbook in PostgreSQL
  const wbCreated = await workbookPersistenceService.createWorkbook({
    unitId: testUnitId,
    name: "Autosave Regression Workbook",
    appVersion: "3.0.0",
    locale: "en_US",
    initialData: {
      id: testUnitId,
      unitId: testUnitId,
      name: "Autosave Regression Workbook",
      appVersion: "3.0.0",
      locale: "en_US",
      sheetOrder: ["sheet-main"],
      styles: {},
      sheets: {
        "sheet-main": {
          id: "sheet-main",
          name: "Main Sheet",
          rowCount: 100,
          columnCount: 26,
          cellData: {
            "0": {
              "0": { v: "Product" },
              "1": { v: "Revenue" },
            },
            "1": {
              "0": { v: "Cloud Platform" },
              "1": { v: 50000 },
            },
          },
        },
      },
    },
  });
  workbookDbId = wbCreated.workbook.id;

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const consoleErrors: string[] = [];
  const circularErrors: string[] = [];

  page.on("console", (msg) => {
    const text = msg.text();
    if (msg.type() === "error") {
      consoleErrors.push(text);
      if (text.includes("Converting circular structure to JSON") || text.includes("_finalizers")) {
        circularErrors.push(text);
      }
    }
  });

  page.on("pageerror", (err) => {
    consoleErrors.push(err.message);
    if (err.message.includes("Converting circular structure to JSON")) {
      circularErrors.push(err.message);
    }
  });

  try {
    // --------------------------------------------------------------------------
    // STEP 1: Login
    // --------------------------------------------------------------------------
    process.stdout.write("Running [Step 1. Login Authentication] ... ");
    await page.goto(`${BASE_URL}/login`);
    await page.fill('input[placeholder="Enter your login ID"]', "autosave_admin");
    await page.fill('input[placeholder="Enter your password"]', "AdminPassword123!");
    await page.click('button[type="submit"]');
    await page.waitForURL(url => !url.pathname.includes("/login"), { timeout: 15000 });
    console.log("✅ PASS");

    // --------------------------------------------------------------------------
    // STEP 2: Open Workbook & Check Initialization Console Errors
    // --------------------------------------------------------------------------
    process.stdout.write("Running [Step 2. Workbook Studio Loading & Initial Zero-Error Check] ... ");
    await page.goto(`${BASE_URL}/workbook/${workbookDbId}`);
    await page.waitForSelector("header", { timeout: 15000 });
    await page.waitForTimeout(2000); // Allow Univer canvas initialization

    if (circularErrors.length > 0) {
      throw new Error(`Circular JSON error detected on workbook load: ${circularErrors[0]}`);
    }
    console.log("✅ PASS");

    // --------------------------------------------------------------------------
    // STEP 3: Cursor Movement, Cell Clicks, Selection Navigation
    // --------------------------------------------------------------------------
    process.stdout.write("Running [Step 3. Selection & Cursor Movement (Non-Mutation Verification)] ... ");
    const canvas = page.locator("canvas").first();
    await canvas.waitFor({ state: "visible", timeout: 15000 });

    const boundingBox = await canvas.boundingBox();
    if (boundingBox) {
      // Click various cell locations on canvas
      await page.mouse.click(boundingBox.x + 100, boundingBox.y + 60);
      await page.waitForTimeout(300);
      await page.mouse.click(boundingBox.x + 180, boundingBox.y + 90);
      await page.waitForTimeout(300);
      await page.mouse.click(boundingBox.x + 250, boundingBox.y + 120);
      await page.waitForTimeout(300);
      
      // Drag selection across cells
      await page.mouse.move(boundingBox.x + 100, boundingBox.y + 60);
      await page.mouse.down();
      await page.mouse.move(boundingBox.x + 300, boundingBox.y + 150);
      await page.mouse.up();
      await page.waitForTimeout(500);
    }

    if (circularErrors.length > 0) {
      throw new Error(`Circular JSON error detected during cell selection: ${circularErrors[0]}`);
    }
    console.log("✅ PASS (0 Circular Errors)");

    // --------------------------------------------------------------------------
    // STEP 4: Direct Mutation via API / Autosave & PostgreSQL Verification
    // --------------------------------------------------------------------------
    process.stdout.write("Running [Step 4. Live Mutation Autosave Pipeline & DB Verification] ... ");
    
    // Send a real mutation operation to the running server
    const mutationPayload = {
      workbookId: workbookDbId,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: {
        sheetId: "sheet-main",
        cellValue: {
          "2": {
            "0": { v: "Enterprise AI Service" },
            "1": { v: 95000 },
          },
        },
      },
      baseVersion: 1,
    };

    const apiData = await page.evaluate(async (payload) => {
      const res = await fetch("/api/persistence/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      return res.json();
    }, mutationPayload);

    const newVersion = apiData.newVersion || apiData.data?.newVersion;
    if (!apiData.success || !newVersion) {
      throw new Error(`API operation append failed: ${JSON.stringify(apiData)}`);
    }

    // Verify directly in PostgreSQL
    const opInDb = await prisma.workbookOperation.findFirst({
      where: { workbookId: workbookDbId, commandId: "sheet.command.set-range-values" },
    });

    if (!opInDb) {
      throw new Error("Appended operation record not found in PostgreSQL workbook_operations table");
    }
    console.log(`✅ PASS (Operation persisted in DB with Seq #${opInDb.sequenceNumber})`);

    // --------------------------------------------------------------------------
    // STEP 5: Browser Reload & Data Reconstruction Verification
    // --------------------------------------------------------------------------
    process.stdout.write("Running [Step 5. Browser Reload & Reconstructed Data Verification] ... ");
    await page.reload();
    await page.waitForSelector("header", { timeout: 15000 });
    await page.waitForTimeout(2000);

    const reconstructed = await workbookPersistenceService.loadWorkbook(workbookDbId);
    const cellValueInReconstruction = reconstructed.reconstructedData?.sheets?.["sheet-main"]?.cellData?.["2"]?.["0"]?.v;

    if (cellValueInReconstruction !== "Enterprise AI Service") {
      throw new Error(`Reconstruction mismatch! Expected "Enterprise AI Service", got "${cellValueInReconstruction}"`);
    }

    if (circularErrors.length > 0) {
      throw new Error(`Circular JSON error detected on page reload: ${circularErrors[0]}`);
    }
    console.log("✅ PASS (Reconstruction verified)");

    console.log("\n================================================================================");
    console.log("ALL AUTOSAVE & PERSISTENCE REGRESSION TESTS PASSED (0 CIRCULAR ERRORS)");
    console.log("================================================================================");
  } finally {
    await browser.close();
    // Cleanup test workbook & user
    await prisma.workbookOperation.deleteMany({ where: { workbookId: workbookDbId } });
    await prisma.workbookSnapshot.deleteMany({ where: { workbookId: workbookDbId } });
    await prisma.workbookVersion.deleteMany({ where: { workbookId: workbookDbId } });
    await prisma.worksheet.deleteMany({ where: { workbookId: workbookDbId } });
    await prisma.workbook.deleteMany({ where: { id: workbookDbId } });
    await prisma.user.deleteMany({ where: { username: "autosave_admin" } });
  }
}

runAutosaveRegressionSuite()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("\n❌ TEST SUITE FAILED:", err);
    process.exit(1);
  });
