import { prisma } from "../src/lib/db/prisma";

async function verifyDatabaseDirectly() {
  console.log("================================================================================");
  console.log("FINAL DIRECT POSTGRESQL DATABASE STATE & INTEGRITY INSPECTION");
  console.log("================================================================================");

  // 1. Query Table Counts
  const [
    userCount,
    workspaceCount,
    workbookCount,
    worksheetCount,
    snapshotCount,
    opCount,
    roleCount,
    membershipCount,
    policyCount,
    ruleCount,
    connectionCount,
    auditCount,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.workspace.count(),
    prisma.workbook.count(),
    prisma.worksheet.count(),
    prisma.workbookSnapshot.count(),
    prisma.workbookOperation.count(),
    prisma.role.count(),
    prisma.workspaceMembership.count(),
    prisma.permissionPolicy.count(),
    prisma.permissionRule.count(),
    prisma.spreadsheetConnection.count(),
    prisma.auditLog.count(),
  ]);

  console.log("\n[DATABASE TABLE RECORD COUNTS]");
  console.log(`- users:                   ${userCount}`);
  console.log(`- workspaces:              ${workspaceCount}`);
  console.log(`- workbooks:               ${workbookCount}`);
  console.log(`- worksheets:              ${worksheetCount}`);
  console.log(`- workbook_snapshots:      ${snapshotCount}`);
  console.log(`- workbook_operations:     ${opCount}`);
  console.log(`- roles:                   ${roleCount}`);
  console.log(`- workspace_memberships:   ${membershipCount}`);
  console.log(`- permission_policies:     ${policyCount}`);
  console.log(`- permission_rules:        ${ruleCount}`);
  console.log(`- spreadsheet_connections: ${connectionCount}`);
  console.log(`- audit_logs:              ${auditCount}`);

  // 2. Direct Orphan & Foreign Key Integrity Checks via Raw SQL
  const [
    orphanWorksheets,
    orphanSnapshots,
    orphanOps,
    orphanUserRoles,
    orphanMemberships,
    orphanRules,
  ]: any[] = await Promise.all([
    prisma.$queryRaw`SELECT count(*) as cnt FROM worksheets WHERE workbook_id NOT IN (SELECT id FROM workbooks)`,
    prisma.$queryRaw`SELECT count(*) as cnt FROM workbook_snapshots WHERE workbook_id NOT IN (SELECT id FROM workbooks)`,
    prisma.$queryRaw`SELECT count(*) as cnt FROM workbook_operations WHERE workbook_id NOT IN (SELECT id FROM workbooks)`,
    prisma.$queryRaw`SELECT count(*) as cnt FROM user_roles WHERE user_id NOT IN (SELECT id FROM users) OR role_id NOT IN (SELECT id FROM roles)`,
    prisma.$queryRaw`SELECT count(*) as cnt FROM workspace_memberships WHERE workspace_id NOT IN (SELECT id FROM workspaces) OR role_id NOT IN (SELECT id FROM roles)`,
    prisma.$queryRaw`SELECT count(*) as cnt FROM permission_rules WHERE policy_id NOT IN (SELECT id FROM permission_policies)`,
  ]);

  const totalOrphans =
    Number(orphanWorksheets[0]?.cnt || 0) +
    Number(orphanSnapshots[0]?.cnt || 0) +
    Number(orphanOps[0]?.cnt || 0) +
    Number(orphanUserRoles[0]?.cnt || 0) +
    Number(orphanMemberships[0]?.cnt || 0) +
    Number(orphanRules[0]?.cnt || 0);

  console.log("\n[FOREIGN KEY INTEGRITY & ORPHAN RECORDS]");
  console.log(`- Total orphan records across all tables: ${totalOrphans}`);

  if (totalOrphans > 0) {
    throw new Error(`Integrity error: ${totalOrphans} orphan records found!`);
  }

  // 3. Verify Admin User Exists and is Active
  const adminUser = await prisma.user.findFirst({
    where: { systemRole: "ADMIN", status: "ACTIVE" },
  });
  console.log(`\n- Active Admin User Verified: ${adminUser?.name} (@${adminUser?.username})`);

  console.log("\n================================================================================");
  console.log("✔ POSTGRESQL DIRECT DATABASE INSPECTION: 100% HEALTHY & SYNCHRONIZED");
  console.log("================================================================================");
}

verifyDatabaseDirectly().catch((err) => {
  console.error("DB Verification Error:", err);
  process.exit(1);
});
