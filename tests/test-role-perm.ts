import { chromium } from "playwright";

async function testRolePermissionSave() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  page.on("console", msg => console.log("[BROWSER CONSOLE]", msg.type(), msg.text()));
  page.on("pageerror", err => console.log("[BROWSER ERROR]", err.message));
  page.on("response", async res => {
    if (res.url().includes("/permissions")) {
      console.log("[PERMISSION API STATUS]", res.status());
      console.log("[PERMISSION API BODY]", await res.text().catch(() => ""));
    }
  });

  // 1. Login
  await page.goto("http://localhost:3005/login");
  await page.fill('input[placeholder="Enter your login ID"]', "admin");
  await page.fill('input[placeholder="Enter your password"]', "AdminPassword123!");
  await page.click('button[type="submit"]');
  await page.locator("h1:has-text('Dashboard')").waitFor({ state: "visible", timeout: 15000 });

  // 2. Go to Roles -> New Role
  await page.goto("http://localhost:3005/admin/roles/new");
  await page.fill('input[placeholder*="Sales Operator"]', "Debug Role " + Date.now());
  await page.click('button[type="submit"]');

  // 3. Wait for Role Detail
  await page.locator("text=Permission Builder Wizard").waitFor({ state: "visible", timeout: 15000 });
  console.log("On role detail page:", page.url());

  // Step 1: Select first workspace
  const selBtn = page.locator('button:has-text("Select →")').first();
  await selBtn.waitFor({ state: "visible", timeout: 10000 });
  await selBtn.click();
  console.log("Selected workspace");

  // Step 2: Apply to entire workspace
  await page.locator('text=Apply to entire workspace').click();
  console.log("Clicked apply to entire workspace");

  // Step 4: Choose VIEW
  await page.locator('button:has-text("VIEW")').first().click();
  await page.click('button:has-text("Next: Configure Exception Rules →")');
  console.log("Moved to Step 5");

  // Step 5: Add column rule
  await page.click('button:has-text("+ Add Column Rule")');
  await page.locator('button:has-text("HIDDEN")').last().click();

  // Click Save
  console.log("Clicking Save Permission Policy...");
  await page.click('button:has-text("Save Permission Policy")');
  await page.waitForTimeout(3000);

  const saveText = await page.locator("body").innerText();
  if (saveText.includes("Policy saved")) {
    console.log("SUCCESS: Policy saved message detected!");
  } else {
    console.log("FAILED to find save message. Body snippet:", saveText.slice(-300));
  }

  await browser.close();
}

testRolePermissionSave().catch(console.error);
