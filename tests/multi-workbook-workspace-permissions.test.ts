import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "../src/lib/db/prisma";
import { canAccessWorkbook, getAccessibleWorkspaces } from "../src/lib/permissions/engine";

describe("Multi-Workbook Workspace Role Isolation Suite", () => {
  let accountantRole: any;
  let accountantUser: any;
  let workspace: any;
  let wbInvoices: any;
  let wbSalaries: any;

  beforeAll(async () => {
    const ts = Date.now();

    // 1. Create Accountant Role & User
    accountantRole = await prisma.role.create({
      data: { name: `Accountant_${ts}`, description: "Accountant Role" },
    });

    accountantUser = await prisma.user.create({
      data: {
        username: `accountant_${ts}`,
        name: "Test Accountant",
        passwordHash: "hash",
        systemRole: "EMPLOYEE",
      },
    });

    await prisma.userRole.create({
      data: { userId: accountantUser.id, roleId: accountantRole.id },
    });

    // 2. Create Workspace
    workspace = await prisma.workspace.create({
      data: { name: `Finance Workspace ${ts}` },
    });

    await prisma.workspaceMembership.create({
      data: { workspaceId: workspace.id, roleId: accountantRole.id },
    });

    // 3. Create Workbook 1: Invoices Ledger
    wbInvoices = await prisma.workbook.create({
      data: {
        name: `Invoices Ledger ${ts}`,
        unitId: `unit_inv_${ts}`,
        sheetOrder: ["sheet-inv-1"],
        currentVersion: 0,
        worksheets: {
          create: [{ sheetId: "sheet-inv-1", name: "Invoices 2026", position: 1 }],
        },
      },
    });

    // 4. Create Workbook 2: Executive Salaries
    wbSalaries = await prisma.workbook.create({
      data: {
        name: `Executive Salaries ${ts}`,
        unitId: `unit_sal_${ts}`,
        sheetOrder: ["sheet-sal-1"],
        currentVersion: 0,
        worksheets: {
          create: [{ sheetId: "sheet-sal-1", name: "Salaries 2026", position: 1 }],
        },
      },
    });

    await prisma.workspaceWorkbook.createMany({
      data: [
        { workspaceId: workspace.id, workbookId: wbInvoices.id, position: 1 },
        { workspaceId: workspace.id, workbookId: wbSalaries.id, position: 2 },
      ],
    });

    // 5. Configure Policies for Accountant:
    // Invoices Ledger -> Entire Workbook ALLOWED (VIEW)
    await prisma.permissionPolicy.create({
      data: {
        roleId: accountantRole.id,
        workspaceId: workspace.id,
        workbookId: wbInvoices.id,
        worksheetId: null,
        defaultAccess: "VIEW",
      },
    });

    // Executive Salaries -> Entire Workbook BLOCKED (HIDDEN)
    await prisma.permissionPolicy.create({
      data: {
        roleId: accountantRole.id,
        workspaceId: workspace.id,
        workbookId: wbSalaries.id,
        worksheetId: null,
        defaultAccess: "HIDDEN",
      },
    });
  });

  afterAll(async () => {
    if (workspace?.id) await prisma.workspace.delete({ where: { id: workspace.id } }).catch(() => {});
    if (wbInvoices?.id) await prisma.workbook.delete({ where: { id: wbInvoices.id } }).catch(() => {});
    if (wbSalaries?.id) await prisma.workbook.delete({ where: { id: wbSalaries.id } }).catch(() => {});
    if (accountantRole?.id) await prisma.role.delete({ where: { id: accountantRole.id } }).catch(() => {});
    if (accountantUser?.id) await prisma.user.delete({ where: { id: accountantUser.id } }).catch(() => {});
  });

  it("should allow Accountant access to Invoices Ledger", async () => {
    const hasAccess = await canAccessWorkbook(accountantUser.id, wbInvoices.id);
    expect(hasAccess).toBe(true);
  });

  it("should deny Accountant access to Executive Salaries (HIDDEN policy)", async () => {
    const hasAccess = await canAccessWorkbook(accountantUser.id, wbSalaries.id);
    expect(hasAccess).toBe(false);
  });

  it("should list only Invoices Ledger and omit Executive Salaries in getAccessibleWorkspaces", async () => {
    const accessible = await getAccessibleWorkspaces(accountantUser.id);
    const financeWs = accessible.find(w => w.workspaceId === workspace.id && w.workbookId === wbInvoices.id);
    const hiddenSalaries = accessible.find(w => w.workspaceId === workspace.id && w.workbookId === wbSalaries.id);

    expect(financeWs).toBeDefined();
    expect(financeWs?.workbookName).toContain("Invoices Ledger");
    expect(hiddenSalaries).toBeUndefined();
  });
});
