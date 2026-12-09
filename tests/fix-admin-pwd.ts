import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/db/prisma";

async function main() {
  console.log("Checking Neon DB connection via prisma...");
  const hash = await bcrypt.hash("admin123", 12);
  
  const user = await prisma.user.upsert({
    where: { username: "admin" },
    update: {
      passwordHash: hash,
      status: "ACTIVE",
      systemRole: "ADMIN"
    },
    create: {
      name: "Administrator",
      username: "admin",
      passwordHash: hash,
      systemRole: "ADMIN",
      status: "ACTIVE",
      mustChangePassword: false
    }
  });

  console.log("User updated successfully:", {
    id: user.id,
    username: user.username,
    role: user.systemRole,
    status: user.status
  });

  const ok = await bcrypt.compare("admin123", user.passwordHash);
  console.log("Verified match with admin123:", ok);
  await prisma.$disconnect();
  process.exit(0);
}

main().catch(err => {
  console.error("Error updating user:", err);
  process.exit(1);
});
