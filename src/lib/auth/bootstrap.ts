import { prisma } from "@/lib/db/prisma";

export async function bootstrapAdmin(): Promise<void> {
  const adminUsername = process.env.ADMIN_USERNAME;
  const adminPasswordHash = process.env.ADMIN_PASSWORD_HASH;

  if (!adminUsername || !adminPasswordHash) {
    return;
  }

  try {
    const existing = await prisma.user.findFirst({
      where: { systemRole: "ADMIN" },
    });

    if (existing) {
      return;
    }

    await prisma.user.create({
      data: {
        name: "Administrator",
        username: adminUsername,
        passwordHash: adminPasswordHash,
        systemRole: "ADMIN",
        status: "ACTIVE",
        mustChangePassword: false,
        employeeId: null,
      },
    });

    console.log("[Bootstrap] Created initial admin user: " + adminUsername);
  } catch (error) {
    console.error("[Bootstrap] Failed to create admin user:", error);
  }
}
