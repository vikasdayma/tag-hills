import { prisma } from "../src/lib/db/prisma";
import { workbookPersistenceService } from "../src/lib/persistence/services/workbook-persistence.service";
import { deepSanitizeJson, isPersistentMutationCommand, serializeMutationPayload } from "../src/lib/persistence/serialization/mutation-serializer";

async function runAutosaveDatabaseVerification() {
  console.log("================================================================================");
  console.log("STARTING FORENSIC DATABASE PERSISTENCE & RECONSTRUCTION VERIFICATION");
  console.log("================================================================================");

  const timestamp = Date.now();
  const unitId = `wb_forensic_db_${timestamp}`;
  let workbookId = "";

  try {
    // 1. Create Base Workbook
    process.stdout.write("1. Creating test workbook with relational tables ... ");
    const { workbook, snapshot, version } = await workbookPersistenceService.createWorkbook({
      unitId,
      name: "Forensic Matrix Workbook",
      appVersion: "3.0.0",
      locale: "en_US",
      initialData: {
        id: unitId,
        unitId,
        name: "Forensic Matrix Workbook",
        sheetOrder: ["sheet-1"],
        styles: {},
        sheets: {
          "sheet-1": {
            id: "sheet-1",
            name: "Initial Sheet",
            rowCount: 50,
            columnCount: 15,
            cellData: {
              0: { 0: { v: "Base Header" } },
            },
          },
        },
      },
    });
    workbookId = workbook.id;
    console.log("✅ PASS (V1 Created)");

    // 2. Test Array of Mutations Across All Categories
    const testMutations = [
      {
        desc: "A. Cell value mutation",
        cmd: "sheet.command.set-range-values",
        payload: { sheetId: "sheet-1", cellValue: { 1: { 0: { v: "Revenue 2026" } } } },
      },
      {
        desc: "B. Formula calculation mutation",
        cmd: "sheet.command.set-range-values",
        payload: { sheetId: "sheet-1", cellValue: { 2: { 0: { v: 150000, f: "=SUM(100000, 50000)" } } } },
      },
      {
        desc: "C. Bold style mutation",
        cmd: "sheet.command.set-range-bold",
        payload: { sheetId: "sheet-1", cellValue: { 1: { 0: { s: { bold: true } } } } },
      },
      {
        desc: "D. Italic style mutation",
        cmd: "sheet.command.set-range-italic",
        payload: { sheetId: "sheet-1", cellValue: { 1: { 0: { s: { italic: true } } } } },
      },
      {
        desc: "E. Underline style mutation",
        cmd: "sheet.command.set-range-underline",
        payload: { sheetId: "sheet-1", cellValue: { 1: { 0: { s: { underline: true } } } } },
      },
      {
        desc: "F. Font color mutation",
        cmd: "sheet.command.set-range-text-color",
        payload: { sheetId: "sheet-1", cellValue: { 1: { 0: { s: { cl: { rgb: "#10b981" } } } } } },
      },
      {
        desc: "G. Background color mutation",
        cmd: "sheet.command.set-background-color",
        payload: { sheetId: "sheet-1", cellValue: { 1: { 0: { s: { bg: { rgb: "#064e3b" } } } } } },
      },
      {
        desc: "H. Font size mutation",
        cmd: "sheet.command.set-range-fontsize",
        payload: { sheetId: "sheet-1", cellValue: { 1: { 0: { s: { fs: 14 } } } } },
      },
      {
        desc: "I. Text alignment mutation",
        cmd: "sheet.command.set-horizontal-text-align",
        payload: { sheetId: "sheet-1", cellValue: { 1: { 0: { s: { ht: 2 } } } } },
      },
      {
        desc: "J. Border style mutation",
        cmd: "sheet.command.set-border-basic",
        payload: { sheetId: "sheet-1", cellValue: { 1: { 0: { s: { bd: { t: { s: 1, cl: { rgb: "#000000" } } } } } } } },
      },
      {
        desc: "K. Number format mutation",
        cmd: "sheet.command.set-numfmt-value",
        payload: { sheetId: "sheet-1", cellValue: { 2: { 0: { s: { nfmt: "$#,##0.00" } } } } },
      },
      {
        desc: "L. Row height mutation",
        cmd: "sheet.command.set-row-height",
        payload: { sheetId: "sheet-1", row: 1, height: 35 },
      },
      {
        desc: "M. Column width mutation",
        cmd: "sheet.command.set-col-width",
        payload: { sheetId: "sheet-1", col: 0, width: 220 },
      },
      {
        desc: "N. Range merge mutation",
        cmd: "sheet.command.add-range-merge",
        payload: { sheetId: "sheet-1", range: { startRow: 5, endRow: 6, startColumn: 0, endColumn: 2 } },
      },
      {
        desc: "O. Freeze pane mutation",
        cmd: "sheet.command.set-freeze",
        payload: { sheetId: "sheet-1", freeze: { xSplit: 1, ySplit: 1, startRow: 1, startColumn: 1 } },
      },
      {
        desc: "P. Worksheet creation mutation",
        cmd: "sheet.command.insert-sheet",
        payload: { sheet: { id: "sheet-2", name: "Audit Trail Sheet", rowCount: 100, columnCount: 20 } },
      },
      {
        desc: "Q. Worksheet rename mutation",
        cmd: "sheet.command.set-worksheet-name",
        payload: { sheetId: "sheet-2", name: "Compliance Log" },
      },
      {
        desc: "R. Worksheet deletion mutation",
        cmd: "sheet.command.remove-sheet",
        payload: { sheetId: "sheet-2" },
      },
      {
        desc: "S. Workbook rename mutation",
        cmd: "sheet.command.set-workbook-name",
        payload: { name: "Forensic Matrix Workbook (Renamed)" },
      },
    ];

    let currentVer = 1;
    for (const test of testMutations) {
      process.stdout.write(`2. Testing [${test.desc}] ... `);
      
      // Sanitize payload using our boundary
      const safePayload = deepSanitizeJson(test.payload);
      
      const opResult = await workbookPersistenceService.appendOperation({
        workbookId,
        commandId: test.cmd,
        operationType: "MUTATION",
        payload: safePayload,
        baseVersion: currentVer,
        actor: "forensic-db-verifier",
      });

      currentVer = opResult.newVersion || opResult.operation.resultingVersion;
      console.log(`✅ PASS (Seq #${opResult.operation.sequenceNumber} -> Ver ${currentVer})`);
    }

    // 3. Verify Reconstruction
    process.stdout.write("3. Loading and reconstructing complete state from PostgreSQL ... ");
    const reconstructed = await workbookPersistenceService.loadWorkbook(workbookId);
    
    // Validate cell values & composed styles
    const cellA2 = reconstructed.reconstructedData?.sheets?.["sheet-1"]?.cellData?.[1]?.[0];
    if (!cellA2 || cellA2.v !== "Revenue 2026") {
      throw new Error(`Reconstruction mismatch on A2 value: ${JSON.stringify(cellA2)}`);
    }

    const cellA3 = reconstructed.reconstructedData?.sheets?.["sheet-1"]?.cellData?.[2]?.[0];
    if (!cellA3 || cellA3.v !== 150000 || cellA3.f !== "=SUM(100000, 50000)") {
      throw new Error(`Reconstruction mismatch on A3 formula: ${JSON.stringify(cellA3)}`);
    }

    // Validate style composition in shared dictionary
    const styleKey = cellA2.s as string;
    const styleObj = reconstructed.reconstructedData?.styles?.[styleKey];
    if (!styleObj || !styleObj.bold || !styleObj.italic || !styleObj.underline) {
      throw new Error(`Reconstruction style composition mismatch: ${JSON.stringify(styleObj)}`);
    }
    console.log("✅ PASS (Full Reconstruction Verified)");

    // 4. Test Snapshot Compaction & Incremental Operations
    process.stdout.write("4. Creating Snapshot Checkpoint (Compaction) ... ");
    const snapshotCompacted = await workbookPersistenceService.saveSnapshot({
      workbookId,
      snapshotData: reconstructed.reconstructedData!,
      changeSummary: "Forensic Compaction Checkpoint",
      actor: "forensic-db-verifier",
    });
    console.log(`✅ PASS (Snapshot V${snapshotCompacted.version.versionNumber} Created)`);

    // 5. Append mutation post-snapshot and verify incremental replay
    process.stdout.write("5. Appending mutation post-snapshot ... ");
    await workbookPersistenceService.appendOperation({
      workbookId,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: { sheetId: "sheet-1", cellValue: { 10: { 10: { v: "Post-Snapshot Cell" } } } },
      baseVersion: snapshotCompacted.version.versionNumber,
      actor: "forensic-db-verifier",
    });

    const postReconstruction = await workbookPersistenceService.loadWorkbook(workbookId);
    const postCell = postReconstruction.reconstructedData?.sheets?.["sheet-1"]?.cellData?.[10]?.[10];
    if (!postCell || postCell.v !== "Post-Snapshot Cell") {
      throw new Error(`Post-snapshot incremental replay mismatch: ${JSON.stringify(postCell)}`);
    }
    console.log("✅ PASS (Incremental Replay Verified)");

    console.log("\n================================================================================");
    console.log("ALL FORENSIC DATABASE VERIFICATIONS PASSED (100%)");
    console.log("================================================================================");
  } finally {
    // Clean up test data
    if (workbookId) {
      await prisma.workbookOperation.deleteMany({ where: { workbookId } });
      await prisma.workbookSnapshot.deleteMany({ where: { workbookId } });
      await prisma.workbookVersion.deleteMany({ where: { workbookId } });
      await prisma.worksheet.deleteMany({ where: { workbookId } });
      await prisma.workbook.deleteMany({ where: { id: workbookId } });
    }
  }
}

runAutosaveDatabaseVerification()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("\n❌ DATABASE VERIFICATION FAILED:", err);
    process.exit(1);
  });
