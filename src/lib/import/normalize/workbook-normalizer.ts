import { IWorkbookData, IWorksheetData } from "../../persistence/types";

export function normalizeWorkbookData(
  partial: Partial<IWorkbookData>,
  defaultName: string = "Imported Workbook"
): IWorkbookData {
  const unitId = partial.unitId || partial.id || `wb_imported_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const name = partial.name?.trim() || defaultName;

  const rawSheets = partial.sheets || {};
  const normalizedSheets: Record<string, IWorksheetData> = {};
  let sheetOrder = Array.isArray(partial.sheetOrder) ? [...partial.sheetOrder] : [];

  if (Object.keys(rawSheets).length === 0) {
    const defaultSheetId = "sheet-1";
    normalizedSheets[defaultSheetId] = {
      id: defaultSheetId,
      name: "Sheet1",
      rowCount: 1000,
      columnCount: 26,
      cellData: {},
      rowData: {},
      columnData: {},
      mergeData: [],
    };
    sheetOrder = [defaultSheetId];
  } else {
    for (const [key, rawSheet] of Object.entries(rawSheets)) {
      const sheetId = rawSheet.id || key;
      const rowCount = Math.max(rawSheet.rowCount || 100, 100);
      const columnCount = Math.max(rawSheet.columnCount || 26, 26);

      normalizedSheets[sheetId] = {
        id: sheetId,
        name: rawSheet.name || `Sheet${Object.keys(normalizedSheets).length + 1}`,
        rowCount,
        columnCount,
        cellData: rawSheet.cellData || {},
        rowData: rawSheet.rowData || {},
        columnData: rawSheet.columnData || {},
        mergeData: Array.isArray(rawSheet.mergeData) ? rawSheet.mergeData : [],
        tabColor: rawSheet.tabColor || undefined,
        hidden: rawSheet.hidden || 0,
        freeze: rawSheet.freeze || { xSplit: 0, ySplit: 0, startRow: -1, startColumn: -1 },
      };

      if (!sheetOrder.includes(sheetId)) {
        sheetOrder.push(sheetId);
      }
    }
  }

  // Filter out any sheetOrder entries that don't exist in normalizedSheets
  sheetOrder = sheetOrder.filter((id) => !!normalizedSheets[id]);

  return {
    id: unitId,
    unitId,
    name,
    appVersion: partial.appVersion || "0.2.15",
    locale: partial.locale || "enUS",
    sheetOrder,
    styles: partial.styles || {},
    sheets: normalizedSheets,
    resources: partial.resources || [],
  };
}
