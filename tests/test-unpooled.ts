import { PrismaClient } from "../src/lib/db/client";

// Test unpooled URL directly
const unpooledUrl = "postgresql://neondb_owner:npg_lNMfEkZUD78g@ep-billowing-darkness-azvquqgv.c-3.ap-southeast-1.aws.neon.tech/neondb?sslmode=require";
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: unpooledUrl
    }
  }
});

async function run() {
  const count = await prisma.workbook.count();
  const workbooks = await prisma.workbook.findMany({
    select: {
      id: true,
      name: true,
      worksheets: { select: { id: true, name: true, position: true } },
      snapshots: { select: { id: true, versionNumber: true } }
    }
  });
  console.log("SUCCESS_TOTAL_WORKBOOKS:", count);
  console.log("WORKBOOKS:", JSON.stringify(workbooks, null, 2));
  await prisma.$disconnect();
  process.exit(0);
}

run().catch(e => {
  console.error("Direct Error:", e);
  process.exit(1);
});
