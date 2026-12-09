import { prisma } from "../src/lib/db/prisma";

async function main() {
  try {
    const res = await prisma.$queryRaw`SELECT 1 as connected`;
    console.log("Database connection successful:", res);
    process.exit(0);
  } catch (err: any) {
    console.error("Database connection failed:", err.message);
    process.exit(1);
  }
}

main();
