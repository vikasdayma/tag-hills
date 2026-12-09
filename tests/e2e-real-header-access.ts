import { chromium } from "playwright";
import { prisma } from "../src/lib/db/prisma";
import { hashPassword } from "../src/lib/auth/password";
import { canEditCell } from "../src/lib/permissions/engine";

const BASE_URL = "http://localhost:3005";

async function runAcceptanceTest() {
  console.log("================================================================================");
  console.log("RUNNING ACCEPTANCE TEST: REAL WORKSHEET HEADERS & FINE-GRAINED COLUMN ACCESS");
  console.log("Scenario: Role C | Rahul | Employee Data | Real Headers [ID, Name, Email, Dept, Salary, Status]");
  console.log("================================================================================");

  const timestamp = Date.now();
  const roleName = "Role C " + timestamp;
  const empUsername = "rahul_" + timestamp;
  const empName = "Rahul Sharma " + timestamp;
  const empPassword = "RahulPass123!";
  const wsName = "Operations Workspace " + timestamp;
  const wbName = "Employee Data " + timestamp;
  const sheetName = "Employee List";

  let createdRoleId = "";
  let createdUserId = "";
  let createdWsId = "";
  let createdWbId = "";
  let createdSheetId = "";

  const browser = await chromium.launch({ headless: true });

  try {
    // --------------------------------------------------------------------------
    // 1. Create Workspace & Workbook with Real Worksheet Data in PostgreSQL
    // --------------------------------------------------------------------------
    console.log("1. Creating Workspace, Workbook and Worksheet with real headers in PostgreSQL...");

    const workspace = await prisma.workspace.create({
      data: {
        name: wsName,
        description: "Operations workspace for acceptance testing",
        status: "ACTIVE",
      },
    });
    createdWsId = workspace.id;

    // Real cellData with Row 0 Headers and Row 1-3 Data
    const initialCellData: Record<string, Record<string, any>> = {
      "0": {
        "0": { v: "Employee ID", s: "s1" },
        "1": { v: "Name", s: "s1" },
        "2": { v: "Email", s: "s1" },
        "3": { v: "Department", s: "s1" },
        "4": { v: "Salary", s: "s1" },
        "5": { v: "Status", s: "s1" },
      },
      "1": {
        "0": { v: "EMP001" },
        "1": { v: "Rahul Sharma" },
        "2": { v: "rahul@company.com" },
        "3": { v: "Engineering" },
        "4": { v: "₹75,000" },
        "5": { v: "Active" },
      },
      "2": {
        "0": { v: "EMP002" },
        "1": { v: "Priya Patel" },
        "2": { v: "priya@company.com" },
        "3": { v: "Sales" },
        "4": { v: "₹85,000" },
        "5": { v: "Active" },
      },
      "3": {
        "0": { v: "EMP003" },
        "1": { v: "Amit Verma" },
        "2": { v: "amit@company.com" },
        "3": { v: "Marketing" },
        "4": { v: "₹65,000" },
        "5": { v: "Inactive" },
      },
    };

    const workbook = await prisma.workbook.create({
      data: {
        unitId: "unit_emp_data_" + timestamp,
        name: wbName,
        sheetOrder: ["sheet_emp_list"],
        styles: {},
        worksheets: {
          create: {
            sheetId: "sheet_emp_list",
            name: sheetName,
            position: 1,
            rowCount: 100,
            columnCount: 6,
            cellData: initialCellData,
          },
        },
        workspaces: {
          create: {
            workspaceId: workspace.id,
          },
        },
      },
      include: { worksheets: true },
    });
    createdWbId = workbook.id;
    createdSheetId = workbook.worksheets[0].id;

    // Save initial snapshot so loadWorkbook reconstructs data seamlessly
    const { snapshotRepository } = await import("../src/lib/persistence/repositories/snapshot.repository");
    await snapshotRepository.save(
      workbook.id,
      1,
      {
        id: workbook.unitId,
        unitId: workbook.unitId,
        name: wbName,
        appVersion: "3.0.0-alpha",
        locale: "en-US",
        sheetOrder: ["sheet_emp_list"],
        styles: {},
        sheets: {
          "sheet_emp_list": {
            id: "sheet_emp_list",
            name: sheetName,
            rowCount: 100,
            columnCount: 6,
            cellData: initialCellData,
          },
        },
      },
      "Initial Acceptance Test Snapshot"
    );

    console.log(`   ✓ Created Workbook "${wbName}" with sheet "${sheetName}" (ID: ${createdSheetId})`);

    // --------------------------------------------------------------------------
    // 2. Create Role C and Employee Rahul
    // --------------------------------------------------------------------------
    console.log("2. Creating Role C and Employee Rahul...");

    const role = await prisma.role.create({
      data: {
        name: roleName,
        description: "Department editor with restricted salary access",
        status: "ACTIVE",
        workspaceMemberships: {
          create: {
            workspaceId: workspace.id,
          },
        },
      },
    });
    createdRoleId = role.id;

    const hashed = await hashPassword(empPassword);
    const user = await prisma.user.create({
      data: {
        name: empName,
        username: empUsername,
        employeeId: "EMP-" + timestamp,
        passwordHash: hashed,
        systemRole: "EMPLOYEE",
        status: "ACTIVE",
        mustChangePassword: false,
        userRoles: {
          create: {
            roleId: role.id,
          },
        },
      },
    });
    createdUserId = user.id;

    console.log(`   ✓ Created User "${empUsername}" assigned to "${roleName}"`);

    // --------------------------------------------------------------------------
    // 3. Configure Real Header Column Permissions
    // --------------------------------------------------------------------------
    console.log("3. Configuring Column Permissions on Role C...");
    // Col 0 (Employee ID) -> VIEW
    // Col 1 (Name) -> VIEW
    // Col 2 (Email) -> VIEW
    // Col 3 (Department) -> EDIT
    // Col 4 (Salary) -> HIDDEN
    // Col 5 (Status) -> EDIT

    await prisma.permissionPolicy.create({
      data: {
        roleId: role.id,
        workspaceId: workspace.id,
        workbookId: workbook.id,
        worksheetId: createdSheetId,
        defaultAccess: "HIDDEN",
        rules: {
          create: [
            { dimension: "COLUMN", targetStart: 0, targetEnd: 0, access: "VIEW" }, // Employee ID
            { dimension: "COLUMN", targetStart: 1, targetEnd: 1, access: "VIEW" }, // Name
            { dimension: "COLUMN", targetStart: 2, targetEnd: 2, access: "VIEW" }, // Email
            { dimension: "COLUMN", targetStart: 3, targetEnd: 3, access: "EDIT" }, // Department
            { dimension: "COLUMN", targetStart: 4, targetEnd: 4, access: "HIDDEN" }, // Salary
            { dimension: "COLUMN", targetStart: 5, targetEnd: 5, access: "EDIT" }, // Status
          ],
        },
      },
    });

    console.log("   ✓ Permissions saved in PostgreSQL database.");

    // --------------------------------------------------------------------------
    // 4. Test Worksheet Preview API Endpoint & Admin UI
    // --------------------------------------------------------------------------
    console.log("4. Testing Admin Worksheet Preview & 'Preview as Employee' Endpoint...");

    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();

    adminPage.on("console", msg => console.log("   [ADMIN CONSOLE]", msg.type(), msg.text()));
    adminPage.on("pageerror", err => console.log("   [ADMIN PAGEERROR]", err.message));

    // Login as Admin
    await adminPage.goto(`${BASE_URL}/login`);
    await adminPage.fill('input[placeholder="Enter your login ID"]', "admin");
    await adminPage.fill('input[placeholder="Enter your password"]', "AdminPassword123!");
    await adminPage.click('button[type="submit"]');
    await adminPage.waitForURL(url => url.pathname.includes('/admin'), { timeout: 15000 });

    // Open Role Detail / Permissions Builder
    await adminPage.goto(`${BASE_URL}/admin/roles/${createdRoleId}`);
    await adminPage.locator(`h1:has-text("${roleName}")`).waitFor({ state: "visible", timeout: 10000 });

    // Select Workspace, Workbook, Worksheet
    const wsSelect = adminPage.locator('[data-testid="workspace-select"]');
    await wsSelect.waitFor({ state: "visible", timeout: 10000 });
    await wsSelect.selectOption(createdWsId);
    await adminPage.waitForTimeout(600);

    const wbSelect = adminPage.locator('[data-testid="workbook-select"]');
    await wbSelect.waitFor({ state: "visible", timeout: 10000 });
    await wbSelect.selectOption(createdWbId);
    await adminPage.waitForTimeout(600);

    const sheetSelect = adminPage.locator('[data-testid="worksheet-select"]');
    await sheetSelect.waitFor({ state: "visible", timeout: 10000 });
    await sheetSelect.selectOption(createdSheetId);
    await adminPage.waitForTimeout(1000);

    // Verify Real Header names are rendered in the table header!
    await adminPage.locator('th:has-text("Employee ID")').waitFor({ state: "visible", timeout: 8000 });
    await adminPage.locator('th:has-text("Name")').waitFor({ state: "visible", timeout: 8000 });
    await adminPage.locator('th:has-text("Email")').waitFor({ state: "visible", timeout: 8000 });
    await adminPage.locator('th:has-text("Department")').waitFor({ state: "visible", timeout: 8000 });
    await adminPage.locator('th:has-text("Salary")').waitFor({ state: "visible", timeout: 8000 });
    await adminPage.locator('th:has-text("Status")').waitFor({ state: "visible", timeout: 8000 });

    console.log("   ✅ PASS: Real header names [Employee ID, Name, Email, Department, Salary, Status] rendered in Admin UI!");

    // Verify Live Data Rows are displayed!
    await adminPage.locator('td:has-text("EMP001")').first().waitFor({ state: "visible", timeout: 8000 });
    await adminPage.locator('td:has-text("Engineering")').first().waitFor({ state: "visible", timeout: 8000 });
    console.log("   ✅ PASS: Real worksheet data rows rendered in Live Preview matrix!");

    // Test "Preview as Employee"
    const empSelect = adminPage.locator('[data-testid="preview-employee-select"]');
    await empSelect.waitFor({ state: "visible", timeout: 8000 });
    await empSelect.selectOption(createdUserId);
    await adminPage.waitForTimeout(1000);

    await adminPage.locator('td:has-text("[Hidden by Policy]")').first().waitFor({ state: "visible", timeout: 8000 });
    console.log("   ✅ PASS: 'Preview as Employee' correctly simulates server-side [Hidden by Policy] for Salary!");

    await adminContext.close();

    // --------------------------------------------------------------------------
    // 5. Test Real Employee (Rahul) Browser Session & Server Data Stripping
    // --------------------------------------------------------------------------
    console.log("5. Testing Real Employee (Rahul) Browser Experience & Zero Data Leak...");

    const empContext = await browser.newContext();
    const empPage = await empContext.newPage();

    // Login as Rahul
    await empPage.goto(`${BASE_URL}/login`);
    await empPage.fill('input[placeholder="Enter your login ID"]', empUsername);
    await empPage.fill('input[placeholder="Enter your password"]', empPassword);
    await empPage.click('button[type="submit"]');

    // Wait for login redirect to complete
    await empPage.waitForURL(url => !url.pathname.includes("/login"), { timeout: 15000 });
    await empPage.waitForLoadState("networkidle");

    // Fetch the workbook payload directly via authenticated employee browser session
    const reconstructedWorkbookData = await empPage.evaluate(async (wbId) => {
      const res = await fetch(`/api/persistence/workbooks/${wbId}`);
      return await res.json();
    }, createdWbId);

    // Verify Server-Side Payload Security
    if (!reconstructedWorkbookData || !reconstructedWorkbookData.data) {
      throw new Error("Failed to capture workbook API response for employee");
    }

    const sheets = reconstructedWorkbookData.data.reconstructedData?.sheets || {};
    const sheetData = sheets["sheet_emp_list"] || Object.values(sheets)[0] || {};
    const cells = (sheetData as any).cellData || {};

    // 1. Employee ID (Col 0) -> Visible
    const col0Val = cells["1"]?.["0"]?.v;
    if (col0Val !== "EMP001") throw new Error("Expected Employee ID to be visible, got: " + col0Val);

    // 2. Name (Col 1) -> Visible
    const col1Val = cells["1"]?.["1"]?.v;
    if (col1Val !== "Rahul Sharma") throw new Error("Expected Name to be visible, got: " + col1Val);

    // 3. Email (Col 2) -> Visible
    const col2Val = cells["1"]?.["2"]?.v;
    if (col2Val !== "rahul@company.com") throw new Error("Expected Email to be visible, got: " + col2Val);

    // 4. Department (Col 3) -> Visible
    const col3Val = cells["1"]?.["3"]?.v;
    if (col3Val !== "Engineering") throw new Error("Expected Department to be visible, got: " + col3Val);

    // 5. Salary (Col 4) -> HIDDEN (MUST BE COMPLETELY OMITTED)
    const col4Cell = cells["1"]?.["4"];
    if (col4Cell && col4Cell.v !== undefined) {
      throw new Error("SECURITY BREACH: Salary data was sent to employee browser! Value: " + col4Cell.v);
    }
    console.log("   ✅ PASS: Zero sensitive Salary data was sent to employee browser (Column 4 stripped on server)");

    // 6. Status (Col 5) -> Visible
    const col5Val = cells["1"]?.["5"]?.v;
    if (col5Val !== "Active") throw new Error("Expected Status to be visible, got: " + col5Val);

    console.log("   ✅ PASS: All visible columns [Employee ID, Name, Email, Department, Status] received correctly.");

    // --------------------------------------------------------------------------
    // 6. Test Authoritative Mutation Permission Enforcement
    // --------------------------------------------------------------------------
    console.log("6. Testing Server Cell Mutation Enforcement...");

    // Can Rahul edit Department (Col 3)? -> YES
    const canEditDept = await canEditCell(createdUserId, createdWsId, createdWbId, createdSheetId, 1, 3);
    if (!canEditDept) throw new Error("Rahul should be allowed to edit Department (Col 3)");
    console.log("   ✅ PASS: Edit on Department (Col 3) is ALLOWED");

    // Can Rahul edit Status (Col 5)? -> YES
    const canEditStatus = await canEditCell(createdUserId, createdWsId, createdWbId, createdSheetId, 1, 5);
    if (!canEditStatus) throw new Error("Rahul should be allowed to edit Status (Col 5)");
    console.log("   ✅ PASS: Edit on Status (Col 5) is ALLOWED");

    // Can Rahul edit Name (Col 1)? -> NO (VIEW only)
    const canEditName = await canEditCell(createdUserId, createdWsId, createdWbId, createdSheetId, 1, 1);
    if (canEditName) throw new Error("Rahul should NOT be allowed to edit Name (Col 1)");
    console.log("   ✅ PASS: Edit on Name (Col 1) is DENIED (Read-only)");

    // Can Rahul edit Employee ID (Col 0)? -> NO (VIEW only)
    const canEditId = await canEditCell(createdUserId, createdWsId, createdWbId, createdSheetId, 1, 0);
    if (canEditId) throw new Error("Rahul should NOT be allowed to edit Employee ID (Col 0)");
    console.log("   ✅ PASS: Edit on Employee ID (Col 0) is DENIED (Read-only)");

    // Can Rahul edit Salary (Col 4)? -> NO (HIDDEN)
    const canEditSalary = await canEditCell(createdUserId, createdWsId, createdWbId, createdSheetId, 1, 4);
    if (canEditSalary) throw new Error("Rahul should NOT be allowed to edit Salary (Col 4)");
    console.log("   ✅ PASS: Edit on Salary (Col 4) is DENIED (Hidden)");

    await empContext.close();

    console.log("================================================================================");
    console.log("ALL ACCEPTANCE CRITERIA VERIFIED AND PASSED WITH 100% SUCCESS!");
    console.log("================================================================================");

  } catch (err: any) {
    console.error("❌ ACCEPTANCE TEST FAILED:", err.message || err);
    process.exit(1);
  } finally {
    // Cleanup DB test fixtures
    try {
      if (createdWsId) await prisma.workspace.delete({ where: { id: createdWsId } });
      if (createdUserId) await prisma.user.delete({ where: { id: createdUserId } });
      if (createdRoleId) await prisma.role.delete({ where: { id: createdRoleId } });
      if (createdWbId) await prisma.workbook.delete({ where: { id: createdWbId } });
      console.log("Cleaned up acceptance test fixtures in PostgreSQL.");
    } catch (e) {}

    await browser.close();
  }
}

runAcceptanceTest().catch(console.error);
