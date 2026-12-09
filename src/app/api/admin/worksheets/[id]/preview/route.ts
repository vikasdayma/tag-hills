import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireAdmin } from "@/lib/auth/require-auth";
import { getEffectivePermissions, resolveCell } from "@/lib/permissions/engine";
import { workbookPersistenceService } from "@/lib/persistence/services/workbook-persistence.service";

function getColumnLetter(colIndex: number): string {
  let temp = colIndex;
  let letter = "";
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await requireAdmin(req);
    const { id } = params;
    const { searchParams } = new URL(req.url);
    const previewUserId = searchParams.get("previewUserId");

    const worksheet = await prisma.worksheet.findUnique({
      where: { id },
      include: {
        workbook: {
          include: {
            workspaces: {
              include: { workspace: true },
            },
          },
        },
      },
    });

    if (!worksheet) {
      return NextResponse.json({ error: "Worksheet not found" }, { status: 404 });
    }

    // Load reconstructed workbook data to ensure 100% up-to-date cells
    let cellData: Record<string, Record<string, any>> = (worksheet.cellData as Record<string, Record<string, any>>) || {};

    try {
      const loadedWb = await workbookPersistenceService.loadWorkbook(worksheet.workbookId);
      if (loadedWb.reconstructedData?.sheets) {
        const matched = Object.entries(loadedWb.reconstructedData.sheets).find(
          ([k, s]) => k === worksheet.sheetId || s.id === worksheet.sheetId || k === worksheet.id
        );
        if (matched && matched[1]?.cellData) {
          cellData = matched[1].cellData as Record<string, Record<string, any>>;
        }
      }
    } catch {
      // Fall back to stored worksheet.cellData
    }

    const row0 = cellData["0"] || cellData[0] || {};

    // 1. Extract Real Headers from Row 0
    const columns: Array<{
      index: number;
      letter: string;
      header: string;
      hasData: boolean;
    }> = [];

    // Find highest column index that has data or headers
    let highestColIdx = 5; // at least 6 columns (0-5)
    Object.keys(row0).forEach(colStr => {
      const c = parseInt(colStr, 10);
      if (!isNaN(c) && c > highestColIdx) highestColIdx = c;
    });

    for (let r = 1; r <= 10; r++) {
      const row = cellData[String(r)] || cellData[r] || {};
      Object.keys(row).forEach(colStr => {
        const c = parseInt(colStr, 10);
        if (!isNaN(c) && c > highestColIdx) highestColIdx = c;
      });
    }

    const totalColsToInspect = Math.min(Math.max(highestColIdx + 1, 6), 50);

    for (let c = 0; c < totalColsToInspect; c++) {
      const letter = getColumnLetter(c);
      const cell = row0[String(c)] || row0[c];
      let headerVal = "";
      if (cell) {
        if (cell.v !== undefined && cell.v !== null && String(cell.v).trim() !== "") {
          headerVal = String(cell.v).trim();
        } else if (cell.m !== undefined && cell.m !== null && String(cell.m).trim() !== "") {
          headerVal = String(cell.m).trim();
        }
      }

      columns.push({
        index: c,
        letter,
        header: headerVal || `Column ${letter}`,
        hasData: Boolean(headerVal),
      });
    }

    // 2. Extract Real Sample Data Rows (Row 1 to 5)
    const sampleRows: Array<{
      rowIndex: number;
      cells: Record<number, { value: any; displayValue: string }>;
    }> = [];

    for (let r = 1; r <= 5; r++) {
      const rowObj = cellData[String(r)] || cellData[r];
      const cells: Record<number, { value: any; displayValue: string }> = {};
      let rowHasAnyData = false;

      for (let c = 0; c < totalColsToInspect; c++) {
        const cell = rowObj?.[String(c)] || rowObj?.[c];
        const val = cell?.v !== undefined ? cell.v : (cell?.m !== undefined ? cell.m : "");
        if (val !== "") rowHasAnyData = true;
        cells[c] = {
          value: val,
          displayValue: val !== "" ? String(val) : "—",
        };
      }

      if (rowHasAnyData || r <= 3) {
        sampleRows.push({ rowIndex: r, cells });
      }
    }

    // 3. Optional: Simulate Employee View if previewUserId is provided
    let simulatedEmployeeView: any = null;

    if (previewUserId) {
      const workspaceId = worksheet.workbook.workspaces[0]?.workspaceId;
      if (workspaceId) {
        const effectivePerms = await getEffectivePermissions(
          previewUserId,
          workspaceId,
          worksheet.workbookId,
          worksheet.id
        );

        if (effectivePerms) {
          const transformedRows: Array<{
            rowIndex: number;
            cells: Record<number, {
              value: any;
              displayValue: string;
              access: "VIEW" | "EDIT" | "HIDDEN";
            }>;
          }> = [];

          for (const sRow of sampleRows) {
            const transformedCells: Record<number, any> = {};
            for (let c = 0; c < totalColsToInspect; c++) {
              const cellAccess = resolveCell(effectivePerms, sRow.rowIndex, c);
              const original = sRow.cells[c];

              if (cellAccess === "HIDDEN") {
                transformedCells[c] = {
                  value: null,
                  displayValue: "[Hidden by Policy]",
                  access: "HIDDEN",
                };
              } else {
                transformedCells[c] = {
                  value: original.value,
                  displayValue: original.displayValue,
                  access: cellAccess,
                };
              }
            }
            transformedRows.push({
              rowIndex: sRow.rowIndex,
              cells: transformedCells,
            });
          }

          simulatedEmployeeView = {
            effectiveDefault: effectivePerms.defaultAccess,
            rows: transformedRows,
          };
        }
      }
    }

    return NextResponse.json({
      success: true,
      worksheet: {
        id: worksheet.id,
        name: worksheet.name,
        sheetId: worksheet.sheetId,
        workbookId: worksheet.workbookId,
        workbookName: worksheet.workbook.name,
        columnCount: totalColsToInspect,
        rowCount: worksheet.rowCount,
      },
      columns,
      sampleRows,
      simulatedEmployeeView,
    });
  } catch (err: any) {
    if (err.statusCode) return err.toResponse();
    console.error("Error in worksheet preview:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
