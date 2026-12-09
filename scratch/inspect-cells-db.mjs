import { PrismaClient } from "../src/lib/db/client/index.js";
const prisma = new PrismaClient();

async function main() {
  const wb = await prisma.workbook.findFirst({
    where: { name: { contains: "Copy of Product & PO Master Sheet", mode: "insensitive" } },
    include: { worksheets: true },
  });
  if (!wb) return console.log("Workbook not found");
  console.log("Workbook:", wb.id, wb.name);

  // Check latest operations
  const ops = await prisma.workbookOperation.findMany({
    where: { workbookId: wb.id },
    orderBy: { sequenceNumber: "desc" },
    take: 20,
  });
  console.log("Recent ops count:", ops.length);
  for (const op of ops) {
    console.log(`Seq ${op.sequenceNumber} opType=${op.opType} commandId=${op.commandId} actor=${op.actor}`);
    if (op.payload) {
      console.log("  Payload:", JSON.stringify(op.payload).slice(0, 300));
    }
  }

  // Check latest snapshot
  const latestSnap = await prisma.workbookSnapshot.findFirst({
    where: { workbookId: wb.id },
    orderBy: { versionNumber: "desc" },
  });
  if (latestSnap && latestSnap.snapshotData) {
    const data = typeof latestSnap.snapshotData === "string" ? JSON.parse(latestSnap.snapshotData) : latestSnap.snapshotData;
    const poSheet = data.sheets?.["sheet-1"];
    console.log("\n--- Latest Snapshot sheet-1 cells ---");
    if (poSheet && poSheet.cellData) {
      for (let r = 0; r <= 25; r++) {
        const row = poSheet.cellData[r];
        if (row) {
          const j = row[9];
          const k = row[10];
          const l = row[11];
          const m = row[12];
          if (j || k || l || m) {
            console.log(`Row ${r+1}: J=${JSON.stringify(j)} | K=${JSON.stringify(k)} | L=${JSON.stringify(l)} | M=${JSON.stringify(m)}`);
          }
        }
      }
    }
  }
}

main().finally(() => prisma.$disconnect());
