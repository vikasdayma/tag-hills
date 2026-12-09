import { chromium } from "playwright";

async function testWorkspaceDebug() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  page.on("console", msg => console.log("[BROWSER CONSOLE]", msg.type(), msg.text()));
  page.on("pageerror", err => console.log("[BROWSER ERROR]", err.message));
  page.on("response", async res => {
    if (res.url().includes("/api/admin/workspaces")) {
      console.log("[WS API STATUS]", res.status());
      console.log("[WS API BODY]", await res.text().catch(() => ""));
    }
  });

  // Login
  await page.goto("http://localhost:3005/login");
  await page.fill('input[placeholder="Enter your login ID"]', "admin");
  await page.fill('input[placeholder="Enter your password"]', "AdminPassword123!");
  await page.click('button[type="submit"]');
  await page.locator("h1:has-text('Dashboard')").waitFor({ state: "visible", timeout: 15000 });

  // Open Workspaces
  await page.goto("http://localhost:3005/admin/workspaces");
  await page.locator("h1:has-text('Workspaces')").waitFor({ state: "visible", timeout: 10000 });

  const testName = "Debug Workspace " + Date.now();
  console.log("Filling workspace name:", testName);
  await page.fill('input[placeholder*="Workspace name"]', testName);
  console.log("Clicking Create button...");
  await page.click('button:has-text("Create")');
  await page.waitForTimeout(3000);

  const bodyText = await page.locator("body").innerText();
  if (bodyText.includes(testName)) {
    console.log("SUCCESS: Workspace appeared in list!");
  } else {
    console.log("FAILED to find workspace in list. Body snippet:", bodyText.slice(0, 400));
  }

  await browser.close();
}

testWorkspaceDebug().catch(console.error);
