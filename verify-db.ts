import { prisma } from "./src/lib/db/prisma";

async function verifyAll() {
  console.log("=== 1 & 2. PRISMA & POSTGRESQL VERIFICATION ===");
  const rawInfo: any[] = await prisma.$queryRaw`
    SELECT 1 as test_val, 
           current_database() as database_name, 
           current_user as db_user,
           version() as pg_version;
  `;
  console.log("PostgreSQL Raw Query (SELECT 1):", rawInfo);

  console.log("\n=== 3. TABLE INSPECTION IN POSTGRES ===");
  const tables: any[] = await prisma.$queryRaw`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public'
    ORDER BY table_name;
  `;
  console.log("Physical Tables in public schema:", tables.map(t => t.table_name));

  for (const table of ['workbooks', 'worksheets', 'workbook_snapshots', 'workbook_operations', 'workbook_versions']) {
    const cols: any[] = await prisma.$queryRawUnsafe(`
      SELECT column_name, data_type, is_nullable 
      FROM information_schema.columns 
      WHERE table_name = '${table}'
      ORDER BY ordinal_position;
    `);
    console.log(`\nColumns for table [${table}]:`);
    console.table(cols);
  }

  console.log("\n=== 4. WORKBOOKS & WORKSHEETS CURRENT DATA ===");
  const workbooks = await prisma.workbook.findMany({
    include: {
      worksheets: true,
      snapshots: {
        select: { id: true, versionNumber: true, sizeBytes: true, checksum: true, createdAt: true }
      },
      operations: {
        select: { id: true, sequenceNumber: true, commandId: true, operationType: true, baseVersion: true, resultingVersion: true }
      },
      versions: {
        select: { id: true, versionNumber: true, snapshotId: true, baseOperationSeq: true, endOperationSeq: true, changeSummary: true }
      }
    }
  });
  console.log(`Found ${workbooks.length} workbooks in database:`);
  console.dir(workbooks, { depth: null });

  await prisma.$disconnect();
}

verifyAll().catch(e => {
  console.error("Verification failed:", e);
  process.exit(1);
});
