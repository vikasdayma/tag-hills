import prisma from "@/lib/db/prisma";
import { WorkbookEntity, CreateWorkbookDto } from "../types";
import { invalidateWorkbookCache } from "../cache/workbook-memory-cache";

export interface WorkbookSummary {
  id: string;
  unitId: string;
  name: string;
  description: string | null;
  appVersion: string;
  locale: string;
  currentVersion: number;
  sheetCount: number;
  sheetNames: string[];
  previewGrid: (string | number)[][];
  createdAt: Date;
  updatedAt: Date;
}

export class WorkbookRepository {
  async create(dto: CreateWorkbookDto): Promise<WorkbookEntity> {
    const unitId = dto.unitId || `wb_${require("crypto").randomBytes(6).toString("hex")}`;
    const sheetOrder = dto.initialData?.sheetOrder || ["sheet-1"];
    const styles = dto.initialData?.styles || {};

    const created = await prisma.workbook.create({
      data: {
        unitId,
        name: dto.name,
        description: dto.description || null,
        sheetOrder: sheetOrder as any,
        styles: styles as any,
        appVersion: dto.initialData?.appVersion || "0.2.15",
        locale: dto.initialData?.locale || "enUS",
        currentVersion: 1,
      },
    });

    return created as unknown as WorkbookEntity;
  }

  async findById(id: string): Promise<WorkbookEntity | null> {
    const record = await prisma.workbook.findUnique({
      where: { id },
    });
    return record as unknown as WorkbookEntity | null;
  }

  async findByUnitId(unitId: string): Promise<WorkbookEntity | null> {
    const record = await prisma.workbook.findUnique({
      where: { unitId },
    });
    return record as unknown as WorkbookEntity | null;
  }

  async listAll(): Promise<WorkbookEntity[]> {
    const records = await prisma.workbook.findMany({
      orderBy: { updatedAt: "desc" },
    });
    return records as unknown as WorkbookEntity[];
  }

  async listSummaries(): Promise<WorkbookSummary[]> {
    const records = await prisma.workbook.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        worksheets: {
          select: {
            id: true,
            sheetId: true,
            name: true,
            cellData: true,
          },
          orderBy: { position: "asc" },
        },
      },
    });

    return records.map((r) => {
      const firstSheet = r.worksheets[0];
      const previewGrid: (string | number)[][] = [];
      if (firstSheet?.cellData && typeof firstSheet.cellData === "object") {
        const cd = firstSheet.cellData as any;
        for (let row = 0; row < 4; row++) {
          const rowVals: (string | number)[] = [];
          for (let col = 0; col < 3; col++) {
            const v = cd[row]?.[col]?.v;
            rowVals.push(v !== undefined ? v : "");
          }
          previewGrid.push(rowVals);
        }
      }

      return {
        id: r.id,
        unitId: r.unitId,
        name: r.name,
        description: r.description,
        appVersion: r.appVersion,
        locale: r.locale,
        currentVersion: r.currentVersion,
        sheetCount: r.worksheets.length,
        sheetNames: r.worksheets.map((w) => w.name),
        previewGrid,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      };
    });
  }

  async incrementVersion(id: string, expectedVersion: number): Promise<WorkbookEntity> {
    const updated = await prisma.workbook.update({
      where: { id },
      data: {
        currentVersion: {
          increment: 1,
        },
      },
    });
    return updated as unknown as WorkbookEntity;
  }

  async updateMetadata(
    id: string,
    data: { name?: string; description?: string; sheetOrder?: string[]; styles?: any }
  ): Promise<WorkbookEntity> {
    const updated = await prisma.workbook.update({
      where: { id },
      data: {
        ...(data.name ? { name: data.name } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.sheetOrder ? { sheetOrder: data.sheetOrder as any } : {}),
        ...(data.styles ? { styles: data.styles as any } : {}),
      },
    });
    invalidateWorkbookCache(id);
    if (updated.unitId && updated.unitId !== id) {
      invalidateWorkbookCache(updated.unitId);
    }
    return updated as unknown as WorkbookEntity;
  }

  async delete(id: string): Promise<void> {
    const wb = await prisma.workbook.findUnique({ where: { id }, select: { id: true, unitId: true } }).catch(() => null);
    await prisma.workbook.delete({
      where: { id },
    });
    invalidateWorkbookCache(id);
    if (wb?.unitId && wb.unitId !== id) {
      invalidateWorkbookCache(wb.unitId);
    }
  }

  async updateCurrentVersion(id: string, newVersion: number): Promise<WorkbookEntity> {
    const updated = await prisma.workbook.update({
      where: { id },
      data: { currentVersion: newVersion },
    });
    return updated as unknown as WorkbookEntity;
  }

  async count(): Promise<number> {
    return prisma.workbook.count();
  }
}

export const workbookRepository = new WorkbookRepository();
