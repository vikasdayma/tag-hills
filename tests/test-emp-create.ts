import { chromium } from "playwright";

async function testEmployeeCreation() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  page.on("console", msg => console.log("[BROWSER CONSOLE]", msg.type(), msg.text()));
  page.on("pageerror", err => console.log("[BROWSER ERROR]", err.message));
  page.on("response", async res => {
    if (res.url().includes("/api/admin/employees")) {
      console.log("[EMP API STATUS]", res.status());
      console.log("[EMP API BODY]", await res.text().catch(() => ""));
    }
  });

  // Login
  await page.goto("http://localhost:3005/login");
  await page.fill('input[placeholder="Enter your login ID"]', "admin");
  await page.fill('input[placeholder="Enter your password"]', "AdminPassword123!");
  await page.click('button[type="submit"]');
  await page.locator("h1:has-text('Dashboard')").waitFor({ state: "visible", timeout: 15000 });

  // Open New Employee
  await page.goto("http://localhost:3005/admin/employees/new");
  await page.locator("h1:has-text('New Employee')").waitFor({ state: "visible", timeout: 10000 });

  const timestamp = Date.now();
  await page.fill('input[placeholder="Rahul Sharma"]', "Test User " + timestamp);
  await page.fill('input[placeholder="rahul"]', "user_" + timestamp);
  await page.fill('input[placeholder="EMP-001"]', "EMP-" + timestamp);

  console.log("Submitting form...");
  await page.click('button[type="submit"]');
  await page.waitForTimeout(3000);

  const text = await page.locator("body").innerText();
  console.log("Body snippet:", text.slice(0, 300));

  await browser.close();
}

testEmployeeCreation().catch(console.error);
