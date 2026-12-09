import { chromium } from "playwright";

async function testWorkspaceLocator() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  // Login
  await page.goto("http://localhost:3005/login");
  await page.fill('input[placeholder="Enter your login ID"]', "admin");
  await page.fill('input[placeholder="Enter your password"]', "AdminPassword123!");
  await page.click('button[type="submit"]');
  await page.locator("h1:has-text('Dashboard')").waitFor({ state: "visible", timeout: 15000 });

  // Open Workspaces
  await page.goto("http://localhost:3005/admin/workspaces");
  await page.locator("h1:has-text('Workspaces')").waitFor({ state: "visible", timeout: 10000 });

  const testName = "Debug WS " + Date.now();
  console.log("Filling workspace name:", testName);
  await page.fill('input[placeholder*="Workspace name"]', testName);
  await page.click('button:has-text("Create")');

  console.log("Waiting for card locator...");
  const card = page.locator('div[data-testid="workspace-card"]', { hasText: testName });
  await card.waitFor({ state: "visible", timeout: 10000 });
  console.log("Card found! Clicking Manage → ...");
  await card.locator('a:has-text("Manage →")').click();
  await page.locator(`h1:has-text("${testName}")`).waitFor({ state: "visible", timeout: 10000 });
  console.log("Successfully reached detail page for:", testName);

  await browser.close();
}

testWorkspaceLocator().catch(console.error);
