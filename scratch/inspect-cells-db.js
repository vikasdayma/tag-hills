const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const wb = await prisma.workbook.findFirst({
    where: { name: { contains: 'Copy of Product' } },
    include: { worksheets: true }
  });
  console.log('Workbook:', wb.id, wb.name);

  // Check latest operations
  const ops = await prisma.operation.findMany({
    where: { workbookId: wb.id },
    orderBy: { sequenceNumber: 'desc' },
    take: 15
  });
  console.log('Recent ops count:', ops.length);
  for (const op of ops) {
    console.log(`Seq ${op.sequenceNumber} opType=${op.opType} commandId=${op.commandId} actor=${op.actor}`);
    if (op.payload) {
      console.log('  Payload summary:', JSON.stringify(op.payload).slice(0, 200));
    }
  }

  for (const ws of wb.worksheets) {
    const raw = typeof ws.sheetData === 'string' ? JSON.parse(ws.sheetData) : ws.sheetData;
    console.log('\n--- Sheet:', ws.id, ws.name, '---');
    const cellData = raw?.cellData || {};
    for (let r = 0; r <= 25; r++) {
      const row = cellData[r];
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

main().finally(() => prisma.$disconnect());
