import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/lib/db/client";

const prisma = new PrismaClient();

async function run() {
  const hash = await bcrypt.hash("admin123", 12);
  const updated = await prisma.user.update({
    where: { username: "admin" },
    data: { passwordHash: hash, status: "ACTIVE" }
  });
  console.log("Updated user:", updated.username);
  console.log("New stored hash:", updated.passwordHash);
  const ok = await bcrypt.compare("admin123", updated.passwordHash);
  console.log("Verified match in Neon DB:", ok);
  process.exit(0);
}

run().catch(e => {
  console.error("Error:", e);
  process.exit(1);
});
