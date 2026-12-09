import { PrismaClient } from "./client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  heartbeatTimer: NodeJS.Timeout | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

// In serverless/cloud environments, avoid recurring intervals that exhaust connection pools
if (process.env.NODE_ENV === "development" && process.env.ENABLE_DB_HEARTBEAT === "true") {
  if (!globalForPrisma.heartbeatTimer) {
    globalForPrisma.heartbeatTimer = setInterval(async () => {
      try {
        await prisma.$queryRaw`SELECT 1`;
      } catch {
        // Reconnect transparently if connection was dropped
        try {
          await prisma.$disconnect();
          await prisma.$connect();
        } catch {
          // ignore
        }
      }
    }, 30000);
  }
}

export default prisma;
