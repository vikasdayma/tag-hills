import { workbookPersistenceService } from "../src/lib/persistence/services/workbook-persistence.service.js";

async function test() {
  const id = "e2aed694-6b0c-4051-9735-73b6439d8dfe";
  try {
    const res = await workbookPersistenceService.loadWorkbook(id);
    console.log("Success! Workbook loaded. Name:", res.workbook?.name);
    console.log("Sheets count:", Object.keys(res.reconstructedData?.sheets || {}).length);
  } catch (err) {
    console.error("loadWorkbook error:", err);
  }
}

test();
