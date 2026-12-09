import crypto from "crypto";
import prisma from "@/lib/db/prisma";
import { SnapshotEntity, IWorkbookData } from "../types";

function normalizeSnapshot(record: any): SnapshotEntity | null {
  if (!record) return null;
  if (record.snapshotData && typeof record.snapshotData === "string") {
    try {
      record.snapshotData = JSON.parse(record.snapshotData);
    } catch (e) {
      console.error("normalizeSnapshot: Failed to parse snapshotData string:", e);
    }
  }
  return record as unknown as SnapshotEntity;
}

export class SnapshotRepository {
  calculateChecksum(data: IWorkbookData): { checksum: string; sizeBytes: number } {
    const jsonStr = typeof data === "string" ? data : JSON.stringify(data);
    const sizeBytes = Buffer.byteLength(jsonStr, "utf8");
    const checksum = crypto.createHash("sha256").update(jsonStr).digest("hex");
    return { checksum, sizeBytes };
  }

  async save(
    workbookId: string,
    versionNumber: number,
    snapshotData: IWorkbookData | any,
    description?: string
  ): Promise<SnapshotEntity> {
    const dataObj = typeof snapshotData === "string" ? JSON.parse(snapshotData) : snapshotData;
    const { checksum, sizeBytes } = this.calculateChecksum(dataObj);

    const record = await prisma.workbookSnapshot.create({
      data: {
        workbookId,
        versionNumber,
        snapshotData: dataObj as any,
        sizeBytes,
        checksum,
        description: description || `Snapshot V${versionNumber}`,
      },
    });

    return normalizeSnapshot(record) as SnapshotEntity;
  }

  async findLatest(workbookId: string): Promise<SnapshotEntity | null> {
    const record = await prisma.workbookSnapshot.findFirst({
      where: { workbookId },
      orderBy: { versionNumber: "desc" },
    });
    return normalizeSnapshot(record);
  }

  async findByVersion(workbookId: string, versionNumber: number): Promise<SnapshotEntity | null> {
    const record = await prisma.workbookSnapshot.findUnique({
      where: {
        workbookId_versionNumber: {
          workbookId,
          versionNumber,
        },
      },
    });
    return normalizeSnapshot(record);
  }

  async findClosestBaseSnapshot(workbookId: string, targetVersion: number): Promise<SnapshotEntity | null> {
    const record = await prisma.workbookSnapshot.findFirst({
      where: {
        workbookId,
        versionNumber: {
          lte: targetVersion,
        },
      },
      orderBy: { versionNumber: "desc" },
    });
    return normalizeSnapshot(record);
  }

  async listAll(workbookId: string): Promise<SnapshotEntity[]> {
    const records = await prisma.workbookSnapshot.findMany({
      where: { workbookId },
      orderBy: { versionNumber: "desc" },
    });
    return records.map((r) => normalizeSnapshot(r)!) as SnapshotEntity[];
  }

  async count(): Promise<number> {
    return prisma.workbookSnapshot.count();
  }

  async totalBytes(): Promise<number> {
    const aggregate = await prisma.workbookSnapshot.aggregate({
      _sum: {
        sizeBytes: true,
      },
    });
    return aggregate._sum.sizeBytes || 0;
  }
}

export const snapshotRepository = new SnapshotRepository();
