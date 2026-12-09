import { PrismaClient } from "../src/lib/db/client/index.js";
const prisma = new PrismaClient();

async function main() {
  const badOps = await prisma.workbookOperation.findMany({
    where: {
      commandId: "sheet.command.set-range-style"
    }
  });
  console.log("Found operations with sheet.command.set-range-style:", badOps.length);

  if (badOps.length > 0) {
    console.log("Updating them to sheet.command.set-range-values with clean cellValue...");
    for (const op of badOps) {
      const p = op.payload;
      if (p?.range && p?.value) {
        const newPayload = {
          subUnitId: p.subUnitId,
          cellValue: {
            [String(p.range.startRow)]: {
              [String(p.range.startColumn)]: { s: p.value }
            }
          }
        };
        await prisma.workbookOperation.update({
          where: { id: op.id },
          data: {
            commandId: "sheet.command.set-range-values",
            operationType: "sheet.command.set-range-values",
            payload: newPayload
          }
        });
      } else {
        await prisma.workbookOperation.update({
          where: { id: op.id },
          data: {
            commandId: "sheet.command.set-range-values",
            operationType: "sheet.command.set-range-values",
          }
        });
      }
    }
    console.log("Cleaned all bad ops in database!");
  }
}

main().finally(() => prisma.$disconnect());
