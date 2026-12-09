import { workbookPersistenceService } from "../persistence/services/workbook-persistence.service";
import { workbookRepository } from "../persistence/repositories/workbook.repository";
import { IWorkbookData } from "../persistence/types";

export const SEED_WORKBOOK_DATA: IWorkbookData = {
  id: "wb_lab_master_seed",
  unitId: "wb_lab_master_seed",
  name: "Laboratory Master Enterprise Spreadsheet",
  appVersion: "0.2.15",
  locale: "enUS",
  sheetOrder: ["sheet-sales", "sheet-employees", "sheet-summary"],
  styles: {
    s_header: {
      bl: 1,
      fs: 11,
      ff: "Segoe UI",
      bg: { rgb: "#1e293b" }, // slate-800
      cl: { rgb: "#f8fafc" },
      ht: 2, // center
      va: 2, // center
      bd: {
        b: { s: 1, cl: { rgb: "#64748b" } },
        t: { s: 1, cl: { rgb: "#64748b" } },
      },
    },
    s_currency: {
      fs: 11,
      ht: 3, // right
      cl: { rgb: "#0f172a" },
      n: { pattern: "$#,##0.00" },
    },
    s_percent: {
      fs: 11,
      ht: 3,
      cl: { rgb: "#0369a1" },
      n: { pattern: "0.0%" },
    },
    s_total: {
      bl: 1,
      fs: 11,
      bg: { rgb: "#fef9c3" }, // yellow-100
      cl: { rgb: "#854d0e" },
      ht: 3,
      bd: {
        t: { s: 1, cl: { rgb: "#ca8a04" } },
        b: { s: 2, cl: { rgb: "#ca8a04" } },
      },
      n: { pattern: "$#,##0.00" },
    },
    s_badge_active: {
      bl: 1,
      it: 1,
      fs: 10,
      bg: { rgb: "#dcfce7" },
      cl: { rgb: "#15803d" },
      ht: 2,
    },
  },
  sheets: {
    "sheet-sales": {
      id: "sheet-sales",
      name: "Sales Performance",
      rowCount: 100,
      columnCount: 20,
      tabColor: "#10b981",
      freeze: { xSplit: 0, ySplit: 2, startRow: 2, startColumn: 0 },
      mergeData: [
        { startRow: 0, endRow: 0, startColumn: 0, endColumn: 5 }, // Title banner
      ],
      rowData: {
        0: { h: 38 },
        1: { h: 28 },
      },
      columnData: {
        0: { w: 120 },
        1: { w: 160 },
        2: { w: 140 },
        3: { w: 140 },
        4: { w: 120 },
        5: { w: 140 },
      },
      cellData: {
        0: {
          0: { v: "Q3 REGIONAL SALES & REVENUE REPORT", s: "s_header" },
        },
        1: {
          0: { v: "Region Code", s: "s_header" },
          1: { v: "Territory Name", s: "s_header" },
          2: { v: "Target Revenue", s: "s_header" },
          3: { v: "Actual Revenue", s: "s_header" },
          4: { v: "Growth Rate", s: "s_header" },
          5: { v: "Performance", s: "s_header" },
        },
        2: {
          0: { v: "REG-NORTH", s: "s_badge_active" },
          1: { v: "North America - East" },
          2: { v: 500000, s: "s_currency" },
          3: { v: 580000, s: "s_currency" },
          4: { v: 0.16, s: "s_percent" },
          5: { v: "Exceeded Target", s: "s_badge_active" },
        },
        3: {
          0: { v: "REG-WEST", s: "s_badge_active" },
          1: { v: "North America - West" },
          2: { v: 450000, s: "s_currency" },
          3: { v: 490000, s: "s_currency" },
          4: { v: 0.088, s: "s_percent" },
          5: { v: "Exceeded Target", s: "s_badge_active" },
        },
        4: {
          0: { v: "REG-EMEA", s: "s_badge_active" },
          1: { v: "Europe & Middle East" },
          2: { v: 600000, s: "s_currency" },
          3: { v: 620000, s: "s_currency" },
          4: { v: 0.033, s: "s_percent" },
          5: { v: "Met Target", s: "s_badge_active" },
        },
        5: {
          0: { v: "REG-APAC", s: "s_badge_active" },
          1: { v: "Asia Pacific & Japan" },
          2: { v: 400000, s: "s_currency" },
          3: { v: 460000, s: "s_currency" },
          4: { v: 0.15, s: "s_percent" },
          5: { v: "Exceeded Target", s: "s_badge_active" },
        },
        6: {
          0: { v: "TOTAL CONSOLIDATED", s: "s_total" },
          1: { v: "" },
          2: { v: 1950000, f: "=SUM(C3:C6)", s: "s_total" },
          3: { v: 2150000, f: "=SUM(D3:D6)", s: "s_total" },
          4: { v: 0.102, f: "=(D7-C7)/C7", s: "s_percent" },
          5: { v: "Strong Quarter", s: "s_badge_active" },
        },
      },
    },
    "sheet-employees": {
      id: "sheet-employees",
      name: "Employees & Payroll",
      rowCount: 100,
      columnCount: 15,
      tabColor: "#3b82f6",
      freeze: { xSplit: 0, ySplit: 1, startRow: 1, startColumn: 0 },
      mergeData: [],
      rowData: { 0: { h: 30 } },
      columnData: {
        0: { w: 120 },
        1: { w: 140 },
        2: { w: 140 },
        3: { w: 160 },
        4: { w: 140 },
      },
      cellData: {
        0: {
          0: { v: "Emp ID", s: "s_header" },
          1: { v: "First Name", s: "s_header" },
          2: { v: "Last Name", s: "s_header" },
          3: { v: "Department", s: "s_header" },
          4: { v: "Annual Salary", s: "s_header" },
        },
        1: {
          0: { v: "EMP-001", s: "s_badge_active" },
          1: { v: "Alex" },
          2: { v: "Rivera" },
          3: { v: "Engineering" },
          4: { v: 185000, s: "s_currency" },
        },
        2: {
          0: { v: "EMP-002", s: "s_badge_active" },
          1: { v: "Sarah" },
          2: { v: "Chen" },
          3: { v: "Product" },
          4: { v: 165000, s: "s_currency" },
        },
        3: {
          0: { v: "EMP-003", s: "s_badge_active" },
          1: { v: "Marcus" },
          2: { v: "Vance" },
          3: { v: "Engineering" },
          4: { v: 175000, s: "s_currency" },
        },
        4: {
          0: { v: "EMP-004", s: "s_badge_active" },
          1: { v: "Elena" },
          2: { v: "Rostova" },
          3: { v: "Sales" },
          4: { v: 140000, s: "s_currency" },
        },
        5: {
          0: { v: "AVERAGE SALARY", s: "s_total" },
          1: { v: "" },
          2: { v: "" },
          3: { v: "" },
          4: { v: 166250, f: "=AVERAGE(E2:E5)", s: "s_total" },
        },
      },
    },
    "sheet-summary": {
      id: "sheet-summary",
      name: "Executive Summary",
      rowCount: 50,
      columnCount: 10,
      tabColor: "#8b5cf6",
      freeze: { xSplit: 0, ySplit: 1, startRow: 1, startColumn: 0 },
      cellData: {
        0: {
          0: { v: "Metric Category", s: "s_header" },
          1: { v: "Value (USD)", s: "s_header" },
          2: { v: "Status", s: "s_header" },
        },
        1: {
          0: { v: "Total Gross Revenue" },
          1: { v: 2150000, s: "s_currency" },
          2: { v: "On Track", s: "s_badge_active" },
        },
        2: {
          0: { v: "Total Payroll Expenditure" },
          1: { v: 665000, s: "s_currency" },
          2: { v: "Within Budget", s: "s_badge_active" },
        },
        3: {
          0: { v: "Net Operating Margin" },
          1: { v: 1485000, f: "=B2-B3", s: "s_total" },
          2: { v: "Excellent", s: "s_badge_active" },
        },
      },
    },
  },
};

