import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "../src/lib/db/prisma";
import { hashPassword, verifyPassword, generateTempPassword } from "../src/lib/auth/password";
import { signSession, verifySession } from "../src/lib/auth/session";
import { bootstrapAdmin } from "../src/lib/auth/bootstrap";
import {
  getAccessibleWorkspaces,
  getEffectivePermissions,
  resolveCell,
  filterWorkbookData,
  canAccessWorkbook,
  canEditCell,
} from "../src/lib/permissions/engine";
import { logAudit } from "../src/lib/audit/logger";

describe("Spreadsheet Access Control & Admin System Test Suite (Full Matrix)", { timeout: 30000 }, () => {
  let adminUser: any;
  let testEmployee1: any;
  let testEmployee2: any;
  let testRoleViewer: any;
  let testRoleEditor: any;
  let testWorkspaceA: any;
  let testWorkspaceB: any;
  let testWorkbookA: any;
  let testWorkbookB: any;
  let testWorksheetA1: any;
  let testWorksheetA2: any;

  beforeAll(async () => {
    // 0. Pre-test cleanup of any leftover fixtures from previous runs
    try {
      await prisma.workbook.deleteMany({
        where: { unitId: { in: ["wb_test_unit_a", "wb_test_unit_b"] } },
      });
      await prisma.workspace.deleteMany({
        where: { name: { in: ["Test Access Control Workspace A", "Test Access Control Workspace B"] } },
      });
      await prisma.user.deleteMany({
        where: { username: { in: ["test_emp_viewer", "test_emp_editor"] } },
      });
      await prisma.role.deleteMany({
        where: { name: { in: ["Test Role Viewer", "Test Role Editor"] } },
      });
    } catch {}

    // 1. Bootstrap Admin
    await bootstrapAdmin();
    adminUser = await prisma.user.findFirst({
      where: { systemRole: "ADMIN", username: process.env.ADMIN_USERNAME || "admin" },
    });
    if (!adminUser) {
      adminUser = await prisma.user.findFirst({ where: { systemRole: "ADMIN" } });
    }
  });

  test("1. Admin Bootstrap & JWT Session Token Integrity", async () => {
    expect(adminUser).toBeDefined();
    expect(adminUser.systemRole).toBe("ADMIN");

    const token = await signSession({
      sub: adminUser.id,
      username: adminUser.username,
      name: adminUser.name,
      systemRole: "ADMIN",
    });

    expect(token).toBeDefined();
    const payload = await verifySession(token);
    expect(payload).not.toBeNull();
    expect(payload?.sub).toBe(adminUser.id);
    expect(payload?.systemRole).toBe("ADMIN");
  });

  test("2. Invalid & Tampered Token Rejection", async () => {
    const invalidPayload = await verifySession("invalid.jwt.token");
    expect(invalidPayload).toBeNull();

    const tamperedPayload = await verifySession("eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.fake_sig");
    expect(tamperedPayload).toBeNull();
  });

  test("3. Password Hashing, Verification & Temp Password Generation", async () => {
    const rawPw = "SecretPassword123!";
    const hashed = await hashPassword(rawPw);
    expect(hashed).not.toBe(rawPw);
    expect(await verifyPassword(rawPw, hashed)).toBe(true);
    expect(await verifyPassword("WrongPassword", hashed)).toBe(false);

    const tempPw = generateTempPassword(14);
    expect(tempPw.length).toBe(14);
    expect(typeof tempPw).toBe("string");
  });

  test("4. Employee & Role Creation with Relations", async () => {
    // Cleanup previous test fixtures if any
    await prisma.user.deleteMany({
      where: { username: { in: ["test_emp_sales", "test_emp_finance"] } },
    });
    await prisma.role.deleteMany({
      where: { name: { in: ["Test Sales Viewer", "Test Sales Editor"] } },
    });
    await prisma.workspace.deleteMany({
      where: { name: { in: ["Test Access Control Workspace A", "Test Access Control Workspace B"] } },
    });

    // Create Roles
    testRoleViewer = await prisma.role.create({
      data: { name: "Test Sales Viewer", description: "View only role" },
    });
    testRoleEditor = await prisma.role.create({
      data: { name: "Test Sales Editor", description: "Edit role" },
    });

    // Create Employees
    const pwHash1 = await hashPassword("EmpPass123!");
    testEmployee1 = await prisma.user.create({
      data: {
        name: "Test Sales Rep",
        username: "test_emp_sales",
        employeeId: "EMP-TEST-001",
        passwordHash: pwHash1,
        systemRole: "EMPLOYEE",
        userRoles: { create: [{ roleId: testRoleViewer.id }] },
      },
    });

    const pwHash2 = await hashPassword("FinancePass123!");
    testEmployee2 = await prisma.user.create({
      data: {
        name: "Test Sales Lead",
        username: "test_emp_finance",
        employeeId: "EMP-TEST-002",
        passwordHash: pwHash2,
        systemRole: "EMPLOYEE",
        userRoles: {
          create: [{ roleId: testRoleViewer.id }, { roleId: testRoleEditor.id }],
        },
      },
    });

    expect(testEmployee1.id).toBeDefined();
    expect(testEmployee2.id).toBeDefined();
  });

  test("5. Multi-Workspace Isolation & Workbook Assignment", async () => {
    // Create Workspace A & Workspace B
    testWorkspaceA = await prisma.workspace.create({
      data: { name: "Test Access Control Workspace A" },
    });
    testWorkspaceB = await prisma.workspace.create({
      data: { name: "Test Access Control Workspace B" },
    });

    // Create Workbook A
    testWorkbookA = await prisma.workbook.create({
      data: {
        unitId: "wb_test_unit_a",
        name: "Sales Master Book A",
        sheetOrder: ["sheet-q1", "sheet-q2"],
        styles: {},
        worksheets: {
          create: [
            {
              sheetId: "sheet-q1",
              name: "Q1 Sales",
              position: 0,
              rowCount: 100,
              columnCount: 10,
              cellData: {
                "0": {
                  "0": { v: "Customer" },
                  "1": { v: "Deal Value" },
                  "2": { v: "Margin %" },
                  "3": { v: "Confidential Notes" },
                },
                "1": {
                  "0": { v: "Acme Corp" },
                  "1": { v: 50000 },
                  "2": { v: 0.35 },
                  "3": { v: "CEO secret deal", f: "=MARGIN_CALC()" },
                },
                "2": {
                  "0": { v: "Beta LLC" },
                  "1": { v: 25000 },
                  "2": { v: 0.2 },
                  "3": { v: "Price match agreement" },
                },
              },
            },
            {
              sheetId: "sheet-q2",
              name: "Q2 Forecast",
              position: 1,
              rowCount: 100,
              columnCount: 10,
              cellData: {
                "0": { "0": { v: "Target" } },
                "1": { "0": { v: 100000 } },
              },
            },
          ],
        },
      },
    });

    // Create Workbook B
    testWorkbookB = await prisma.workbook.create({
      data: {
        unitId: "wb_test_unit_b",
        name: "Private Executive Book B",
        sheetOrder: ["sheet-exec"],
        styles: {},
        worksheets: {
          create: [
            {
              sheetId: "sheet-exec",
              name: "Executive Compensation",
              position: 0,
              rowCount: 50,
              columnCount: 5,
              cellData: {
                "0": { "0": { v: "Salary" } },
                "1": { "0": { v: 500000 } },
              },
            },
          ],
        },
      },
    });

    const sheetsA = await prisma.worksheet.findMany({
      where: { workbookId: testWorkbookA.id },
      orderBy: { position: "asc" },
    });
    testWorksheetA1 = sheetsA[0];
    testWorksheetA2 = sheetsA[1];

    // Assign Workbook A to Workspace A, Workbook B to Workspace B
    await prisma.workspaceWorkbook.create({
      data: { workspaceId: testWorkspaceA.id, workbookId: testWorkbookA.id },
    });
    await prisma.workspaceWorkbook.create({
      data: { workspaceId: testWorkspaceB.id, workbookId: testWorkbookB.id },
    });

    // Grant testRoleViewer access to Workspace A ONLY
    await prisma.workspaceMembership.create({
      data: { roleId: testRoleViewer.id, workspaceId: testWorkspaceA.id },
    });

    // Check accessible workspaces for Employee 1 (should see Workspace A, NOT Workspace B)
    const accessibleA = await getAccessibleWorkspaces(testEmployee1.id);
    expect(accessibleA.some(w => w.workspaceId === testWorkspaceA.id)).toBe(true);
    expect(accessibleA.some(w => w.workspaceId === testWorkspaceB.id)).toBe(false);

    // canAccessWorkbook check
    expect(await canAccessWorkbook(testEmployee1.id, testWorkbookA.id)).toBe(true);
    expect(await canAccessWorkbook(testEmployee1.id, testWorkbookB.id)).toBe(false);
  });

  test("6. Hierarchical Precedence: CELL > ROW > COLUMN > Worksheet Default", async () => {
    // Policy for testRoleViewer on Workspace A, Worksheet A1:
    // Default Access: VIEW
    // Column 3 (Confidential Notes): HIDDEN
    // Row 2: EDIT
    // Cell (1, 1): EDIT (exception)
    await prisma.permissionPolicy.create({
      data: {
        roleId: testRoleViewer.id,
        workspaceId: testWorkspaceA.id,
        workbookId: testWorkbookA.id,
        worksheetId: testWorksheetA1.id,
        defaultAccess: "VIEW",
        rules: {
          create: [
            {
              dimension: "COLUMN",
              targetStart: 3,
              targetEnd: 3,
              access: "HIDDEN",
              notes: "Hide confidential notes",
            },
            {
              dimension: "ROW",
              targetStart: 2,
              targetEnd: 2,
              access: "EDIT",
              notes: "Row 2 editable",
            },
            {
              dimension: "CELL",
              targetStart: 1,
              targetEnd: 1,
              access: "EDIT",
              notes: "Cell (1,1) exception",
            },
          ],
        },
      },
    });

    const perms = await getEffectivePermissions(
      testEmployee1.id,
      testWorkspaceA.id,
      testWorkbookA.id,
      testWorksheetA1.id
    );

    expect(perms).not.toBeNull();
    if (!perms) return;

    // Test Cell (0, 0) -> Sheet default => VIEW
    expect(resolveCell(perms, 0, 0)).toBe("VIEW");

    // Test Cell (1, 0) -> Column 0 default => VIEW
    expect(resolveCell(perms, 1, 0)).toBe("VIEW");

    // Test Cell (1, 1) -> CELL rule exception => EDIT
    expect(resolveCell(perms, 1, 1)).toBe("EDIT");

    // Test Cell (1, 3) -> Column 3 rule => HIDDEN
    expect(resolveCell(perms, 1, 3)).toBe("HIDDEN");

    // Test Cell (2, 0) -> Row 2 rule => EDIT
    expect(resolveCell(perms, 2, 0)).toBe("EDIT");

    // Test Cell (2, 3) -> Row 2 is EDIT, but Col 3 is HIDDEN. Most restrictive => HIDDEN
    expect(resolveCell(perms, 2, 3)).toBe("HIDDEN");
  });

  test("7. Multiple Roles — Most Restrictive Wins (HIDDEN > VIEW > EDIT)", async () => {
    // Grant Workspace A membership to testRoleEditor as well
    await prisma.workspaceMembership.create({
      data: { roleId: testRoleEditor.id, workspaceId: testWorkspaceA.id },
    });

    // Create an editor policy that grants Col 3 EDIT
    await prisma.permissionPolicy.create({
      data: {
        roleId: testRoleEditor.id,
        workspaceId: testWorkspaceA.id,
        workbookId: testWorkbookA.id,
        worksheetId: testWorksheetA1.id,
        defaultAccess: "EDIT",
        rules: {
          create: [
            {
              dimension: "COLUMN",
              targetStart: 3,
              targetEnd: 3,
              access: "EDIT",
            },
          ],
        },
      },
    });

    const perms2 = await getEffectivePermissions(
      testEmployee2.id,
      testWorkspaceA.id,
      testWorkbookA.id,
      testWorksheetA1.id
    );

    expect(perms2).not.toBeNull();
    if (!perms2) return;

    // Col 3 from Viewer is HIDDEN, from Editor is EDIT.
    // Most restrictive rule: HIDDEN wins!
    expect(resolveCell(perms2, 0, 3)).toBe("HIDDEN");
    expect(resolveCell(perms2, 1, 3)).toBe("HIDDEN");
  });

  test("8. Server-Side Data Filtering (Security Rule: HIDDEN cells never sent to browser)", async () => {
    const rawWorkbookData = {
      id: testWorkbookA.unitId,
      sheets: {
        "sheet-q1": {
          id: "sheet-q1",
          name: "Q1 Sales",
          cellData: {
            "0": {
              "0": { v: "Customer" },
              "1": { v: "Deal Value" },
              "2": { v: "Margin %" },
              "3": { v: "Confidential Notes" },
            },
            "1": {
              "0": { v: "Acme Corp" },
              "1": { v: 50000 },
              "2": { v: 0.35 },
              "3": { v: "CEO secret deal", f: "=MARGIN_CALC()" },
            },
          },
        },
      },
    };

    const filtered = await filterWorkbookData(
      testEmployee1.id,
      testWorkspaceA.id,
      testWorkbookA.id,
      rawWorkbookData
    );

    // Visible cells must be present
    expect(filtered.sheets["sheet-q1"].cellData["0"]["0"].v).toBe("Customer");
    expect(filtered.sheets["sheet-q1"].cellData["1"]["0"].v).toBe("Acme Corp");
    expect(filtered.sheets["sheet-q1"].cellData["1"]["1"].v).toBe(50000);

    // HIDDEN cells (Col 3) MUST have value and formula stripped completely!
    const hiddenHeader = filtered.sheets["sheet-q1"].cellData["0"]["3"];
    expect(hiddenHeader.v).toBeUndefined();

    const hiddenSecretCell = filtered.sheets["sheet-q1"].cellData["1"]["3"];
    expect(hiddenSecretCell.v).toBeUndefined();
    expect(hiddenSecretCell.f).toBeUndefined();
  });

  test("9. Server-Side Edit Authorization (canEditCell check)", async () => {
    // Employee 1 on Worksheet A1:
    // (1, 1) has CELL rule EDIT -> allowed
    const canEdit11 = await canEditCell(
      testEmployee1.id,
      testWorkspaceA.id,
      testWorkbookA.id,
      testWorksheetA1.id,
      1,
      1
    );
    expect(canEdit11).toBe(true);

    // (0, 0) is VIEW -> denied
    const canEdit00 = await canEditCell(
      testEmployee1.id,
      testWorkspaceA.id,
      testWorkbookA.id,
      testWorksheetA1.id,
      0,
      0
    );
    expect(canEdit00).toBe(false);

    // (1, 3) is HIDDEN -> denied
    const canEdit13 = await canEditCell(
      testEmployee1.id,
      testWorkspaceA.id,
      testWorkbookA.id,
      testWorksheetA1.id,
      1,
      3
    );
    expect(canEdit13).toBe(false);

    // Admin can edit any cell
    const adminCanEdit = await canEditCell(
      adminUser.id,
      testWorkspaceA.id,
      testWorkbookA.id,
      testWorksheetA1.id,
      1,
      3
    );
    expect(adminCanEdit).toBe(true);
  });

  test("10. Audit Logging Verification", async () => {
    await logAudit({
      actorId: adminUser.id,
      actorName: adminUser.username,
      action: "PERMISSION_TEST_RUN",
      targetType: "TEST",
      targetDescription: "Automated test audit log entry",
      metadata: { testId: "test_10" },
    });

    const recentLogs = await prisma.auditLog.findMany({
      where: { action: "PERMISSION_TEST_RUN" },
      orderBy: { createdAt: "desc" },
      take: 1,
    });

    expect(recentLogs.length).toBe(1);
    expect(recentLogs[0].actorName).toBe(adminUser.username);
    expect(recentLogs[0].targetType).toBe("TEST");
  });

  afterAll(async () => {
    // Cleanup test fixtures
    try {
      if (testWorkspaceA?.id) await prisma.workspace.delete({ where: { id: testWorkspaceA.id } });
      if (testWorkspaceB?.id) await prisma.workspace.delete({ where: { id: testWorkspaceB.id } });
      if (testWorkbookA?.id) await prisma.workbook.delete({ where: { id: testWorkbookA.id } });
      if (testWorkbookB?.id) await prisma.workbook.delete({ where: { id: testWorkbookB.id } });
      if (testEmployee1?.id) await prisma.user.delete({ where: { id: testEmployee1.id } });
      if (testEmployee2?.id) await prisma.user.delete({ where: { id: testEmployee2.id } });
      if (testRoleViewer?.id) await prisma.role.delete({ where: { id: testRoleViewer.id } });
      if (testRoleEditor?.id) await prisma.role.delete({ where: { id: testRoleEditor.id } });
    } catch (e) {
      // ignore cleanup errors
    }
  });
});
