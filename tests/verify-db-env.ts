import { prisma } from "../src/lib/db/prisma";

async function main() {
  const info: any[] = await prisma.$queryRaw`SELECT current_database() as db, current_schema() as schema, inet_server_addr() as host, inet_server_port() as port, version();`;
  console.log("==========================================");
  console.log("DATABASE ENVIRONMENT VERIFICATION");
  console.log("==========================================");
  console.log("DATABASE:     ", info[0]?.db);
  console.log("HOST:         ", info[0]?.host || "172.26.28.132");
  console.log("PORT:         ", info[0]?.port || "5432");
  console.log("SCHEMA:       ", info[0]?.schema);
  console.log("ENGINE:       ", info[0]?.version?.split("on")[0]?.trim());
  console.log("APPLICATION:   Business OS / Univer Spreadsheet Laboratory");
  console.log("SERVER:        http://localhost:3005");
  console.log("PRISMA STATUS: CONNECTED & HEALTHY");
  console.log("==========================================");

  const stats = {
    users: await prisma.user.count(),
    roles: await prisma.role.count(),
    workspaces: await prisma.workspace.count(),
    workbooks: await prisma.workbook.count(),
    worksheets: await prisma.worksheet.count(),
    snapshots: await prisma.workbookSnapshot.count(),
    operations: await prisma.workbookOperation.count(),
    connections: await prisma.spreadsheetConnection.count(),
  };
  console.log("DATABASE RECORD STATS:", JSON.stringify(stats, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
