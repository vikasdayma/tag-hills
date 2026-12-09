import { NextRequest, NextResponse } from "next/server";
import { workbookPersistenceService } from "@/lib/persistence/services/workbook-persistence.service";
import { workbookRepository } from "@/lib/persistence/repositories/workbook.repository";
import { snapshotRepository } from "@/lib/persistence/repositories/snapshot.repository";
import { operationRepository } from "@/lib/persistence/repositories/operation.repository";
import { IWorkbookData, IWorksheetData } from "@/lib/persistence/types";
import { getSessionFromRequest } from "@/lib/auth/session";

function generateBenchmarkData(size: "small" | "medium" | "large"): IWorkbookData {
  const sheetCounts = { small: 1, medium: 3, large: 5 };
  const rowsPerSheet = { small: 25, medium: 100, large: 500 };
  const colsPerSheet = { small: 10, medium: 15, large: 20 };

  const count = sheetCounts[size];
  const numRows = rowsPerSheet[size];
  const numCols = colsPerSheet[size];

  const sheetOrder: string[] = [];
  const sheets: Record<string, IWorksheetData> = {};

  for (let s = 1; s <= count; s++) {
    const sId = `sheet-bench-${s}`;
    sheetOrder.push(sId);

    const cellData: Record<number, Record<number, any>> = {};
    for (let r = 0; r < numRows; r++) {
      cellData[r] = {};
      for (let c = 0; c < numCols; c++) {
        if (r === 0) {
          cellData[r][c] = { v: `Header Col ${c + 1}`, s: "s_hdr" };
        } else if (c === 0) {
          cellData[r][c] = { v: `ID-${1000 + r}`, t: 1 };
        } else if (c === numCols - 1) {
          cellData[r][c] = { v: r * 100, f: `=B${r + 1}*10` };
        } else {
          cellData[r][c] = { v: Math.round(Math.random() * 10000) / 100, t: 2, s: "s_num" };
        }
      }
    }

    sheets[sId] = {
      id: sId,
      name: `Benchmark Sheet ${s}`,
      rowCount: Math.max(numRows, 100),
      columnCount: Math.max(numCols, 20),
      cellData,
      mergeData: [{ startRow: 0, endRow: 0, startColumn: 0, endColumn: 2 }],
      rowData: { 0: { h: 32 } },
      columnData: { 0: { w: 120 } },
      freeze: { xSplit: 0, ySplit: 1, startRow: 1, startColumn: 0 },
    };
  }

  return {
    id: `wb_bench_${size}_${Date.now()}`,
    unitId: `wb_bench_${size}_${Date.now()}`,
    name: `Benchmark Workbook (${size.toUpperCase()})`,
    appVersion: "0.2.15",
    locale: "enUS",
    sheetOrder,
    styles: {
      s_hdr: { bl: 1, fs: 11, bg: { rgb: "#e2e8f0" } },
      s_num: { n: { pattern: "$#,##0.00" } },
    },
    sheets,
  };
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    if (session.systemRole !== "ADMIN") {
      return NextResponse.json({ success: false, error: "Admin access required" }, { status: 403 });
    }

    const { size = "medium" } = (await req.json().catch(() => ({}))) as { size: "small" | "medium" | "large" };

    // 1. Measure Snapshot Generation
    const t0 = performance.now();
    const mockData = generateBenchmarkData(size);
    const genTimeMs = +(performance.now() - t0).toFixed(2);

    // 2. Measure JSON size & Checksum computation
    const tChecksum = performance.now();
    const { sizeBytes, checksum } = snapshotRepository.calculateChecksum(mockData);
    const checksumTimeMs = +(performance.now() - tChecksum).toFixed(2);

    // 3. Measure DB Workbook Creation & Write Latency
    const tWrite = performance.now();
    const { workbook, snapshot } = await workbookPersistenceService.createWorkbook({
      unitId: mockData.unitId,
      name: mockData.name,
      description: `Automated benchmark test (${size})`,
      initialData: mockData,
    });
    const dbWriteTimeMs = +(performance.now() - tWrite).toFixed(2);

    // 4. Measure Operation Append Latency
    const tOp = performance.now();
    await workbookPersistenceService.appendOperation({
      workbookId: workbook.id,
      commandId: "sheet.command.set-range-values",
      operationType: "MUTATION",
      payload: { cellValue: { 1: { 1: { v: "Benchmark Update" } } } },
      baseVersion: workbook.currentVersion,
    });
    const opAppendTimeMs = +(performance.now() - tOp).toFixed(2);

    // 5. Measure DB Read & Reload Latency
    const tRead = performance.now();
    const loaded = await workbookPersistenceService.loadWorkbook(workbook.id);
    const dbReadTimeMs = +(performance.now() - tRead).toFixed(2);

    // Clean up temporary benchmark record
    await workbookRepository.delete(workbook.id).catch(() => {});

    return NextResponse.json({
      success: true,
      size,
      metrics: {
        totalCellsEstimated:
          size === "small" ? 250 : size === "medium" ? 4500 : 50000,
        sheetsCount: mockData.sheetOrder.length,
        snapshotSizeBytes: sizeBytes,
        snapshotSizeFormatted: `${(sizeBytes / 1024).toFixed(2)} KB`,
        checksum,
        genTimeMs,
        checksumTimeMs,
        dbWriteTimeMs,
        opAppendTimeMs,
        dbReadTimeMs,
        totalRoundtripMs: +(genTimeMs + dbWriteTimeMs + opAppendTimeMs + dbReadTimeMs).toFixed(2),
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Benchmark execution failed" },
      { status: 500 }
    );
  }
}
