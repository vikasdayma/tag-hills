import "dotenv/config";
import prisma from "./src/lib/db/prisma";
import { workbookPersistenceService } from "./src/lib/persistence/services/workbook-persistence.service";
import { workbookRepository } from "./src/lib/persistence/repositories/workbook.repository";
import { worksheetRepository } from "./src/lib/persistence/repositories/worksheet.repository";
import { IWorkbookData } from "./src/lib/persistence/types";

async function runProductVerification() {
  console.log("=".repeat(80));
  console.log("SPREADSHEET HOME & WORKBOOK EDITOR PRODUCT VERIFICATION");
  console.log("=".repeat(80));

  const results: Record<string, string> = {};

  try {
    // Check DB stats
    const stats = await workbookPersistenceService.getDatabaseStats();
    console.log(`[DB STATUS] Connected: ${stats.connected}, Workbooks: ${stats.workbooksCount}`);
    if (!stats.connected) {
      throw new Error("PostgreSQL database is not connected");
    }

    // 1. Create blank workbook
    console.log("\n[TEST 1 & 2] Creating blank workbook...");
    const { workbook, snapshot, version } = await workbookPersistenceService.createBlankWorkbook({
      name: "Q4 Enterprise Budget Master",
      description: "Home page automated test workbook",
    });
    console.log(`- Created Workbook ID: ${workbook.id}, unitId: ${workbook.unitId}`);
    
    // 2. Check appearance on home page summaries
    const summaries = await workbookRepository.listSummaries();
    const foundSummary = summaries.find((s) => s.id === workbook.id);
    if (foundSummary && foundSummary.sheetCount === 1 && foundSummary.name === "Q4 Enterprise Budget Master") {
      results["CREATE WORKBOOK"] = "PASS";
      results["HOME PAGE LIST"] = "PASS";
      console.log("✔ PASS: Blank workbook created and listed in home page summaries");
    } else {
      results["CREATE WORKBOOK"] = "FAIL";
      results["HOME PAGE LIST"] = "FAIL";
    }

    // 3. Open workbook (Editor load)
    console.log("\n[TEST 3] Loading workbook in editor mode...");
    const loaded = await workbookPersistenceService.loadWorkbook(workbook.id);
    if (
      loaded.reconstructedData &&
      loaded.reconstructedData.sheetOrder.length === 1 &&
      loaded.reconstructedData.sheets["sheet-1"].name === "Sheet1"
    ) {
      results["OPEN WORKBOOK"] = "PASS";
      console.log("✔ PASS: Editor successfully reconstructed genuine blank IWorkbookData");
    } else {
      results["OPEN WORKBOOK"] = "FAIL";
    }

    // 4. Edit cell + Autosave
    console.log("\n[TEST 4 & 5] Editing cells (A1='Sales Revenue', B1=150000) & autosaving...");
    await workbookPersistenceService.appendOperation({
      workbookId: workbook.id,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: {
        sheetId: "sheet-1",
        cellValue: {
          0: {
            0: { v: "Sales Revenue" },
            1: { v: 150000 },
          },
        },
      },
      baseVersion: 1,
      actor: "product-tester",
    });

    // 5. Reload from DB to verify persistence
    const reloadedAfterEdit = await workbookPersistenceService.loadWorkbook(workbook.id);
    const cellA1 = reloadedAfterEdit.reconstructedData?.sheets["sheet-1"].cellData?.[0]?.[0]?.v;
    const cellB1 = reloadedAfterEdit.reconstructedData?.sheets["sheet-1"].cellData?.[0]?.[1]?.v;
    if (cellA1 === "Sales Revenue" && cellB1 === 150000) {
      results["EDIT + AUTOSAVE"] = "PASS";
      results["RELOAD PERSISTENCE"] = "PASS";
      console.log(`✔ PASS: Cell edits survived reload (A1="${cellA1}", B1=${cellB1})`);
    } else {
      results["EDIT + AUTOSAVE"] = "FAIL";
      results["RELOAD PERSISTENCE"] = "FAIL";
    }

    // 6. Rename workbook
    console.log("\n[TEST 6] Renaming workbook to 'Q4 Enterprise Budget Master - Final'...");
    await workbookPersistenceService.updateWorkbookMetadata(workbook.id, {
      name: "Q4 Enterprise Budget Master - Final",
    });
    const reloadedAfterRename = await workbookPersistenceService.loadWorkbook(workbook.id);
    if (reloadedAfterRename.workbook.name === "Q4 Enterprise Budget Master - Final") {
      results["RENAME WORKBOOK"] = "PASS";
      console.log("✔ PASS: Workbook title renamed and persisted in PostgreSQL");
    } else {
      results["RENAME WORKBOOK"] = "FAIL";
    }

    // 7. Create sheet
    console.log("\n[TEST 7] Adding 'Sheet2' to workbook...");
    const snapData = reloadedAfterRename.reconstructedData!;
    snapData.sheetOrder.push("sheet-2");
    snapData.sheets["sheet-2"] = {
      id: "sheet-2",
      name: "Sheet2",
      rowCount: 50,
      columnCount: 10,
      cellData: {
        0: { 0: { v: "Sheet 2 Data" } },
      },
    };
    await workbookPersistenceService.saveSnapshot({
      workbookId: workbook.id,
      snapshotData: snapData,
      changeSummary: "Added Sheet2",
    });

    const reloadedWithSheet2 = await workbookPersistenceService.loadWorkbook(workbook.id);
    const hasSheet2 = reloadedWithSheet2.reconstructedData?.sheets["sheet-2"] !== undefined;
    if (hasSheet2) {
      results["CREATE SHEET"] = "PASS";
      console.log("✔ PASS: New worksheet 'Sheet2' created and persisted in PostgreSQL");
    } else {
      results["CREATE SHEET"] = "FAIL";
    }

    // 8. Delete sheet
    console.log("\n[TEST 8] Deleting 'Sheet2' from workbook...");
    delete snapData.sheets["sheet-2"];
    snapData.sheetOrder = snapData.sheetOrder.filter((s) => s !== "sheet-2");
    await workbookPersistenceService.saveSnapshot({
      workbookId: workbook.id,
      snapshotData: snapData,
      changeSummary: "Removed Sheet2",
    });

    const reloadedWithoutSheet2 = await workbookPersistenceService.loadWorkbook(workbook.id);
    const noSheet2 = reloadedWithoutSheet2.reconstructedData?.sheets["sheet-2"] === undefined;
    if (noSheet2) {
      results["DELETE SHEET"] = "PASS";
      console.log("✔ PASS: Worksheet 'Sheet2' deleted and change persisted");
    } else {
      results["DELETE SHEET"] = "FAIL";
    }

    // 9. Import JSON workbook
    console.log("\n[TEST 9] Importing external Univer IWorkbookData JSON...");
    const sampleImport: IWorkbookData = {
      id: "raw-external-id",
      unitId: "raw-external-id",
      name: "Imported Financial Dashboard",
      appVersion: "0.2.15",
      locale: "enUS",
      sheetOrder: ["s1"],
      styles: {
        s_bold: { bl: 1, fs: 11 },
      },
      sheets: {
        s1: {
          id: "s1",
          name: "Dashboard",
          rowCount: 20,
          columnCount: 10,
          cellData: {
            0: { 0: { v: "Profit", s: "s_bold" }, 1: { v: 85000 } },
          },
        },
      },
    };

    const { workbook: importedWb } = await workbookPersistenceService.importWorkbook(sampleImport, {
      name: "Imported Financial Dashboard (Verified)",
    });
    console.log(`- Imported as DB ID: ${importedWb.id}, unitId: ${importedWb.unitId}`);

    const loadedImport = await workbookPersistenceService.loadWorkbook(importedWb.id);
    if (
      loadedImport.workbook.name === "Imported Financial Dashboard (Verified)" &&
      loadedImport.reconstructedData?.sheets["s1"].cellData?.[0]?.[1]?.v === 85000
    ) {
      results["IMPORT WORKBOOK"] = "PASS";
      console.log("✔ PASS: Imported JSON converted to full PostgreSQL-backed workbook");
    } else {
      results["IMPORT WORKBOOK"] = "FAIL";
    }

    // 10. Export workbook
    console.log("\n[TEST 10] Exporting reconstructed workbook JSON...");
    const exported = await workbookPersistenceService.exportWorkbook(workbook.id);
    if (
      exported.reconstructedData &&
      exported.reconstructedData.name === "Q4 Enterprise Budget Master - Final" &&
      exported.reconstructedData.sheetOrder.includes("sheet-1")
    ) {
      results["EXPORT WORKBOOK"] = "PASS";
      console.log("✔ PASS: Exported JSON matches PostgreSQL reconstructed state");
    } else {
      results["EXPORT WORKBOOK"] = "FAIL";
    }

    // 11. Delete workbook
    console.log("\n[TEST 11] Deleting test workbook & imported workbook...");
    await workbookRepository.delete(workbook.id);
    await workbookRepository.delete(importedWb.id);

    const check1 = await workbookRepository.findById(workbook.id);
    const check2 = await workbookRepository.findById(importedWb.id);
    if (!check1 && !check2) {
      results["DELETE WORKBOOK"] = "PASS";
      console.log("✔ PASS: Workbooks deleted and cascaded cleanly from PostgreSQL");
    } else {
      results["DELETE WORKBOOK"] = "FAIL";
    }

    // Final matrix
    console.log("\n" + "=".repeat(80));
    console.log("PRODUCT SUITE VERIFICATION RESULTS MATRIX:");
    console.log("=".repeat(80));
    console.table(results);
    console.log("=".repeat(80));
  } catch (err) {
    console.error("Verification failed:", err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runProductVerification();
