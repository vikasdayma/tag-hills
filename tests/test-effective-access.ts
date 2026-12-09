import { prisma } from "../src/lib/db/prisma";
import { getAccessibleWorkspaces } from "../src/lib/permissions/engine";

async function test() {
  const users = await prisma.user.findMany({
    where: { systemRole: "EMPLOYEE" },
    orderBy: { createdAt: "desc" },
    take: 3,
    include: { userRoles: { include: { role: true } } }
  });

  console.log("Found employees:", users.length);
  for (const u of users) {
    console.log("Employee:", u.username, "Roles:", u.userRoles.map(ur => ur.role.name));
    const access = await getAccessibleWorkspaces(u.id);
    console.log("Accessible Workspaces count:", access.length);
    console.log(JSON.stringify(access, null, 2));
  }
}

test().catch(console.error);
