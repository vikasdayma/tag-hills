import { PrismaClient } from "../src/lib/db/client/index.js";
import { workbookPersistenceService } from "../src/lib/persistence/services/workbook-persistence.service.js";

const prisma = new PrismaClient();

async function simulate() {
  const id = "e2aed694-6b0c-4051-9735-73b6439d8dfe";
  console.log("--- 1. Testing loadWorkbook ---");
  try {
    const loadResult = await workbookPersistenceService.loadWorkbook(id);
    console.log("loadWorkbook succeeded!");
    console.log("Workbook:", loadResult.workbook?.id, loadResult.workbook?.name);
    console.log("Sheets:", Object.keys(loadResult.reconstructedData?.sheets || {}));

    console.log("--- 2. Testing comments query ---");
    const comments = await prisma.workbookCellComment.findMany({
      where: {
        workbookId: loadResult.workbook.id,
        parentId: null,
      },
      include: {
        replies: { orderBy: { createdAt: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    });
    console.log("Comments count:", comments.length);

    console.log("--- 3. Testing notes query ---");
    const rawNotes = await prisma.cellNote.findMany({
      where: {
        workbookId: loadResult.workbook.id,
      },
      select: {
        id: true,
        sheetId: true,
        row: true,
        col: true,
        cellRef: true,
        content: true,
        createdBy: true,
        updatedAt: true,
        author: { select: { name: true, username: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
    console.log("Notes count:", rawNotes.length);

    console.log("--- 4. Testing header sanitization ---");
    if (loadResult.reconstructedData?.sheets) {
      for (const sheet of Object.values(loadResult.reconstructedData.sheets)) {
        if (sheet?.cellData?.[0]) {
          for (const [colIdx, cell] of Object.entries(sheet.cellData[0])) {
            if (cell && typeof cell.v === 'string') {
              cell.v = cell.v.replace(/^[🔒✎✏️🚫\s]+/, '').replace(/\s*\((View Only|Editable|Hidden)\)$/i, '');
            }
          }
        }
      }
    }
    console.log("Header sanitization succeeded!");

    console.log("ALL STEPS COMPLETED WITHOUT ERROR!");
  } catch (err) {
    console.error("SIMULATION ERROR CAUGHT:", err);
  }
}

simulate().finally(() => prisma.$disconnect());
