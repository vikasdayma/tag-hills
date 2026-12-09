export interface ApiInventoryItem {
  category: string;
  apiName: string;
  isAvailable: boolean;
  visibility: 'PUBLIC' | 'INTERNAL' | 'NOT AVAILABLE' | 'COMMUNITY ONLY';
  sourcePackage: string;
  currentProjectUsage: string;
  notes: string;
}

export const API_INVENTORY: ApiInventoryItem[] = [
  // 1. Workbook
  {
    category: 'Workbook',
    apiName: 'Workbook.getUnitId()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Returns the unique ID of the workbook instance',
  },
  {
    category: 'Workbook',
    apiName: 'Workbook.getName() / setName()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Gets or sets the display name of the workbook',
  },
  {
    category: 'Workbook',
    apiName: 'Workbook.getSnapshot()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Serializes entire workbook into raw IWorkbookData JSON snapshot',
  },
  {
    category: 'Workbook',
    apiName: 'Workbook.getWorksheets() / getSheets()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Returns map or array of all Worksheet model instances in workbook',
  },
  {
    category: 'Workbook',
    apiName: 'Workbook.getActiveSheet() / setActiveSheet()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Gets or sets current active worksheet tab',
  },
  {
    category: 'Workbook',
    apiName: 'Workbook.getStyles()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Returns Styles pool instance used for workbook-wide style indexing',
  },
  {
    category: 'Workbook',
    apiName: 'Workbook.getRev() / incrementRev() / setRev()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Revision numbering for collaborative sync tracking',
  },

  // 2. Worksheet
  {
    category: 'Worksheet',
    apiName: 'Worksheet.getSheetId() / getName()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Returns worksheet unique sheet ID and display title',
  },
  {
    category: 'Worksheet',
    apiName: 'Worksheet.getRowCount() / getColumnCount()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Total grid dimensions defined for worksheet (defaults: 1000 rows, 20 cols)',
  },
  {
    category: 'Worksheet',
    apiName: 'Worksheet.getLastRowWithContent() / getLastColumnWithContent()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Calculates the bounding used range with non-empty cell data',
  },
  {
    category: 'Worksheet',
    apiName: 'Worksheet.getFreeze()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Returns freeze configuration { xSplit, ySplit, startRow, startColumn }',
  },
  {
    category: 'Worksheet',
    apiName: 'Worksheet.isSheetHidden() / getTabColor()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Gets tab visibility and custom tab RGB highlight color',
  },
  {
    category: 'Worksheet',
    apiName: 'Worksheet.getCellMatrix()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Returns Matrix data structure holding sparse cell objects',
  },

  // 3. Cell
  {
    category: 'Cell',
    apiName: 'Worksheet.getCell(row, col)',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Returns ICellData object { v: value, t: CellValueType, f: formula, s: styleId, p: custom }',
  },
  {
    category: 'Cell',
    apiName: 'Worksheet.getCellRaw(row, col)',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Returns raw cell data prior to any formula or style interceptor resolution',
  },
  {
    category: 'Cell',
    apiName: 'SetRangeValuesCommand',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/sheets',
    currentProjectUsage: 'Inspector Active',
    notes: 'Standard command to set cell values / formulas / styles across ranges',
  },

  // 4. Range
  {
    category: 'Range',
    apiName: 'Worksheet.getRange(startRow, startCol, endRow, endCol)',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Instantiates Range model wrapping bounding box with helper getters/setters',
  },
  {
    category: 'Range',
    apiName: 'Range.getValues() / getMatrix() / getMatrixObject()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Retrieves matrix of raw and calculated values in 2D array format',
  },
  {
    category: 'Range',
    apiName: 'Range.getA1Notation()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Returns standard spreadsheet string (e.g. A1:B10)',
  },

  // 5. Row
  {
    category: 'Row',
    apiName: 'Worksheet.getRowHeight(row) / getRowManager()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Row height lookup and row manager for custom dimension overrides',
  },
  {
    category: 'Row',
    apiName: 'SetRowHeightCommand / InsertRowCommand / RemoveRowCommand',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/sheets',
    currentProjectUsage: 'Inspector Active',
    notes: 'Mutation commands for row resizing, insertion, and deletion',
  },

  // 6. Column
  {
    category: 'Column',
    apiName: 'Worksheet.getColumnWidth(col) / getColumnManager()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Column width lookup and manager for custom dimension overrides',
  },
  {
    category: 'Column',
    apiName: 'SetColWidthCommand / InsertColCommand / RemoveColCommand',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/sheets',
    currentProjectUsage: 'Inspector Active',
    notes: 'Mutation commands for column resizing, insertion, and deletion',
  },

  // 7. Style
  {
    category: 'Style',
    apiName: 'Workbook.getStyles().get(styleId)',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Resolves style ID string into IStyleData object (ff, fs, it, bl, bg, bd, cl, va, ht, tb, tr)',
  },
  {
    category: 'Style',
    apiName: 'SetStyleCommand / SetBoldCommand / SetBackgroundColorCommand',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/sheets',
    currentProjectUsage: 'Inspector Active',
    notes: 'Commands to mutate formatting attributes across selections',
  },
  {
    category: 'Style',
    apiName: 'NumfmtService / @univerjs/engine-numfmt',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/engine-numfmt',
    currentProjectUsage: 'Inspector Active',
    notes: 'Pattern-based numeric formatting (currency, percent, date, custom)',
  },

  // 8. Formula
  {
    category: 'Formula',
    apiName: 'UniverFormulaEnginePlugin / FormulaEngine',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/engine-formula',
    currentProjectUsage: 'Inspector Active',
    notes: 'Core calculation DAG engine supporting synchronous & asynchronous formulas',
  },
  {
    category: 'Formula',
    apiName: 'IFunctionService.registerExecutors()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/engine-formula',
    currentProjectUsage: 'Inspector Active',
    notes: 'Allows registering custom formula functions into the formula evaluator',
  },
  {
    category: 'Formula',
    apiName: 'IDependencyManagerService',
    isAvailable: true,
    visibility: 'INTERNAL',
    sourcePackage: '@univerjs/engine-formula',
    currentProjectUsage: 'Inspector Active',
    notes: 'Internal dependency graph tracking cell calculation order',
  },

  // 9. Merge
  {
    category: 'Merge',
    apiName: 'Worksheet.getMergeData()',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Returns array of IRange descriptors representing all active cell merges',
  },
  {
    category: 'Merge',
    apiName: 'AddWorksheetMergeCommand / RemoveWorksheetMergeCommand',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/sheets',
    currentProjectUsage: 'Inspector Active',
    notes: 'Commands to merge or unmerge cell ranges',
  },

  // 10. Filter
  {
    category: 'Filter',
    apiName: '@univerjs/sheets-filter (FilterPlugin / FilterModel)',
    isAvailable: false,
    visibility: 'NOT AVAILABLE',
    sourcePackage: '@univerjs/sheets-filter (Not Installed)',
    currentProjectUsage: 'None',
    notes: 'Not installed in current package.json. Filter UI/engine requires adding @univerjs/sheets-filter',
  },

  // 11. Validation
  {
    category: 'Validation',
    apiName: '@univerjs/sheets-data-validation (DataValidationService)',
    isAvailable: false,
    visibility: 'NOT AVAILABLE',
    sourcePackage: '@univerjs/sheets-data-validation (Not Installed)',
    currentProjectUsage: 'None',
    notes: 'Not installed in current package.json. Data validation requires adding @univerjs/sheets-data-validation',
  },

  // 12. Named Range
  {
    category: 'Named Range',
    apiName: 'InsertDefinedNameCommand / SetDefinedNameCommand',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/sheets',
    currentProjectUsage: 'Inspector Active',
    notes: 'Workbook-level defined names / named ranges referenced in formulas',
  },

  // 13. Chart
  {
    category: 'Chart',
    apiName: '@univerjs/sheets-drawing / @univerjs/sheets-chart',
    isAvailable: false,
    visibility: 'NOT AVAILABLE',
    sourcePackage: '@univerjs/sheets-drawing (Not Installed)',
    currentProjectUsage: 'None',
    notes: 'Drawing & chart plugins not installed in current package.json dependencies',
  },

  // 14. Image
  {
    category: 'Image',
    apiName: '@univerjs/sheets-drawing (Image Layer)',
    isAvailable: false,
    visibility: 'NOT AVAILABLE',
    sourcePackage: '@univerjs/sheets-drawing (Not Installed)',
    currentProjectUsage: 'None',
    notes: 'Floating image / drawing layer not installed in current package.json dependencies',
  },

  // 15. Command
  {
    category: 'Command',
    apiName: 'ICommandService.executeCommand(id, params)',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Executes registered command via command bus with undo/redo stack dispatch',
  },
  {
    category: 'Command',
    apiName: 'ICommandService.syncExecuteCommand(id, params)',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Synchronously dispatches mutations bypassing async queues',
  },
  {
    category: 'Command',
    apiName: 'ICommandService._commandRegistry (CommandRegistry)',
    isAvailable: true,
    visibility: 'INTERNAL',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Internal map of all registered commands, mutations, and operations',
  },

  // 16. Event
  {
    category: 'Event',
    apiName: 'ICommandService.onCommandExecuted((commandInfo) => ...)',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Global event hook triggered whenever any mutation or command finishes executing',
  },
  {
    category: 'Event',
    apiName: 'Workbook.activeSheet$ / sheetCreated$ / sheetDisposed$',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'RxJS Observable event streams for worksheet lifecycle state changes',
  },

  // 17. Plugin
  {
    category: 'Plugin',
    apiName: 'Univer.registerPlugin(PluginClass, options)',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'DI injector registration for plugin extensions and services',
  },

  // 18. Serialization
  {
    category: 'Serialization',
    apiName: 'Workbook.getSnapshot() (IWorkbookData)',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Standard JSON export method containing entire workbook state tree for persistence',
  },
  {
    category: 'Serialization',
    apiName: 'Worksheet.getSnapshot() (IWorksheetData)',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Serializes individual worksheet data matrix, row/col overrides, and merges',
  },

  // 19. Undo/Redo
  {
    category: 'Undo/Redo',
    apiName: 'LocalUndoRedoService / IUndoRedoService',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/core',
    currentProjectUsage: 'Inspector Active',
    notes: 'Command-pair based undo/redo stack manager maintained in runtime memory',
  },

  // 20. Protection
  {
    category: 'Protection',
    apiName: 'WorksheetPermissionService / RangeProtectionService',
    isAvailable: true,
    visibility: 'PUBLIC',
    sourcePackage: '@univerjs/sheets',
    currentProjectUsage: 'Inspector Active',
    notes: 'Configures sheet lock and cell range edit permissions',
  },

  // 21. Collaboration
  {
    category: 'Collaboration',
    apiName: '@univerjs/protocol & @univerjs/rpc (OT / Mutation Stream)',
    isAvailable: true,
    visibility: 'INTERNAL',
    sourcePackage: '@univerjs/protocol',
    currentProjectUsage: 'Transitive',
    notes: 'Protobuf / RPC mutation schemas for real-time collaborative editing websocket syncing',
  },
];
