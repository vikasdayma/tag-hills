import { chromium } from "playwright";

async function testBrowserLogin() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  page.on("console", msg => console.log("[BROWSER CONSOLE]", msg.type(), msg.text()));
  page.on("pageerror", err => console.log("[BROWSER ERROR]", err.message));
  page.on("response", res => {
    if (res.url().includes("/api/auth/login")) {
      console.log("[LOGIN API RESPONSE STATUS]", res.status());
      res.text().then(t => console.log("[LOGIN API BODY]", t)).catch(() => {});
    }
  });

  console.log("Navigating to http://localhost:3005/login ...");
  await page.goto("http://localhost:3005/login");
  console.log("Filling inputs...");
  await page.fill('input[placeholder="Enter your login ID"]', "admin");
  await page.fill('input[placeholder="Enter your password"]', "AdminPassword123!");
  console.log("Clicking submit button...");
  await page.click('button[type="submit"]');

  console.log("Waiting 3 seconds...");
  await page.waitForTimeout(3000);
  console.log("Current Page URL:", page.url());

  const heading = await page.locator("h1").innerText().catch(() => "none");
  console.log("Heading on page:", heading);

  await browser.close();
}

testBrowserLogin().catch(console.error);
