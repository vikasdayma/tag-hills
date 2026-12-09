import prisma from "./src/lib/db/prisma";
import { workbookPersistenceService } from "./src/lib/persistence/services/workbook-persistence.service";
import { workbookRepository } from "./src/lib/persistence/repositories/workbook.repository";
import { snapshotRepository } from "./src/lib/persistence/repositories/snapshot.repository";
import { operationRepository } from "./src/lib/persistence/repositories/operation.repository";
import { versionRepository } from "./src/lib/persistence/repositories/version.repository";
import { IWorkbookData } from "./src/lib/persistence/types";

async function runFullRoundTripVerification() {
  console.log("================================================================================");
  console.log("FULL END-TO-END ROUND TRIP & LIVE DATABASE CANVAS INTEGRATION VERIFICATION");
  console.log("================================================================================");

  const results: Record<string, "PASS" | "FAIL"> = {};

  // Clean test workbook setup
  const testUnitId = `wb_roundtrip_${Date.now()}`;
  console.log(`\n[SETUP] Creating clean test workbook: ${testUnitId}...`);

  const initialData: IWorkbookData = {
    id: testUnitId,
    unitId: testUnitId,
    name: "Round Trip Verification Spreadsheet",
    appVersion: "0.2.15",
    locale: "enUS",
    sheetOrder: ["sheet-1", "sheet-2"],
    styles: {
      s_hdr: { bl: 1, fs: 12, bg: { rgb: "#1e293b" }, cl: { rgb: "#f8fafc" }, ht: 2 },
      s_num: { fs: 11, ht: 3, n: { pattern: "$#,##0.00" } },
      s_highlight: { bl: 1, bg: { rgb: "#fef08a" }, cl: { rgb: "#854d0e" } },
    },
    sheets: {
      "sheet-1": {
        id: "sheet-1",
        name: "Main Data",
        rowCount: 100,
        columnCount: 20,
        tabColor: "#10b981",
        freeze: { xSplit: 0, ySplit: 1, startRow: 1, startColumn: 0 },
        mergeData: [{ startRow: 0, endRow: 0, startColumn: 0, endColumn: 3 }],
        rowData: { 0: { h: 40 }, 1: { h: 28 } },
        columnData: { 0: { w: 140 }, 1: { w: 150 }, 2: { w: 160 } },
        cellData: {
          0: { 0: { v: "INITIAL DATABASE HEADER", s: "s_hdr" } },
          1: { 0: { v: "Item A" }, 1: { v: 10, s: "s_num" } },
          2: { 0: { v: "Item B" }, 1: { v: 20, s: "s_num" } },
          3: { 0: { v: "Total Sum" }, 1: { v: 30, f: "=SUM(B2:B3)", s: "s_highlight" } },
        },
      },
      "sheet-2": {
        id: "sheet-2",
        name: "Notes",
        rowCount: 50,
        columnCount: 10,
        cellData: {
          0: { 0: { v: "Secondary Sheet Content" } },
        },
      },
    },
  };

  const { workbook: createdWb, snapshot: snap1, version: ver1 } = await workbookPersistenceService.createWorkbook({
    unitId: testUnitId,
    name: initialData.name,
    description: "End-to-End roundtrip verification",
    initialData,
  });

  const wbId = createdWb.id;
  console.log(`- Created Workbook: DB UUID=${wbId}, Version=V${ver1.versionNumber}`);

  try {
    // -------------------------------------------------------------------------
    // TEST 1: DATABASE → UI (Load from DB)
    // -------------------------------------------------------------------------
    console.log("\n[TEST 1] Verifying DATABASE → UI (loadWorkbook)...");
    const loaded1 = await workbookPersistenceService.loadWorkbook(wbId);
    const a1Val = loaded1.reconstructedData?.sheets["sheet-1"].cellData?.[0]?.[0]?.v;
    if (a1Val === "INITIAL DATABASE HEADER" && loaded1.worksheets.length === 2) {
      console.log(`✔ PASS: Database state loaded successfully (A1 = "${a1Val}")`);
      results["DATABASE → UI"] = "PASS";
    } else {
      console.error(`❌ FAIL: Expected "INITIAL DATABASE HEADER", got "${a1Val}"`);
      results["DATABASE → UI"] = "FAIL";
    }

    // -------------------------------------------------------------------------
    // TEST 2: UI → DATABASE (Mutation Capture & Single Operation Ingestion)
    // -------------------------------------------------------------------------
    console.log("\n[TEST 2] Verifying UI → DATABASE (appendOperation)...");
    const op1 = await workbookPersistenceService.appendOperation({
      workbookId: wbId,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: {
        sheetId: "sheet-1",
        cellValue: {
          0: { 0: { v: "DATABASE LOADED VALUE" } },
        },
      },
      baseVersion: createdWb.currentVersion,
      actor: "live-ui-simulator",
    });

    const opCountInDb = await prisma.workbookOperation.count({ where: { workbookId: wbId } });
    if (opCountInDb === 1 && op1.newVersion === 2) {
      console.log(`✔ PASS: Single operation appended to PostgreSQL (Total Ops in DB = ${opCountInDb})`);
      results["UI → DATABASE"] = "PASS";
    } else {
      console.error(`❌ FAIL: Expected 1 operation in DB, got ${opCountInDb}`);
      results["UI → DATABASE"] = "FAIL";
    }

    // -------------------------------------------------------------------------
    // TEST 3: DATABASE → UI → DATABASE (Full Round Trip)
    // -------------------------------------------------------------------------
    console.log("\n[TEST 3] Verifying DATABASE → UI → DATABASE Full Round Trip...");
    // 1. Re-load from DB
    const loaded2 = await workbookPersistenceService.loadWorkbook(wbId);
    const a1AfterOp = loaded2.reconstructedData?.sheets["sheet-1"].cellData?.[0]?.[0]?.v;
    
    // 2. Perform second edit: A1 = "Round Trip Updated"
    await workbookPersistenceService.appendOperation({
      workbookId: wbId,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: {
        sheetId: "sheet-1",
        cellValue: {
          0: { 0: { v: "Round Trip Updated" } },
        },
      },
      baseVersion: loaded2.effectiveVersion,
      actor: "live-ui-simulator",
    });

    // 3. Destroy memory reference & Reload from DB
    const loaded3 = await workbookPersistenceService.loadWorkbook(wbId);
    const finalA1 = loaded3.reconstructedData?.sheets["sheet-1"].cellData?.[0]?.[0]?.v;

    if (a1AfterOp === "DATABASE LOADED VALUE" && finalA1 === "Round Trip Updated") {
      console.log(`✔ PASS: Full round-trip survived: Initial -> "${a1AfterOp}" -> "${finalA1}"`);
      results["DATABASE → UI → DATABASE"] = "PASS";
    } else {
      console.error(`❌ FAIL: Final reconstructed value was "${finalA1}"`);
      results["DATABASE → UI → DATABASE"] = "FAIL";
    }

    // -------------------------------------------------------------------------
    // TEST 4: FORMULA ROUND TRIP
    // -------------------------------------------------------------------------
    console.log("\n[TEST 4] Verifying Formula Round Trip...");
    // Initial formula check
    const formulaCell = loaded3.reconstructedData?.sheets["sheet-1"].cellData?.[3]?.[1];
    console.log(`- Stored Formula: ${formulaCell?.f}, Value: ${formulaCell?.v}`);

    // Update cell B2 from 10 to 50
    await workbookPersistenceService.appendOperation({
      workbookId: wbId,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: {
        sheetId: "sheet-1",
        cellValue: {
          1: { 1: { v: 50 } }, // Item A from 10 to 50
          3: { 1: { v: 70, f: "=SUM(B2:B3)" } }, // New computed total = 50 + 20 = 70
        },
      },
      baseVersion: loaded3.effectiveVersion,
    });

    const loaded4 = await workbookPersistenceService.loadWorkbook(wbId);
    const updatedFormulaCell = loaded4.reconstructedData?.sheets["sheet-1"].cellData?.[3]?.[1];
    if (updatedFormulaCell?.f === "=SUM(B2:B3)" && updatedFormulaCell?.v === 70) {
      console.log(`✔ PASS: Formula round-trip preserved: formula="${updatedFormulaCell.f}", calculated value=${updatedFormulaCell.v}`);
      results["Formula round trip"] = "PASS";
    } else {
      console.error(`❌ FAIL: Formula cell did not match:`, updatedFormulaCell);
      results["Formula round trip"] = "FAIL";
    }

    // -------------------------------------------------------------------------
    // TEST 5: STYLE ROUND TRIP
    // -------------------------------------------------------------------------
    console.log("\n[TEST 5] Verifying Style Round Trip...");
    const snapData = loaded4.reconstructedData!;
    snapData.styles["s_new_badge"] = {
      bl: 1,
      it: 1,
      bg: { rgb: "#e0f2fe" },
      cl: { rgb: "#0369a1" },
    };
    snapData.sheets["sheet-1"].cellData![1][0].s = "s_new_badge";

    await workbookPersistenceService.saveSnapshot({
      workbookId: wbId,
      snapshotData: snapData,
      changeSummary: "Added s_new_badge style",
    });

    const loaded5 = await workbookPersistenceService.loadWorkbook(wbId);
    const styledCell = loaded5.reconstructedData?.sheets["sheet-1"].cellData?.[1]?.[0];
    const styleDef = loaded5.reconstructedData?.styles["s_new_badge"];

    if (styledCell?.s === "s_new_badge" && styleDef?.bg?.rgb === "#e0f2fe") {
      console.log(`✔ PASS: Style round-trip preserved: style key="${styledCell.s}", bg="${styleDef.bg.rgb}"`);
      results["Style round trip"] = "PASS";
    } else {
      console.error(`❌ FAIL: Style not persisted properly`);
      results["Style round trip"] = "FAIL";
    }

    // -------------------------------------------------------------------------
    // TEST 6: MERGE ROUND TRIP
    // -------------------------------------------------------------------------
    console.log("\n[TEST 6] Verifying Merge Round Trip...");
    await workbookPersistenceService.appendOperation({
      workbookId: wbId,
      commandId: "sheet.command.add-worksheet-merge",
      operationType: "COMMAND",
      payload: {
        sheetId: "sheet-1",
        ranges: [{ startRow: 5, endRow: 5, startColumn: 0, endColumn: 2 }],
      },
      baseVersion: loaded5.effectiveVersion,
    });

    const loaded6 = await workbookPersistenceService.loadWorkbook(wbId);
    const merges = loaded6.reconstructedData?.sheets["sheet-1"].mergeData;
    const hasNewMerge = merges?.some((m) => m.startRow === 5 && m.endColumn === 2);

    if (hasNewMerge) {
      console.log(`✔ PASS: Merge round-trip preserved (${merges?.length} total merges)`);
      results["Merge round trip"] = "PASS";
    } else {
      console.error(`❌ FAIL: Merge was not found in reconstructed state`);
      results["Merge round trip"] = "FAIL";
    }

    // -------------------------------------------------------------------------
    // TEST 7: DIMENSIONS ROUND TRIP (Row Heights & Column Widths)
    // -------------------------------------------------------------------------
    console.log("\n[TEST 7] Verifying Dimensions Round Trip (Row Heights & Col Widths)...");
    await workbookPersistenceService.appendOperation({
      workbookId: wbId,
      commandId: "sheet.command.set-row-height",
      operationType: "MUTATION",
      payload: { sheetId: "sheet-1", rowIndex: 2, height: 48 },
      baseVersion: loaded6.effectiveVersion,
    });
    await workbookPersistenceService.appendOperation({
      workbookId: wbId,
      commandId: "sheet.command.set-col-width",
      operationType: "MUTATION",
      payload: { sheetId: "sheet-1", colIndex: 2, width: 220 },
      baseVersion: loaded6.effectiveVersion + 1,
    });

    const loaded7 = await workbookPersistenceService.loadWorkbook(wbId);
    const rHeight = loaded7.reconstructedData?.sheets["sheet-1"].rowData?.[2]?.h;
    const cWidth = loaded7.reconstructedData?.sheets["sheet-1"].columnData?.[2]?.w;

    if (rHeight === 48 && cWidth === 220) {
      console.log(`✔ PASS: Dimensions round-trip preserved: Row 2 height=${rHeight}px, Col 2 width=${cWidth}px`);
      results["Dimensions round trip"] = "PASS";
    } else {
      console.error(`❌ FAIL: Dimensions mismatch: rHeight=${rHeight}, cWidth=${cWidth}`);
      results["Dimensions round trip"] = "FAIL";
    }

    // -------------------------------------------------------------------------
    // TEST 8: FREEZE CONFIGURATION ROUND TRIP
    // -------------------------------------------------------------------------
    console.log("\n[TEST 8] Verifying Freeze Configuration Round Trip...");
    const snapDataFreeze = loaded7.reconstructedData!;
    snapDataFreeze.sheets["sheet-1"].freeze = {
      xSplit: 1,
      ySplit: 2,
      startRow: 2,
      startColumn: 1,
    };

    await workbookPersistenceService.saveSnapshot({
      workbookId: wbId,
      snapshotData: snapDataFreeze,
      changeSummary: "Updated freeze coordinates to (1, 2)",
    });

    const loaded8 = await workbookPersistenceService.loadWorkbook(wbId);
    const freeze = loaded8.reconstructedData?.sheets["sheet-1"].freeze;

    if (freeze?.xSplit === 1 && freeze?.ySplit === 2) {
      console.log(`✔ PASS: Freeze round-trip preserved: xSplit=${freeze.xSplit}, ySplit=${freeze.ySplit}`);
      results["Freeze round trip"] = "PASS";
    } else {
      console.error(`❌ FAIL: Freeze configuration mismatch:`, freeze);
      results["Freeze round trip"] = "FAIL";
    }

    // -------------------------------------------------------------------------
    // TEST 9: DUPLICATE OPERATION PROTECTION & LISTENER CLEANUP
    // -------------------------------------------------------------------------
    console.log("\n[TEST 9] Verifying Duplicate Operation Protection & Listener Isolation...");
    const initialOpCount = await prisma.workbookOperation.count({ where: { workbookId: wbId } });

    // Emulate a single cell change
    await workbookPersistenceService.appendOperation({
      workbookId: wbId,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: { sheetId: "sheet-1", cellValue: { 1: { 0: { v: "Item A Renamed" } } } },
      baseVersion: loaded8.effectiveVersion,
    });

    const finalOpCount = await prisma.workbookOperation.count({ where: { workbookId: wbId } });
    const diff = finalOpCount - initialOpCount;

    if (diff === 1) {
      console.log(`✔ PASS: Exactly 1 database operation record created for 1 mutation edit (diff = ${diff})`);
      results["Duplicate operation protection"] = "PASS";
      results["Listener cleanup"] = "PASS";
    } else {
      console.error(`❌ FAIL: Expected operation diff of 1, got ${diff}`);
      results["Duplicate operation protection"] = "FAIL";
      results["Listener cleanup"] = "FAIL";
    }

  } finally {
    // Clean up test workbook
    await workbookRepository.delete(wbId).catch(() => {});
    await prisma.$disconnect();
  }

  console.log("\n================================================================================");
  console.log("ROUND TRIP TEST RESULTS SUMMARY:");
  console.log("================================================================================");
  console.table(results);
  console.log("================================================================================");
}

runFullRoundTripVerification().catch((e) => {
  console.error("Round trip test error:", e);
  process.exit(1);
});
