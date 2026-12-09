import { IWorkbookData, AppendOperationDto } from "../types";

export const PERSISTENT_COMMAND_WHITELIST = new Set([
  // Cell Values & Core Mutations
  "sheet.command.set-range-values",
  "sheet.mutation.set-range-values",
  "sheet.command.set-style",
  "sheet.mutation.set-style",

  // Font & Typography
  "sheet.command.set-range-bold",
  "sheet.command.set-bold",
  "sheet.command.set-range-italic",
  "sheet.command.set-italic",
  "sheet.command.set-range-underline",
  "sheet.command.set-underline",
  "sheet.command.set-range-stroke",
  "sheet.command.set-stroke",
  "sheet.command.set-range-fontsize",
  "sheet.command.set-font-size",
  "sheet.command.set-range-font-family",
  "sheet.command.set-font-family",

  // Colors & Fills
  "sheet.command.set-range-text-color",
  "sheet.command.set-text-color",
  "sheet.command.reset-text-color",
  "sheet.command.set-background-color",
  "sheet.command.reset-background-color",

  // Borders
  "sheet.command.set-border-basic",
  "sheet.command.set-border",
  "sheet.command.set-border-color",
  "sheet.command.set-border-position",
  "sheet.command.set-border-style",

  // Alignment & Wrapping
  "sheet.command.set-horizontal-text-align",
  "sheet.command.set-vertical-text-align",
  "sheet.command.set-text-wrap",
  "sheet.command.set-text-rotation",

  // Number Formatting
  "sheet.command.set-numfmt-value",
  "sheet.mutation.set-numfmt-mutation",
  "sheet.mutation.remove-numfmt-mutation",

  // Layout & Merges
  "sheet.command.add-worksheet-merge",
  "sheet.command.add-worksheet-merge-all",
  "sheet.command.add-worksheet-merge-horizontal",
  "sheet.command.add-worksheet-merge-vertical",
  "sheet.command.remove-worksheet-merge",
  "sheet.mutation.add-worksheet-merge",
  "sheet.mutation.remove-worksheet-merge",

  // Dimensions & Freeze Panes
  "sheet.command.set-row-height",
  "sheet.command.set-col-width",
  "sheet.mutation.set-row-height",
  "sheet.mutation.set-col-width",
  "sheet.mutation.set-worksheet-row-height",
  "sheet.mutation.set-worksheet-col-width",
  "sheet.command.set-rows-hidden",
  "sheet.mutation.set-row-hidden",
  "sheet.mutation.set-row-visible",
  "sheet.command.set-col-hidden",
  "sheet.mutation.set-col-hidden",
  "sheet.mutation.set-col-visible",
  "sheet.command.set-frozen",
  "sheet.command.set-frozen-cancel",
  "sheet.command.cancel-frozen",
  "sheet.command.set-row-frozen",
  "sheet.command.set-col-frozen",
  "sheet.command.set-selection-frozen",
  "sheet.mutation.set-frozen",

  // Rows & Columns Insert/Delete
  "sheet.command.insert-row",
  "sheet.command.insert-row-before",
  "sheet.command.insert-row-after",
  "sheet.mutation.insert-row",
  "sheet.command.remove-row",
  "sheet.mutation.remove-row",
  "sheet.command.remove-row-confirm",
  "sheet.command.insert-col",
  "sheet.command.insert-col-before",
  "sheet.command.insert-col-after",
  "sheet.mutation.insert-col",
  "sheet.command.remove-col",
  "sheet.mutation.remove-col",
  "sheet.command.remove-col-confirm",

  // Worksheets & Sheets
  "sheet.command.insert-sheet",
  "sheet.mutation.insert-sheet",
  "sheet.command.remove-sheet",
  "sheet.mutation.remove-sheet",
  "sheet.command.remove-sheet-confirm",
  "sheet.command.set-worksheet-name",
  "sheet.mutation.set-worksheet-name",
  "sheet.command.set-worksheet-order",
  "sheet.mutation.set-worksheet-order",
  "sheet.command.set-worksheet-hidden",
  "sheet.mutation.set-worksheet-hidden",
  "sheet.command.set-worksheet-show",
  "sheet.command.set-tab-color",
  "sheet.mutation.set-tab-color",

  // Clear / Copy / Paste Operations
  "sheet.command.clear-selection-all",
  "sheet.command.clear-selection-content",
  "sheet.command.clear-selection-format",
  "sheet.command.auto-clear-content",
  "sheet.command.paste-value",
  "sheet.command.paste-format",
  "sheet.command.paste-besides-border",
  "sheet.command.paste-col-width",
  "univer.command.paste",
]);

export class UniverAdapter {
  /**
   * Extract clean serializable IWorkbookData from a live Univer Workbook instance
   */
  extractSnapshot(univerWorkbook: any): IWorkbookData {
    if (!univerWorkbook) {
      throw new Error("Cannot extract snapshot from null Univer Workbook");
    }

    if (typeof univerWorkbook.getSnapshot === "function") {
      const snap = univerWorkbook.getSnapshot();
      return {
        id: snap.id || univerWorkbook.getUnitId?.() || "wb_default",
        unitId: snap.id || univerWorkbook.getUnitId?.() || "wb_default",
        name: snap.name || univerWorkbook.getName?.() || "Untitled Workbook",
        appVersion: snap.appVersion || "0.2.15",
        locale: snap.locale || "enUS",
        sheetOrder: snap.sheetOrder || Object.keys(snap.sheets || {}),
        styles: snap.styles || {},
        sheets: snap.sheets || {},
        resources: snap.resources || [],
      };
    }

    throw new Error("Provided object does not expose Univer getSnapshot() API");
  }

  /**
   * Check if a captured command is a persistent mutation vs ephemeral UI action
   */
  isPersistentCommand(commandInfo: { id: string; type?: number; params?: any }): boolean {
    if (!commandInfo || !commandInfo.id) return false;
    return PERSISTENT_COMMAND_WHITELIST.has(commandInfo.id);
  }

  /**
   * Format captured Univer command into AppendOperationDto
   */
  formatOperation(
    commandInfo: { id: string; type?: number; params?: any },
    workbookId: string,
    baseVersion: number,
    actor?: string
  ): AppendOperationDto {
    let operationType: "MUTATION" | "COMMAND" | "OPERATION" = "MUTATION";
    if (commandInfo.type === 0) operationType = "COMMAND";
    else if (commandInfo.type === 2) operationType = "OPERATION";

    return {
      workbookId,
      commandId: commandInfo.id,
      operationType,
      payload: commandInfo.params || {},
      baseVersion,
      actor: actor || "local-developer",
    };
  }
}

export const univerAdapter = new UniverAdapter();
