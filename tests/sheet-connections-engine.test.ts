import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "../src/lib/db/prisma";
import { connectionService } from "../src/lib/connections/connection.service";
import { workbookPersistenceService } from "../src/lib/persistence/services/workbook-persistence.service";

describe("Sheet Connections Engine Master Suite", () => {
  let sourceWb: any;
  let targetWb: any;
  const ts = Date.now();

  beforeAll(async () => {
    // 1. Create Source Workbook with Employee Roster:
    // Row 0: ID (Col 0), Name (Col 1), Department (Col 2), Salary (Col 3)
    // Row 1: EMP-101, Alice, Engineering, 120000
    // Row 2: EMP-102, Bob, Marketing, 95000
    sourceWb = await prisma.workbook.create({
      data: {
        name: `Source Master Roster ${ts}`,
        unitId: `unit_src_${ts}`,
        sheetOrder: ["s_master"],
        currentVersion: 1,
        worksheets: {
          create: [{
            sheetId: "s_master",
            name: "Employees",
            position: 1,
            cellData: {
              0: { 0: { v: "ID" }, 1: { v: "Name" }, 2: { v: "Department" }, 3: { v: "Salary" } },
              1: { 0: { v: "EMP-101" }, 1: { v: "Alice" }, 2: { v: "Engineering" }, 3: { v: 120000 } },
              2: { 0: { v: "EMP-102" }, 1: { v: "Bob" }, 2: { v: "Marketing" }, 3: { v: 95000 } },
            },
          }],
        },
      },
    });

    await prisma.workbookSnapshot.create({
      data: {
        workbookId: sourceWb.id,
        versionNumber: 1,
        sizeBytes: 100,
        checksum: "sum_src",
        snapshotData: {
          id: sourceWb.unitId,
          sheetOrder: ["s_master"],
          sheets: {
            s_master: {
              id: "s_master",
              name: "Employees",
              cellData: {
                0: { 0: { v: "ID" }, 1: { v: "Name" }, 2: { v: "Department" }, 3: { v: "Salary" } },
                1: { 0: { v: "EMP-101" }, 1: { v: "Alice" }, 2: { v: "Engineering" }, 3: { v: 120000 } },
                2: { 0: { v: "EMP-102" }, 1: { v: "Bob" }, 2: { v: "Marketing" }, 3: { v: 95000 } },
              },
            },
          },
        },
      },
    });

    // 2. Create Target Workbook with Payroll / Department Tracker:
    // Row 0: Employee ID (Col 0), Employee Name (Col 1), Linked Department (Col 2)
    // Row 1: EMP-102 (Bob), Empty Name, Empty Dept
    // Row 2: EMP-101 (Alice), Empty Name, Empty Dept
    targetWb = await prisma.workbook.create({
      data: {
        name: `Target Department Tracker ${ts}`,
        unitId: `unit_tgt_${ts}`,
        sheetOrder: ["s_tracker"],
        currentVersion: 1,
        worksheets: {
          create: [{
            sheetId: "s_tracker",
            name: "Tracker",
            position: 1,
            cellData: {
              0: { 0: { v: "Employee ID" }, 1: { v: "Employee Name" }, 2: { v: "Linked Department" } },
              1: { 0: { v: "EMP-102" }, 1: { v: "" }, 2: { v: "" } },
              2: { 0: { v: "EMP-101" }, 1: { v: "" }, 2: { v: "" } },
            },
          }],
        },
      },
    });

    await prisma.workbookSnapshot.create({
      data: {
        workbookId: targetWb.id,
        versionNumber: 1,
        sizeBytes: 100,
        checksum: "sum_tgt",
        snapshotData: {
          id: targetWb.unitId,
          sheetOrder: ["s_tracker"],
          sheets: {
            s_tracker: {
              id: "s_tracker",
              name: "Tracker",
              cellData: {
                0: { 0: { v: "Employee ID" }, 1: { v: "Employee Name" }, 2: { v: "Linked Department" } },
                1: { 0: { v: "EMP-102" }, 1: { v: "" }, 2: { v: "" } },
                2: { 0: { v: "EMP-101" }, 1: { v: "" }, 2: { v: "" } },
              },
            },
          },
        },
      },
    });
  });

  afterAll(async () => {
    if (sourceWb?.id) {
      await prisma.spreadsheetConnection.deleteMany({ where: { sourceWorkbookId: sourceWb.id } }).catch(() => {});
      await prisma.spreadsheetConnection.deleteMany({ where: { targetWorkbookId: sourceWb.id } }).catch(() => {});
      await prisma.workbook.delete({ where: { id: sourceWb.id } }).catch(() => {});
    }
    if (targetWb?.id) {
      await prisma.spreadsheetConnection.deleteMany({ where: { sourceWorkbookId: targetWb.id } }).catch(() => {});
      await prisma.spreadsheetConnection.deleteMany({ where: { targetWorkbookId: targetWb.id } }).catch(() => {});
      await prisma.workbook.delete({ where: { id: targetWb.id } }).catch(() => {});
    }
  });

  it("1. LOOKUP Connection: matches Key EMP-102 and EMP-101 to pull Department into target", async () => {
    const lookupConn = await connectionService.createConnection({
      name: "Lookup Department by EMP ID",
      connectionType: "LOOKUP",
      sourceWorkbookId: sourceWb.id,
      sourceWorksheetId: "s_master",
      sourceColumnId: "2", // Department
      targetWorkbookId: targetWb.id,
      targetWorksheetId: "s_tracker",
      targetColumnId: "2", // Linked Department
      lookupConfig: {
        targetKeyCol: 0, // Target Employee ID (Col 0)
        sourceKeyCol: 0, // Source ID (Col 0)
        returnCol: 2,    // Source Department (Col 2)
      },
    });

    expect(lookupConn).toBeDefined();

    // Verify target workbook now contains Bob's Marketing at Row 1, and Alice's Engineering at Row 2
    const targetLoaded = await workbookPersistenceService.loadWorkbook(targetWb.id);
    const cells = Object.values(targetLoaded.reconstructedData?.sheets || {})[0]?.cellData;

    expect(cells?.[1]?.[2]?.v).toBe("Marketing");
    expect(cells?.[2]?.[2]?.v).toBe("Engineering");
  });

  it("2. ONE_WAY_SYNC Connection: pushes direct changes from Source Column 1 (Name) to Target Column 1", async () => {
    const syncConn = await connectionService.createConnection({
      name: "One Way Sync Names",
      connectionType: "ONE_WAY_SYNC",
      sourceWorkbookId: sourceWb.id,
      sourceWorksheetId: "s_master",
      sourceColumnId: "1", // Name
      targetWorkbookId: targetWb.id,
      targetWorksheetId: "s_tracker",
      targetColumnId: "1", // Employee Name
    });

    expect(syncConn).toBeDefined();

    // Trigger update on source workbook: change Row 1 Name to "Alice Updated"
    await workbookPersistenceService.appendOperation({
      workbookId: sourceWb.id,
      baseVersion: 1,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: {
        subUnitId: "s_master",
        cellValue: { 1: { 1: { v: "Alice Updated" } } },
      },
    });

    // Manually trigger or verify propagation
    await connectionService.propagateChange({
      sourceWorkbookId: sourceWb.id,
      sourceWorksheetId: "s_master",
    });

    const targetLoaded = await workbookPersistenceService.loadWorkbook(targetWb.id);
    const cells = Object.values(targetLoaded.reconstructedData?.sheets || {})[0]?.cellData;
    expect(cells?.[1]?.[1]?.v).toBe("Alice Updated");
  });

  it("3. Manual Sync Endpoint: executes on-demand sync successfully", async () => {
    const conns = await connectionService.listConnections({ workbookId: sourceWb.id });
    expect(conns.length).toBeGreaterThan(0);

    const result = await connectionService.manualSyncConnection(conns[0].id);
    expect(result.success).toBe(true);
  });
});
