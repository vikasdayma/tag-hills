const bcrypt = require("bcryptjs");
const { PrismaClient } = require("./src/lib/db/client/index.js");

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
  console.log("VERIFIED_MATCH_IN_NEON:", ok);
  await prisma.$disconnect();
  process.exit(0);
}

run().catch(e => {
  console.error("Error:", e);
  process.exit(1);
});
