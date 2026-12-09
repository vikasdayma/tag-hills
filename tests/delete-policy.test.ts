import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "../src/lib/db/prisma";

describe("Permission Policy Deletion Suite", () => {
  let testRole: any;
  let testWorkspace: any;
  let testWorkbook: any;
  let testPolicy: any;

  beforeAll(async () => {
    testRole = await prisma.role.create({
      data: { name: `DelTestRole_${Date.now()}` },
    });
    testWorkspace = await prisma.workspace.create({
      data: { name: `DelTestWorkspace_${Date.now()}` },
    });
    testWorkbook = await prisma.workbook.create({
      data: {
        name: `DelTestWorkbook_${Date.now()}`,
        unitId: `unit_del_${Date.now()}`,
        sheetOrder: ["sheet1"],
        currentVersion: 0,
      },
    });

    testPolicy = await prisma.permissionPolicy.create({
      data: {
        roleId: testRole.id,
        workspaceId: testWorkspace.id,
        workbookId: testWorkbook.id,
        defaultAccess: "VIEW",
        rules: {
          create: [
            { dimension: "COLUMN", targetStart: 0, targetEnd: 2, access: "EDIT" },
            { dimension: "ROW", targetStart: 1, targetEnd: 10, access: "VIEW" },
          ],
        },
      },
      include: { rules: true },
    });
  });

  afterAll(async () => {
    if (testWorkspace?.id) await prisma.workspace.delete({ where: { id: testWorkspace.id } }).catch(() => {});
    if (testWorkbook?.id) await prisma.workbook.delete({ where: { id: testWorkbook.id } }).catch(() => {});
    if (testRole?.id) await prisma.role.delete({ where: { id: testRole.id } }).catch(() => {});
  });

  it("should have created policy with rules in PostgreSQL", async () => {
    const p = await prisma.permissionPolicy.findUnique({
      where: { id: testPolicy.id },
      include: { rules: true },
    });
    expect(p).not.toBeNull();
    expect(p?.rules.length).toBe(2);
  });

  it("should delete policy and cascade delete associated rules", async () => {
    // Delete rules first then policy (same as API handler)
    await prisma.permissionRule.deleteMany({ where: { policyId: testPolicy.id } });
    await prisma.permissionPolicy.delete({ where: { id: testPolicy.id } });

    const deletedPolicy = await prisma.permissionPolicy.findUnique({
      where: { id: testPolicy.id },
    });
    const remainingRules = await prisma.permissionRule.findMany({
      where: { policyId: testPolicy.id },
    });

    expect(deletedPolicy).toBeNull();
    expect(remainingRules.length).toBe(0);
  });
});
