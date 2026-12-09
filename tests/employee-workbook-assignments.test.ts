import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "../src/lib/db/prisma";
import { canAccessWorkbook, getAccessibleWorkspaces } from "../src/lib/permissions/engine";

describe("Direct Employee-to-Workbook Assignment Suite", () => {
  let role: any;
  let emp1: any;
  let emp2: any;
  let emp3: any;
  let workspace: any;
  let wbA: any;
  let wbB: any;
  let wbC: any;

  beforeAll(async () => {
    const ts = Date.now();

    // 1. Create Accountant Role
    role = await prisma.role.create({
      data: { name: `Accountant_${ts}` },
    });

    // 2. Create 3 Employee Users under same Accountant Role
    emp1 = await prisma.user.create({
      data: { username: `emp1_${ts}`, name: "Accountant 1", passwordHash: "h", systemRole: "EMPLOYEE" },
    });
    emp2 = await prisma.user.create({
      data: { username: `emp2_${ts}`, name: "Accountant 2", passwordHash: "h", systemRole: "EMPLOYEE" },
    });
    emp3 = await prisma.user.create({
      data: { username: `emp3_${ts}`, name: "Accountant 3", passwordHash: "h", systemRole: "EMPLOYEE" },
    });

    await prisma.userRole.createMany({
      data: [
        { userId: emp1.id, roleId: role.id },
        { userId: emp2.id, roleId: role.id },
        { userId: emp3.id, roleId: role.id },
      ],
    });

    // 3. Create Workspace "Testing" with membership for Accountant Role
    workspace = await prisma.workspace.create({
      data: { name: `Testing Workspace ${ts}` },
    });

    await prisma.workspaceMembership.create({
      data: { workspaceId: workspace.id, roleId: role.id },
    });

    // 4. Create 3 Workbooks in Workspace
    wbA = await prisma.workbook.create({
      data: {
        name: `Workbook A ${ts}`,
        unitId: `unit_a_${ts}`,
        sheetOrder: ["s1"],
        currentVersion: 0,
        worksheets: { create: [{ sheetId: "s1", name: "Sheet1", position: 1 }] },
      },
    });

    wbB = await prisma.workbook.create({
      data: {
        name: `Workbook B ${ts}`,
        unitId: `unit_b_${ts}`,
        sheetOrder: ["s1"],
        currentVersion: 0,
        worksheets: { create: [{ sheetId: "s1", name: "Sheet1", position: 1 }] },
      },
    });

    wbC = await prisma.workbook.create({
      data: {
        name: `Workbook C ${ts}`,
        unitId: `unit_c_${ts}`,
        sheetOrder: ["s1"],
        currentVersion: 0,
        worksheets: { create: [{ sheetId: "s1", name: "Sheet1", position: 1 }] },
      },
    });

    await prisma.workspaceWorkbook.createMany({
      data: [
        { workspaceId: workspace.id, workbookId: wbA.id, position: 1 },
        { workspaceId: workspace.id, workbookId: wbB.id, position: 2 },
        { workspaceId: workspace.id, workbookId: wbC.id, position: 3 },
      ],
    });

    // 5. Configure Direct Employee Assignments:
    // Emp 1 -> Workbook A ONLY
    await prisma.userWorkbookAssignment.create({
      data: { userId: emp1.id, workspaceId: workspace.id, workbookId: wbA.id },
    });

    // Emp 2 -> Workbook B ONLY
    await prisma.userWorkbookAssignment.create({
      data: { userId: emp2.id, workspaceId: workspace.id, workbookId: wbB.id },
    });

    // Emp 3 -> No specific assignments (Full Workspace Access to A, B, and C)
  });

  afterAll(async () => {
    if (workspace?.id) await prisma.workspace.delete({ where: { id: workspace.id } }).catch(() => {});
    if (wbA?.id) await prisma.workbook.delete({ where: { id: wbA.id } }).catch(() => {});
    if (wbB?.id) await prisma.workbook.delete({ where: { id: wbB.id } }).catch(() => {});
    if (wbC?.id) await prisma.workbook.delete({ where: { id: wbC.id } }).catch(() => {});
    if (role?.id) await prisma.role.delete({ where: { id: role.id } }).catch(() => {});
    if (emp1?.id) await prisma.user.delete({ where: { id: emp1.id } }).catch(() => {});
    if (emp2?.id) await prisma.user.delete({ where: { id: emp2.id } }).catch(() => {});
    if (emp3?.id) await prisma.user.delete({ where: { id: emp3.id } }).catch(() => {});
  });

  it("Emp 1 can access Workbook A, but NOT Workbook B or C", async () => {
    expect(await canAccessWorkbook(emp1.id, wbA.id)).toBe(true);
    expect(await canAccessWorkbook(emp1.id, wbB.id)).toBe(false);
    expect(await canAccessWorkbook(emp1.id, wbC.id)).toBe(false);

    const emp1Workspaces = await getAccessibleWorkspaces(emp1.id);
    const assignedWorkbooks = emp1Workspaces.filter(w => w.workspaceId === workspace.id);
    expect(assignedWorkbooks.length).toBe(1);
    expect(assignedWorkbooks[0].workbookId).toBe(wbA.id);
  });

  it("Emp 2 can access Workbook B, but NOT Workbook A or C", async () => {
    expect(await canAccessWorkbook(emp2.id, wbA.id)).toBe(false);
    expect(await canAccessWorkbook(emp2.id, wbB.id)).toBe(true);
    expect(await canAccessWorkbook(emp2.id, wbC.id)).toBe(false);

    const emp2Workspaces = await getAccessibleWorkspaces(emp2.id);
    const assignedWorkbooks = emp2Workspaces.filter(w => w.workspaceId === workspace.id);
    expect(assignedWorkbooks.length).toBe(1);
    expect(assignedWorkbooks[0].workbookId).toBe(wbB.id);
  });

  it("Emp 3 has full workspace access (all 3 workbooks A, B, and C)", async () => {
    expect(await canAccessWorkbook(emp3.id, wbA.id)).toBe(true);
    expect(await canAccessWorkbook(emp3.id, wbB.id)).toBe(true);
    expect(await canAccessWorkbook(emp3.id, wbC.id)).toBe(true);

    const emp3Workspaces = await getAccessibleWorkspaces(emp3.id);
    const assignedWorkbooks = emp3Workspaces.filter(w => w.workspaceId === workspace.id);
    expect(assignedWorkbooks.length).toBe(3);
  });
});
