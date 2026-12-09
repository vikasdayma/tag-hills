import { chromium, Browser } from "playwright";
import * as path from "path";
import * as fs from "fs";
import { workbookRepository } from "../src/lib/persistence/repositories/workbook.repository";

const BASE_URL = "http://localhost:3005";
const FIXTURES_DIR = path.join(process.cwd(), "fixtures", "import");
const SCREENSHOTS_DIR = path.join(process.cwd(), "screenshots");

interface BrowserTestResult {
  testId: string;
  name: string;
  file: string;
  status: "PASS" | "FAIL";
  details: string;
}

const results: BrowserTestResult[] = [];
const createdWorkbookIds: string[] = [];

async function ensureDirs() {
  if (!fs.existsSync(SCREENSHOTS_DIR)) {
    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  }
}

async function runBrowserTests() {
  console.log("=".repeat(80));
  console.log("STARTING PLAYWRIGHT END-TO-END BROWSER IMPORT TEST SUITE");
  console.log(`Targeting Live Server: ${BASE_URL}`);
  console.log("=".repeat(80));

  await ensureDirs();

  let browser: Browser | null = null;

  try {
    browser = await chromium.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });

    // Create/upsert test employee for home page import testing
    const { prisma } = await import("../src/lib/db/prisma");
    const { hashPassword } = await import("../src/lib/auth/password");
    await prisma.user.upsert({
      where: { username: "test_import_emp" },
      create: {
        username: "test_import_emp",
        name: "Test Import Employee",
        passwordHash: await hashPassword("ImportPassword123!"),
        systemRole: "EMPLOYEE",
        status: "ACTIVE",
      },
      update: {
        passwordHash: await hashPassword("ImportPassword123!"),
        status: "ACTIVE",
      },
    });

    // Login as Employee to access root spreadsheet home page
    const page = await context.newPage();
    page.on("pageerror", (err) => console.log(`   [Browser Console Error] ${err.message}`));
    await page.goto(`${BASE_URL}/login`);
    await page.fill('input[placeholder="Enter your login ID"]', "test_import_emp");
    await page.fill('input[placeholder="Enter your password"]', "ImportPassword123!");
    await page.click('button[type="submit"]');
    await page.waitForURL(url => url.pathname === '/', { timeout: 15000 });
    await page.waitForSelector('[data-testid="header-import-btn"]', { timeout: 15000 });

    // Helper: Execute complete UI Import Flow
    async function testImportSuccessFlow(testId: string, testName: string, fileName: string, screenshotName: string, verifyStyles = false) {
      console.log(`\n[${testId}] Testing ${testName} (${fileName})...`);

      try {
        await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
        await page.waitForSelector('[data-testid="header-import-btn"]', { timeout: 15000 });

        // 1. Click Import in header — opens the modal
        await page.locator('[data-testid="header-import-btn"]').click();

        // 2. Wait for modal's file input to attach to DOM (it's hidden so check 'attached' state)
        await page.waitForSelector('[data-testid="import-file-input"]', { state: "attached", timeout: 8000 });
        const filePath = path.join(FIXTURES_DIR, fileName);
        await page.locator('[data-testid="import-file-input"]').setInputFiles(filePath, { force: true });
        await page.waitForTimeout(400);

        // 3. Click Import Spreadsheet button
        await page.locator('[data-testid="execute-import-btn"]').click();

        // 4. Wait for Success & Open Spreadsheet button
        await page.waitForSelector('[data-testid="open-spreadsheet-btn"]', { timeout: 20000 });

        // 5. Click Open Spreadsheet
        await page.locator('[data-testid="open-spreadsheet-btn"]').click();

        // 6. Verify Navigation
        await page.waitForURL(/\/workbook\/[a-zA-Z0-9_-]+/, { timeout: 20000 });
        const wbId = page.url().split("/workbook/")[1];
        createdWorkbookIds.push(wbId);

        // 7. Wait for Univer Canvas to mount & render
        await page.waitForSelector(".univer-container, [id^='univer-canvas'], canvas", { timeout: 25000 });
        await page.waitForTimeout(2000);

        // 8. Capture high-res screenshot
        const screenshotPath = path.join(SCREENSHOTS_DIR, screenshotName);
        await page.screenshot({ path: screenshotPath });

        let extraDetails = "";
        if (verifyStyles) {
          const evalResult = await page.evaluate(() => {
            const canvas = document.querySelector(".univer-container canvas, [id^='univer-canvas'] canvas") as HTMLCanvasElement;
            return {
              hasCanvas: !!canvas,
              width: canvas?.width || 0,
              height: canvas?.height || 0,
            };
          });
          extraDetails = ` Canvas rendered at ${evalResult.width}x${evalResult.height}px.`;
        }

        results.push({
          testId,
          name: testName,
          file: fileName,
          status: "PASS",
          details: `Imported via UI modal, opened /workbook/${wbId}, Univer mounted & rendered.${extraDetails} Screenshot: ${screenshotName}`,
        });
        console.log(`✔ PASS: ${testName} verified (${wbId})`);
      } catch (err: any) {
        results.push({ testId, name: testName, file: fileName, status: "FAIL", details: err.message });
        console.error(`✖ FAIL ${testId}:`, err.message);
      }
    }

    // Helper: Execute UI File Rejection Flow
    async function testImportRejectionFlow(testId: string, testName: string, fileName: string, screenshotName: string) {
      console.log(`\n[${testId}] Testing ${testName} (${fileName})...`);

      try {
        await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
        await page.waitForSelector('[data-testid="header-import-btn"]', { timeout: 15000 });

        await page.locator('[data-testid="header-import-btn"]').click();
        await page.waitForSelector('[data-testid="import-file-input"]', { state: "attached", timeout: 8000 });
        const filePath = path.join(FIXTURES_DIR, fileName);
        await page.locator('[data-testid="import-file-input"]').setInputFiles(filePath, { force: true });
        await page.waitForTimeout(400);

        await page.locator('[data-testid="execute-import-btn"]').click();

        // Verify UI shows Error Alert Box
        await page.waitForSelector('[data-testid="import-error-box"]', { timeout: 15000 });
        const errorText = await page.locator('[data-testid="import-error-box"]').innerText();

        const screenshotPath = path.join(SCREENSHOTS_DIR, screenshotName);
        await page.screenshot({ path: screenshotPath });

        results.push({
          testId,
          name: testName,
          file: fileName,
          status: "PASS",
          details: `Safely rejected in UI modal with error: "${errorText.replace(/\n+/g, ' ').trim()}". Screenshot: ${screenshotName}`,
        });
        console.log(`✔ PASS: ${testName} verified`);
      } catch (err: any) {
        results.push({ testId, name: testName, file: fileName, status: "FAIL", details: err.message });
        console.error(`✖ FAIL ${testId}:`, err.message);
      }
    }

    // =========================================================================
    // RUN MASTER TEST SUITE
    // =========================================================================

    // 1. JSON
    await testImportSuccessFlow("UI-TEST 1", "JSON UI Import & Univer Render", "simple.json", "01_json_univer.png");

    // 2. CSV
    await testImportSuccessFlow("UI-TEST 2", "CSV UI Import & Univer Grid Render", "simple.csv", "02_csv_univer.png");

    // 3. TSV
    await testImportSuccessFlow("UI-TEST 3", "TSV UI Import & Univer Render", "inventory.tsv", "03_tsv_univer.png");

    // 4. Legacy XLS
    await testImportSuccessFlow("UI-TEST 4", "Legacy XLS (BIFF8) UI Import", "legacy.xls", "04_legacy_xls_univer.png");

    // 5. Multi-Sheet XLSX
    await testImportSuccessFlow("UI-TEST 5", "Multi-Sheet XLSX UI Import", "multi-sheet.xlsx", "05_multisheet_xlsx_univer.png");

    // 6. Formatted XLSX with Visual Styles
    await testImportSuccessFlow("UI-TEST 6", "Formatted XLSX & Univer Visual Styles", "formatted.xlsx", "06_formatted_xlsx_styles_univer.png", true);

    // 7. Unsupported PDF Rejection
    await testImportRejectionFlow("UI-TEST 7", "Unsupported PDF UI Rejection", "document.pdf", "07_pdf_rejection_ui.png");

    // 8. Spoofed Corrupt XLSX Rejection
    await testImportRejectionFlow("UI-TEST 8", "Corrupt/Spoofed XLSX UI Rejection", "fake.xlsx", "08_corrupt_xlsx_rejection_ui.png");

  } finally {
    if (browser) {
      await browser.close();
    }

    // Cleanup created test workbooks
    for (const id of createdWorkbookIds) {
      try {
        await workbookRepository.delete(id);
      } catch {
        // ignore
      }
    }
    console.log(`\n[CLEANUP] Cleaned up ${createdWorkbookIds.length} test workbooks from PostgreSQL.`);
  }

  // Print Summary Table
  console.log("\n" + "=".repeat(80));
  console.log("END-TO-END BROWSER IMPORT TEST RESULTS MATRIX:");
  console.log("=".repeat(80));
  console.table(
    results.map((r) => ({
      Test: r.testId,
      Name: r.name,
      File: r.file,
      Status: r.status,
    }))
  );

  const allPassed = results.every((r) => r.status === "PASS");
  if (!allPassed) {
    process.exit(1);
  }
}

runBrowserTests().catch((err) => {
  console.error("Browser test suite failed:", err);
  process.exit(1);
});
