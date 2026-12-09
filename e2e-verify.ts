import prisma from "./src/lib/db/prisma";
import { workbookPersistenceService } from "./src/lib/persistence/services/workbook-persistence.service";
import { workbookRepository } from "./src/lib/persistence/repositories/workbook.repository";
import { snapshotRepository } from "./src/lib/persistence/repositories/snapshot.repository";
import { operationRepository } from "./src/lib/persistence/repositories/operation.repository";
import { versionRepository } from "./src/lib/persistence/repositories/version.repository";

async function runE2EVerification() {
  console.log("=================================================");
  console.log("STARTING LIVE DATABASE & PERSISTENCE VERIFICATION");
  console.log("=================================================");

  // 1. Check existing workbooks
  const wbs = await workbookRepository.listAll();
  console.log(`[1] Total workbooks in DB: ${wbs.length}`);
  const targetWb = wbs[0];
  if (!targetWb) {
    console.error("No workbook found in database. Seed needed.");
    return;
  }
  console.log(`[1] Target Workbook: ID=${targetWb.id}, UnitId=${targetWb.unitId}, Version=V${targetWb.currentVersion}`);

  // 2. Load Workbook via Persistence Service
  console.log("\n[2] Loading workbook through workbookPersistenceService.loadWorkbook...");
  const loaded = await workbookPersistenceService.loadWorkbook(targetWb.id);
  console.log(`- Loaded Workbook Name: ${loaded.workbook.name}`);
  console.log(`- Worksheets in DB: ${loaded.worksheets.length}`);
  loaded.worksheets.forEach(s => {
    console.log(`  * Sheet [${s.sheetId}]: Name="${s.name}", Pos=${s.position}, Grid=${s.rowCount}x${s.columnCount}, Merges=${s.mergeData?.length || 0}`);
  });
  console.log(`- Snapshot Checkpoint: ID=${loaded.snapshot?.id}, Version=V${loaded.snapshot?.versionNumber}, Size=${loaded.snapshot?.sizeBytes} bytes, Checksum=${loaded.snapshot?.checksum}`);
  console.log(`- Uncompacted Operations: ${loaded.uncompactedOperations.length}`);

  // 3. Test Mutation Append (Simulating A1 edit from "Before" to "After")
  console.log("\n[3] Testing live mutation append: sheet.command.set-range-values (A1 = 'After')...");
  const opResult = await workbookPersistenceService.appendOperation({
    workbookId: targetWb.id,
    commandId: "sheet.command.set-range-values",
    operationType: "MUTATION",
    payload: {
      sheetId: "sheet-sales",
      cellValue: {
        0: {
          0: { v: "AFTER: MODIFIED ENTERPRISE TITLE VIA PERSISTENCE LAYER" }
        }
      }
    },
    baseVersion: targetWb.currentVersion,
    actor: "e2e-verifier-script"
  });

  console.log(`- Operation appended successfully!`);
  console.log(`  * Operation Seq #: ${opResult.operation.sequenceNumber}`);
  console.log(`  * Resulting Version: V${opResult.newVersion}`);
  console.log(`  * Command ID: ${opResult.operation.commandId}`);

  // 4. Query PostgreSQL directly to verify record in `workbook_operations`
  console.log("\n[4] Querying PostgreSQL directly for workbook_operations...");
  const dbOps = await prisma.workbookOperation.findMany({
    where: { workbookId: targetWb.id },
    orderBy: { sequenceNumber: "desc" },
    take: 5
  });
  console.log(`- Total operations in DB for this workbook: ${dbOps.length}`);
  console.table(dbOps.map(o => ({
    seq: o.sequenceNumber,
    cmd: o.commandId,
    type: o.operationType,
    v_base: o.baseVersion,
    v_res: o.resultingVersion,
    actor: o.actor,
    created: o.createdAt.toISOString()
  })));

  // 5. Reload Workbook and verify A1 change survives via operation replay
  console.log("\n[5] Reloading workbook state and verifying reconstructed cell value...");
  const reloaded = await workbookPersistenceService.loadWorkbook(targetWb.id);
  const reconstructedA1 = reloaded.reconstructedData?.sheets["sheet-sales"]?.cellData?.[0]?.[0]?.v;
  console.log(`- Reconstructed A1 Cell Value: "${reconstructedA1}"`);
  if (reconstructedA1 === "AFTER: MODIFIED ENTERPRISE TITLE VIA PERSISTENCE LAYER") {
    console.log("✔ PROVEN: Mutation survived reload and was replayed from database operation log!");
  } else {
    console.error("❌ FAILED: Reconstructed value did not match expected edit.");
  }

  // 6. Test Version History & Checkpoint Snapshot
  console.log("\n[6] Testing Snapshot Checkpoint creation...");
  const checkpoint = await workbookPersistenceService.saveSnapshot({
    workbookId: targetWb.id,
    snapshotData: reloaded.reconstructedData!,
    changeSummary: "E2E Verification Checkpoint"
  });
  console.log(`- Checkpoint Snapshot Created: Version=V${checkpoint.snapshot.versionNumber}, Size=${checkpoint.snapshot.sizeBytes} bytes, Checksum=${checkpoint.snapshot.checksum}`);

  // 7. Verify Version Timeline
  const versions = await versionRepository.listHistory(targetWb.id);
  console.log(`\n[7] Full Version History Timeline (${versions.length} versions):`);
  console.table(versions.map(v => ({
    version: v.versionNumber,
    snapshotId: v.snapshotId,
    opSeqRange: `${v.baseOperationSeq || 'base'} - ${v.endOperationSeq || 'end'}`,
    summary: v.changeSummary,
    created: v.createdAt.toISOString()
  })));

  await prisma.$disconnect();
  console.log("\n=================================================");
  console.log("END-TO-END PERSISTENCE VERIFICATION COMPLETED");
  console.log("=================================================");
}

runE2EVerification().catch(e => {
  console.error("E2E Verification error:", e);
  process.exit(1);
});
