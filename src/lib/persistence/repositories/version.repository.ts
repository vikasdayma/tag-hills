import prisma from "@/lib/db/prisma";
import { VersionEntity } from "../types";

export class VersionRepository {
  async create(
    workbookId: string,
    versionNumber: number,
    snapshotId?: string,
    baseOperationSeq?: number,
    endOperationSeq?: number,
    changeSummary?: string
  ): Promise<VersionEntity> {
    const record = await prisma.workbookVersion.create({
      data: {
        workbookId,
        versionNumber,
        snapshotId: snapshotId || null,
        baseOperationSeq: baseOperationSeq || null,
        endOperationSeq: endOperationSeq || null,
        changeSummary: changeSummary || `Version ${versionNumber}`,
      },
    });

    return record as unknown as VersionEntity;
  }

  async findByVersion(workbookId: string, versionNumber: number): Promise<VersionEntity | null> {
    const record = await prisma.workbookVersion.findUnique({
      where: {
        workbookId_versionNumber: {
          workbookId,
          versionNumber,
        },
      },
      include: {
        snapshot: true,
      },
    });
    return record as unknown as VersionEntity | null;
  }

  async listHistory(workbookId: string): Promise<VersionEntity[]> {
    const records = await prisma.workbookVersion.findMany({
      where: { workbookId },
      orderBy: { versionNumber: "desc" },
    });
    return records as unknown as VersionEntity[];
  }

  async findLatestVersion(workbookId: string): Promise<VersionEntity | null> {
    const record = await prisma.workbookVersion.findFirst({
      where: { workbookId },
      orderBy: { versionNumber: "desc" },
    });
    return record as unknown as VersionEntity | null;
  }

  async count(): Promise<number> {
    return prisma.workbookVersion.count();
  }
}

export const versionRepository = new VersionRepository();
