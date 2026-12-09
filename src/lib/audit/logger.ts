import { prisma } from "@/lib/db/prisma";

export interface AuditEntry {
  actorId?: string | null;
  actorName: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  targetDescription?: string | null;
  metadata?: any;
}

export async function logAudit(entry: AuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        actorName: entry.actorName,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId ?? null,
        targetDescription: entry.targetDescription ?? null,
        metadata: entry.metadata ?? null,
      },
    });
  } catch (error) {
    console.error("[Audit] Failed to write audit log:", error);
  }
}
