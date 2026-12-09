import { prisma } from "../src/lib/db/prisma";

async function run() {
  const count = await prisma.workbook.count();
  const workbooks = await prisma.workbook.findMany({
    select: {
      id: true,
      name: true,
      status: true,
      worksheets: { select: { id: true, name: true, sheetOrder: true } },
      snapshots: { select: { id: true, version: true } }
    }
  });
  console.log("TOTAL_WORKBOOKS:", count);
  console.log("WORKBOOKS:", JSON.stringify(workbooks, null, 2));
  await prisma.$disconnect();
  process.exit(0);
}

run().catch(e => {
  console.error("Error:", e);
  process.exit(1);
});
