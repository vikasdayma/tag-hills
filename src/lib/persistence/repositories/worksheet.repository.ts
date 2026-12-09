import prisma from "@/lib/db/prisma";
import { WorksheetEntity, IWorksheetData } from "../types";

export class WorksheetRepository {
  async syncWorksheets(workbookId: string, sheetsMap: Record<string, IWorksheetData>): Promise<WorksheetEntity[]> {
    const existing = await prisma.worksheet.findMany({
      where: { workbookId },
    });
    const existingSheetIds = new Set(existing.map((s) => s.sheetId));
    const newSheetIds = new Set(Object.keys(sheetsMap));

    // Delete removed sheets
    const toDelete = existing.filter((s) => !newSheetIds.has(s.sheetId));
    if (toDelete.length > 0) {
      await prisma.worksheet.deleteMany({
        where: {
          id: { in: toDelete.map((s) => s.id) },
        },
      });
    }

    // Upsert remaining sheets
    const results: WorksheetEntity[] = [];
    let pos = 1;
    for (const [sheetId, sheet] of Object.entries(sheetsMap)) {
      const rawName = sheet.name || `Sheet${pos}`;
      const cleanName = rawName.replace(/^sheets\.tabs\.sheet(\d*)$/i, (_: string, num: string) => `Sheet${num || pos}`);

      const data = {
        name: cleanName,
        position: pos,
        rowCount: sheet.rowCount || 1000,
        columnCount: sheet.columnCount || 20,
        hidden: sheet.hidden || 0,
        tabColor: sheet.tabColor || null,
        freeze: (sheet.freeze || null) as any,
        rowData: (sheet.rowData || null) as any,
        columnData: (sheet.columnData || null) as any,
        mergeData: (sheet.mergeData || null) as any,
        cellData: (sheet.cellData || null) as any,
      };

      const record = await prisma.worksheet.upsert({
        where: {
          workbookId_sheetId: {
            workbookId,
            sheetId,
          },
        },
        create: {
          workbookId,
          sheetId,
          ...data,
        },
        update: data,
      });

      results.push(record as unknown as WorksheetEntity);
      pos++;
    }

    return results;
  }

  async findByWorkbookId(workbookId: string): Promise<WorksheetEntity[]> {
    const records = await prisma.worksheet.findMany({
      where: { workbookId },
      orderBy: { position: "asc" },
    });
    return records as unknown as WorksheetEntity[];
  }

  async updateWorksheetCellData(workbookId: string, sheetId: string, cellData: any): Promise<void> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sheetId);
    const ws = await prisma.worksheet.findFirst({
      where: {
        workbookId,
        ...(isUuid ? { OR: [{ sheetId }, { id: sheetId }] } : { sheetId }),
      },
    });
    if (ws) {
      await prisma.worksheet.update({
        where: { id: ws.id },
        data: { cellData: cellData as any },
      });
    }
  }

  async updateWorksheetMetadata(
    workbookId: string,
    sheetId: string,
    data: { name?: string; position?: number; tabColor?: string | null }
  ): Promise<void> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sheetId);
    const ws = await prisma.worksheet.findFirst({
      where: {
        workbookId,
        ...(isUuid ? { OR: [{ sheetId }, { id: sheetId }] } : { sheetId }),
      },
    });
    if (ws) {
      await prisma.worksheet.update({
        where: { id: ws.id },
        data,
      });
    }
  }

  async count(): Promise<number> {
    return prisma.worksheet.count();
  }
}

export const worksheetRepository = new WorksheetRepository();
