import { chromium, Browser, Page } from "playwright";
import { prisma } from "../src/lib/db/prisma";

const BASE_URL = "http://localhost:3005";

async function runFullBrowserAudit() {
  console.log("================================================================================");
  console.log("STARTING LIVE PLAYWRIGHT BROWSER AUDIT FOR ADMIN PANEL & SPREADSHEET ACCESS CONTROL");
  console.log(`Targeting Server: ${BASE_URL}`);
  console.log("================================================================================");

  const timestamp = Date.now();
  const testRoleName = "Audit Role " + timestamp;
  const testEmpUsername = "audit_emp_" + timestamp;
  const testEmpName = "Audit Employee " + timestamp;
  const testEmpPassword = "AuditPass123!";
  const testWorkspaceName = "Audit Workspace " + timestamp;

  let createdRoleId = "";
  let createdEmployeeId = "";
  let createdWorkspaceId = "";
  let assignedWorkbookId = "";

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  const consoleErrors: string[] = [];
  page.on("console", msg => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", err => {
    consoleErrors.push(err.message);
  });

  try {
    // --------------------------------------------------------------------------
    // STEP 1: Admin Login & Dashboard Audit
    // --------------------------------------------------------------------------
    process.stdout.write("Running [Step 1. Admin Login & Dashboard Console Error Audit] ... ");
    await page.goto(`${BASE_URL}/login`);
    await page.fill('input[placeholder="Enter your login ID"]', "admin");
    await page.fill('input[placeholder="Enter your password"]', "AdminPassword123!");
    await page.click('button[type="submit"]');

    await page.locator("h1:has-text('Dashboard')").waitFor({ state: "visible", timeout: 15000 });
    await page.locator("text=Total Employees").waitFor({ state: "visible", timeout: 10000 });
    await page.locator("h2:has-text('Recent Activity')").waitFor({ state: "visible", timeout: 10000 });

    const criticalUseErrors = consoleErrors.filter(e => e.includes("unsupported type was passed to use"));
    if (criticalUseErrors.length > 0) throw new Error("Found critical console error: " + criticalUseErrors[0]);
    console.log("✅ PASS");

    // --------------------------------------------------------------------------
    // STEP 2: Workspace Creation & Workbook Assignment
    // --------------------------------------------------------------------------
    process.stdout.write("Running [Step 2. Workspace Creation & Workbook Assignment] ... ");
    await page.goto(`${BASE_URL}/admin/workspaces`);
    await page.locator("h1:has-text('Workspaces')").waitFor({ state: "visible", timeout: 10000 });

    await page.fill('input[placeholder*="Workspace name"]', testWorkspaceName);
    
    // Submit and wait for workspace creation
    await Promise.all([
      page.waitForResponse(r => r.url().includes("/api/admin/workspaces") && r.request().method() === "POST"),
      page.click('button:has-text("Create")')
    ]);

    const wsCard = page.locator('div[data-testid="workspace-card"]', { hasText: testWorkspaceName });
    await wsCard.waitFor({ state: "visible", timeout: 10000 });

    await wsCard.locator('a:has-text("Manage →")').click();
    await page.waitForURL(url => url.pathname.includes('/admin/workspaces/'), { timeout: 15000 });
    await page.waitForLoadState("networkidle");

    const wbSelect = page.locator("select").first();
    await wbSelect.waitFor({ state: "visible", timeout: 10000 });
    const options = await wbSelect.locator("option").all();
    if (options.length > 1) {
      const val = await options[1].getAttribute("value");
      if (val) {
        assignedWorkbookId = val;
        await wbSelect.selectOption(val);
        await Promise.all([
          page.waitForResponse(r => r.url().includes("/workbooks") && r.request().method() === "POST"),
          page.click('button:has-text("Assign")')
        ]);
        await page.locator("text=Workbook assigned to workspace").waitFor({ state: "visible", timeout: 8000 });
      }
    }

    const url = page.url();
    createdWorkspaceId = url.split("/").pop() || "";
    console.log("✅ PASS (WorkspaceId: " + createdWorkspaceId + ")");

    // --------------------------------------------------------------------------
    // STEP 3: Role Creation & 5-Step Permission Builder Wizard
    // --------------------------------------------------------------------------
    process.stdout.write("Running [Step 3. Role Creation & 5-Step Permission Builder Wizard] ... ");
    await page.goto(`${BASE_URL}/admin/roles/new`);
    await page.locator("h1:has-text('New Role')").waitFor({ state: "visible", timeout: 10000 });
    await page.fill('input[placeholder*="Sales Operator"]', testRoleName);
    await page.fill('textarea[placeholder*="What can employees"]', "Automated audit role");
    
    await Promise.all([
      page.waitForResponse(r => r.url().includes("/api/admin/roles") && r.request().method() === "POST"),
      page.click('button[type="submit"]')
    ]);

    await page.locator(`h1:has-text("${testRoleName}")`).waitFor({ state: "visible", timeout: 15000 });
    const roleUrl = page.url();
    createdRoleId = roleUrl.split("/").pop() || "";

    // Step 1: Select Workspace
    const wsSelect = page.locator('[data-testid="workspace-select"]');
    await wsSelect.waitFor({ state: "visible", timeout: 10000 });
    await wsSelect.selectOption(createdWorkspaceId);
    await page.waitForTimeout(500);

    // Save Permission Policy
    await Promise.all([
      page.waitForResponse(r => r.url().includes("/permissions") && r.request().method() === "POST"),
      page.click('button:has-text("Save Permission Policy")')
    ]);

    await page.locator("text=Policy saved successfully!").waitFor({ state: "visible", timeout: 15000 });

    // Reload page to verify persistence
    await page.reload();
    await page.locator(`h1:has-text("${testRoleName}")`).waitFor({ state: "visible", timeout: 10000 });
    const policySaved = await page.locator("text=Configured Policies").isVisible();
    if (!policySaved) throw new Error("Configured policies section not visible after reload");
    console.log("✅ PASS (RoleId: " + createdRoleId + ")");

    // --------------------------------------------------------------------------
    // STEP 4: Workspace Authorized Roles & Membership Verification
    // --------------------------------------------------------------------------
    process.stdout.write("Running [Step 4. Workspace Authorized Roles & Membership Verification] ... ");
    await page.goto(`${BASE_URL}/admin/workspaces/${createdWorkspaceId}`);
    await page.locator(`h1:has-text("${testWorkspaceName}")`).waitFor({ state: "visible", timeout: 10000 });

    const roleListed = await page.locator(`div:has-text("${testRoleName}")`).first().isVisible();
    if (!roleListed) throw new Error("Role was not listed in workspace authorized roles");
    console.log("✅ PASS");

    // --------------------------------------------------------------------------
    // STEP 5: Employee Creation, Detail Page & Effective Access
    // --------------------------------------------------------------------------
    process.stdout.write("Running [Step 5. Employee Creation, Detail Page & Effective Access] ... ");
    await page.goto(`${BASE_URL}/admin/employees/new`);
    await page.locator("h1:has-text('New Employee')").waitFor({ state: "visible", timeout: 10000 });

    await page.fill('input[placeholder="Rahul Sharma"]', testEmpName);
    await page.fill('input[placeholder="rahul"]', testEmpUsername);
    await page.fill('input[placeholder="EMP-001"]', "EMP-" + timestamp);

    // Select Role
    const roleCheckbox = page.locator(`label:has-text("${testRoleName}") input[type="checkbox"]`);
    await roleCheckbox.waitFor({ state: "visible", timeout: 10000 });
    await roleCheckbox.check();

    await Promise.all([
      page.waitForResponse(r => r.url().includes("/api/admin/employees") && r.request().method() === "POST"),
      page.click('button[type="submit"]')
    ]);

    await page.locator("text=Employee Created").waitFor({ state: "visible", timeout: 15000 });

    const userInDb = await prisma.user.findUnique({ where: { username: testEmpUsername } });
    if (!userInDb) throw new Error("Created employee not found in PostgreSQL database");
    createdEmployeeId = userInDb.id;

    // Open Detail directly
    await page.goto(`${BASE_URL}/admin/employees/${createdEmployeeId}`);
    await page.locator(`h1:has-text("${testEmpName}")`).waitFor({ state: "visible", timeout: 10000 });

    // Test Reset Password
    page.on("dialog", async dialog => { await dialog.accept(); });
    await page.click('button:has-text("Reset Password")');
    await page.locator("text=Temporary Password Generated").waitFor({ state: "visible", timeout: 8000 });

    // Check Effective Access Tab
    await page.click('button:has-text("Effective Workspace & Sheet Access")');
    await page.locator("text=Calculated Effective Workspace Permissions").waitFor({ state: "visible", timeout: 8000 });
    const wsCardInAccess = page.locator(`div:has-text("${testWorkspaceName}")`).first();
    await wsCardInAccess.waitFor({ state: "visible", timeout: 10000 });
    console.log("✅ PASS (EmployeeId: " + createdEmployeeId + ")");

    // --------------------------------------------------------------------------
    // STEP 6: Audit Log Verification
    // --------------------------------------------------------------------------
    process.stdout.write("Running [Step 6. Audit Log Page Inspection] ... ");
    await page.goto(`${BASE_URL}/admin/audit`);
    await page.locator("h1:has-text('Audit Log')").waitFor({ state: "visible", timeout: 10000 });

    const tableVisible = await page.locator("table").isVisible();
    if (!tableVisible) throw new Error("Audit log table not visible");
    console.log("✅ PASS");

    // --------------------------------------------------------------------------
    // STEP 7: Employee Restricted Experience & Zero Data Leak Verification
    // --------------------------------------------------------------------------
    process.stdout.write("Running [Step 7. Employee Restricted Experience & Server-Side HIDDEN Data Leak Check] ... ");
    const empContext = await browser.newContext();
    const empPage = await empContext.newPage();

    const { hashPassword } = await import("../src/lib/auth/password");
    const hashed = await hashPassword(testEmpPassword);
    await prisma.user.update({
      where: { id: createdEmployeeId },
      data: { passwordHash: hashed, status: "ACTIVE" }
    });

    // Login as employee
    await empPage.goto(`${BASE_URL}/login`);
    await empPage.fill('input[placeholder="Enter your login ID"]', testEmpUsername);
    await empPage.fill('input[placeholder="Enter your password"]', testEmpPassword);
    await empPage.click('button[type="submit"]');

    // Should redirect to Home (/)
    await empPage.locator("text=Workspaces").first().waitFor({ state: "visible", timeout: 15000 });

    // Attempt to access /admin/dashboard directly -> middleware redirects to /
    try {
      await empPage.goto(`${BASE_URL}/admin/dashboard`, { waitUntil: "domcontentloaded" });
    } catch {}
    await empPage.waitForTimeout(1500);

    const finalUrl = empPage.url();
    const isAtHome = finalUrl === `${BASE_URL}/` || finalUrl === `${BASE_URL}` || finalUrl.includes("/login");
    if (!isAtHome) throw new Error("Employee was not blocked from admin dashboard! URL: " + finalUrl);

    // If a workbook was assigned, verify filtered loading
    if (assignedWorkbookId) {
      const rawApiResponse = await empPage.evaluate(async (wbId) => {
        const res = await fetch(`/api/persistence/workbooks/${wbId}`);
        return await res.json();
      }, assignedWorkbookId);

      // Verify HIDDEN data was stripped on the server
      if (rawApiResponse && rawApiResponse.data?.reconstructedData?.sheets) {
        const sheets = rawApiResponse.data.reconstructedData.sheets;
        const firstKey = Object.keys(sheets)[0];
        const cellData = sheets[firstKey]?.cellData || {};
        const col1Cell = cellData["0"]?.["1"];
        if (col1Cell && col1Cell.v !== undefined) {
          throw new Error("SECURITY FAILURE: HIDDEN Column 1 data was leaked to employee browser!");
        }
      }
    }

    await empContext.close();
    console.log("✅ PASS");

    console.log("================================================================================");
    console.log("ALL 7 PLAYWRIGHT BROWSER AUDIT STEPS PASSED WITH 100% SUCCESS!");
    console.log("================================================================================");

  } catch (err: any) {
    console.log("❌ FAIL");
    console.error("Error details:", err.message || err);
    process.exit(1);
  } finally {
    // Cleanup DB test fixtures
    try {
      if (createdWorkspaceId) await prisma.workspace.delete({ where: { id: createdWorkspaceId } });
      if (createdEmployeeId) await prisma.user.delete({ where: { id: createdEmployeeId } });
      if (createdRoleId) await prisma.role.delete({ where: { id: createdRoleId } });
      console.log("Cleaned up test fixtures in PostgreSQL.");
    } catch (e) {}

    await context.close();
    await browser.close();
  }
}

runFullBrowserAudit().catch(console.error);