export async function seedLaboratoryDatabase() {
  console.log("=================================================");
  console.log("SEEDING UNIVER LABORATORY DATABASE (PostgreSQL)");
  console.log("=================================================");

  // Clean up previous seed if exists
  const existing = await workbookRepository.findByUnitId(SEED_WORKBOOK_DATA.unitId!);
  if (existing) {
    console.log(`Cleaning up existing seed workbook ${existing.id}...`);
    await workbookRepository.delete(existing.id);
  }

  const result = await workbookPersistenceService.createWorkbook({
    unitId: SEED_WORKBOOK_DATA.unitId,
    name: SEED_WORKBOOK_DATA.name,
    description: "Production-grade reference workbook for Univer persistence laboratory",
    initialData: SEED_WORKBOOK_DATA,
  });

  console.log("✔ Master Seed Workbook Created Successfully!");
  console.log(`- Database UUID:    ${result.workbook.id}`);
  console.log(`- Univer Unit ID:   ${result.workbook.unitId}`);
  console.log(`- Initial Version:  V${result.version.versionNumber}`);
  console.log(`- Snapshot ID:      ${result.snapshot.id}`);
  console.log(`- Snapshot Size:    ${(result.snapshot.sizeBytes / 1024).toFixed(2)} KB`);
  console.log(`- SHA-256 Checksum: ${result.snapshot.checksum}`);
  console.log("=================================================");
  return result;
}

if (require.main === module) {
  seedLaboratoryDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Seed execution failed:", err);
      process.exit(1);
    });
}
