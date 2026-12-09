import prisma from "@/lib/db/prisma";
import { OperationEntity, AppendOperationDto } from "../types";

export class OperationRepository {
  async getNextSequenceNumber(workbookId: string): Promise<number> {
    const aggregate = await prisma.workbookOperation.aggregate({
      where: { workbookId },
      _max: { sequenceNumber: true },
    });
    return (aggregate._max.sequenceNumber || 0) + 1;
  }

  async append(dto: AppendOperationDto): Promise<OperationEntity> {
    const resultingVersion = dto.baseVersion + 1;
    const MAX_RETRIES = 30;

    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      try {
        const sequenceNumber = await this.getNextSequenceNumber(dto.workbookId);
        const record = await prisma.workbookOperation.create({
          data: {
            workbookId: dto.workbookId,
            sequenceNumber,
            commandId: dto.commandId,
            operationType: dto.operationType,
            payload: dto.payload as any,
            baseVersion: dto.baseVersion,
            resultingVersion,
            actor: dto.actor || null,
          },
        });
        return record as unknown as OperationEntity;
      } catch (err: any) {
        // Retry on unique constraint violation (P2002) or concurrent transaction contention
        if (attempt < MAX_RETRIES - 1) {
          // Jitter before retry to reduce contention
          await new Promise(r => setTimeout(r, Math.floor(Math.random() * 30) + 10));
          continue;
        }
        throw err;
      }
    }
    throw new Error(`Failed to append operation after ${MAX_RETRIES} retries due to concurrent writes`);
  }

  async appendBatch(dtos: AppendOperationDto[]): Promise<OperationEntity[]> {
    if (dtos.length === 0) return [];
    if (dtos.length === 1) {
      const single = await this.append(dtos[0]);
      return [single];
    }

    const workbookId = dtos[0].workbookId;
    const MAX_RETRIES = 15;

    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      try {
        const records = await prisma.$transaction(
          async (tx) => {
            const aggregate = await tx.workbookOperation.aggregate({
              where: { workbookId },
              _max: { sequenceNumber: true },
            });
            const startSeq = (aggregate._max.sequenceNumber || 0) + 1;

            const batchData = dtos.map((dto, idx) => ({
              workbookId: dto.workbookId,
              sequenceNumber: startSeq + idx,
              commandId: dto.commandId,
              operationType: dto.operationType,
              payload: dto.payload as any,
              baseVersion: dto.baseVersion,
              resultingVersion: dto.baseVersion + idx + 1,
              actor: dto.actor || null,
            }));

            await tx.workbookOperation.createMany({
              data: batchData,
            });

            return tx.workbookOperation.findMany({
              where: {
                workbookId,
                sequenceNumber: {
                  gte: startSeq,
                  lte: startSeq + dtos.length - 1,
                },
              },
              orderBy: { sequenceNumber: "asc" },
            });
          },
          { timeout: 15000 }
        );

        return records as unknown as OperationEntity[];
      } catch (err: any) {
        if (attempt < MAX_RETRIES - 1) {
          await new Promise((r) => setTimeout(r, Math.floor(Math.random() * 35) + 15));
          continue;
        }
        throw err;
      }
    }
    throw new Error(`Failed to append batch operations after ${MAX_RETRIES} retries`);
  }

  async findBetweenSequences(
    workbookId: string,
    startSeq: number,
    endSeq?: number
  ): Promise<OperationEntity[]> {
    const records = await prisma.workbookOperation.findMany({
      where: {
        workbookId,
        sequenceNumber: {
          gte: startSeq,
          ...(endSeq !== undefined ? { lte: endSeq } : {}),
        },
      },
      orderBy: { sequenceNumber: "asc" },
    });
    return records as unknown as OperationEntity[];
  }

  async listAll(workbookId: string, limit = 100): Promise<OperationEntity[]> {
    const records = await prisma.workbookOperation.findMany({
      where: { workbookId },
      orderBy: { sequenceNumber: "desc" },
      take: limit,
    });
    return records as unknown as OperationEntity[];
  }

  async count(): Promise<number> {
    return prisma.workbookOperation.count();
  }

  async getLatestSequence(workbookId: string): Promise<number> {
    const latest = await prisma.workbookOperation.findFirst({
      where: { workbookId },
      orderBy: { sequenceNumber: "desc" },
      select: { sequenceNumber: true },
    });
    return latest?.sequenceNumber || 0;
  }

  async findLatest(workbookId: string): Promise<OperationEntity | null> {
    const record = await prisma.workbookOperation.findFirst({
      where: { workbookId },
      orderBy: { sequenceNumber: "desc" },
    });
    return record as unknown as OperationEntity | null;
  }
}

export const operationRepository = new OperationRepository();
