/**
 * Mutation Serialization and Sanitization Boundary
 * 
 * Guarantees that only persistent mutation commands generate persistence operations,
 * and that all operation payloads are strictly sanitized, plain JSON-serializable structures
 * with ZERO circular references or RxJS/Univer runtime internal objects.
 */

const PERSISTENT_MUTATION_COMMANDS = new Set<string>([
  // Cell Values and Direct Edits
  "sheet.command.set-range-values",
  "sheet.mutation.set-range-values",
  "sheet.command.clear-selection-all",
  "sheet.command.clear-selection-content",
  "sheet.command.auto-clear-content",
  
  // Cell Formatting & Styles
  "sheet.command.set-style",
  "sheet.mutation.set-style",
  "sheet.command.set-range-style",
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
  "sheet.command.set-range-text-color",
  "sheet.command.set-text-color",
  "sheet.command.reset-text-color",
  "sheet.command.set-background-color",
  "sheet.command.reset-background-color",
  "sheet.command.set-border-basic",
  "sheet.command.set-border",
  "sheet.command.set-border-color",
  "sheet.command.set-border-position",
  "sheet.command.set-border-style",
  "sheet.command.set-horizontal-text-align",
  "sheet.command.set-vertical-text-align",
  "sheet.command.set-text-wrap",
  "sheet.command.set-numfmt-value",
  "sheet.mutation.set.numfmt",
  "sheet.mutation.set-numfmt-mutation",
  
  // Cut / Copy / Paste / Move / Auto-Fill
  "sheet.command.paste",
  "sheet.command.paste-short-key",
  "sheet.command.paste-value",
  "sheet.command.paste-format",
  "sheet.command.paste-besides-border",
  "sheet.command.paste-col-width",
  "univer.command.paste",
  "sheet.command.auto-fill",
  "sheet.command.refill",
  "sheet.command.clear-selection-format",
  "sheet.command.move-range",
  "sheet.mutation.move-range",

  // Worksheet Operations
  "sheet.command.insert-sheet",
  "sheet.mutation.insert-sheet",
  "sheet.command.remove-sheet",
  "sheet.mutation.remove-sheet",
  "sheet.command.set-worksheet-name",
  "sheet.mutation.set-worksheet-name",
  "sheet.command.set-worksheet-order",
  "sheet.mutation.set-worksheet-order",

  // Row & Column Operations
  "sheet.command.insert-row",
  "sheet.mutation.insert-row",
  "sheet.command.remove-row",
  "sheet.mutation.remove-row",
  "sheet.command.insert-col",
  "sheet.mutation.insert-col",
  "sheet.command.remove-col",
  "sheet.mutation.remove-col",
  "sheet.command.set-row-height",
  "sheet.mutation.set-row-height",
  "sheet.command.set-col-width",
  "sheet.mutation.set-col-width",

  // Merging & Freezing
  "sheet.command.add-range-merge",
  "sheet.mutation.add-range-merge",
  "sheet.command.remove-range-merge",
  "sheet.mutation.remove-range-merge",
  "sheet.command.set-freeze",
  "sheet.mutation.set-freeze",
  "sheet.command.cancel-freeze",
  "sheet.mutation.cancel-freeze",
]);

const NON_PERSISTENT_PATTERNS = [
  "selection",
  "editor",
  "scroll",
  "zoom",
  "focus",
  "blur",
  "hover",
  "pointer",
  "render",
  "theme",
  "formula-calculation",
  "doc.operation",
  "text-selection",
];

/**
 * Determine if a command represents a persistent workbook mutation
 */
export function isPersistentMutationCommand(commandId: string): boolean {
  if (!commandId) return false;
  
  // Check exact allowlist
  if (PERSISTENT_MUTATION_COMMANDS.has(commandId)) return true;

  // Reject known UI / Selection / Navigation patterns
  for (const pattern of NON_PERSISTENT_PATTERNS) {
    if (commandId.toLowerCase().includes(pattern)) {
      return false;
    }
  }

  // Check prefix / suffix heuristics for custom or composite sheet mutations
  if (commandId.startsWith("sheet.command.set-") || commandId.startsWith("sheet.mutation.set-")) {
    return true;
  }

  return false;
}

/**
 * Deeply clone an object, stripping circular references, functions, DOM nodes,
 * RxJS subscriptions, and internal properties (_finalizers, _parentage, etc.).
 */
export function deepSanitizeJson(value: any, seen = new WeakSet()): any {
  if (value === null || value === undefined) return value;

  const type = typeof value;
  if (type === "string" || type === "number" || type === "boolean") {
    return value;
  }

  if (type === "bigint") {
    return Number(value);
  }

  if (type === "function" || type === "symbol") {
    return undefined;
  }

  // Check for DOM nodes or Window objects
  if (typeof window !== "undefined" && (value instanceof Node || value === window)) {
    return undefined;
  }

  if (type === "object") {
    // Avoid circular loops
    if (seen.has(value)) {
      return undefined;
    }
    seen.add(value);

    // Arrays
    if (Array.isArray(value)) {
      const sanitizedArray: any[] = [];
      for (const item of value) {
        const sanitizedItem = deepSanitizeJson(item, seen);
        if (sanitizedItem !== undefined) {
          sanitizedArray.push(sanitizedItem);
        }
      }
      return sanitizedArray;
    }

    // Check for internal RxJS / Subscription / Disposables signatures
    if (
      value._finalizers ||
      value._parentage ||
      value._subscriptions ||
      value._subscribers ||
      typeof value.subscribe === "function" ||
      typeof value.unsubscribe === "function"
    ) {
      return undefined;
    }

    // Plain objects or dictionary mappings
    const sanitizedObj: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      // Skip private / runtime internal properties
      if (k.startsWith("_") || k.startsWith("$") || k === "injector" || k === "context" || k === "disposables") {
        continue;
      }
      const sanitizedChild = deepSanitizeJson(v, seen);
      if (sanitizedChild !== undefined) {
        sanitizedObj[k] = sanitizedChild;
      }
    }
    return sanitizedObj;
  }

  return undefined;
}

/**
 * Sanitize and extract only the relevant, JSON-serializable parameters of a mutation
 */
export function serializeMutationPayload(
  commandId: string,
  rawParams: any,
  workbook?: any,
  selectionsService?: any
): Record<string, any> | null {
  if (!rawParams || typeof rawParams !== "object") {
    return {};
  }

  try {
    // 1. Extract pure parameters based on command type
    const extracted: Record<string, any> = {};

    if (rawParams.unitId) extracted.unitId = String(rawParams.unitId);
    if (rawParams.subUnitId) extracted.subUnitId = String(rawParams.subUnitId);
    if (rawParams.sheetId) extracted.sheetId = String(rawParams.sheetId);

    // Cell values / matrix updates
    if (rawParams.cellValue !== undefined) {
      extracted.cellValue = deepSanitizeJson(rawParams.cellValue);
    }
    if (rawParams.value !== undefined) {
      extracted.value = deepSanitizeJson(rawParams.value);
    }

    // Ranges / selections
    if (rawParams.range !== undefined) {
      extracted.range = deepSanitizeJson(rawParams.range);
    }
    if (rawParams.ranges !== undefined) {
      extracted.ranges = deepSanitizeJson(rawParams.ranges);
    }

    // If range is missing for styling/range commands, extract from active selections
    if (!extracted.range && !extracted.ranges && selectionsService) {
      try {
        const allSelections = selectionsService.getCurrentSelections?.();
        if (Array.isArray(allSelections) && allSelections.length > 0) {
          const ranges = allSelections.map((s: any) => s.range).filter(Boolean);
          if (ranges.length > 1) {
            extracted.ranges = deepSanitizeJson(ranges);
          } else if (ranges.length === 1) {
            extracted.range = deepSanitizeJson(ranges[0]);
          }
        } else {
          const lastSel =
            selectionsService.getCurrentLastSelection?.() ||
            selectionsService.getCurrentSelections?.()?.[0];
          if (lastSel?.range) {
            extracted.range = deepSanitizeJson(lastSel.range);
          }
        }
      } catch {
        // Safe fallback
      }
    }

    // Worksheet metadata
    if (rawParams.sheet !== undefined) {
      extracted.sheet = deepSanitizeJson(rawParams.sheet);
    }
    if (rawParams.name !== undefined) {
      extracted.name = String(rawParams.name);
    }

    // Row / Col / Dimensions
    if (rawParams.row !== undefined) extracted.row = Number(rawParams.row);
    if (rawParams.col !== undefined) extracted.col = Number(rawParams.col);
    if (rawParams.column !== undefined) extracted.column = Number(rawParams.column);
    if (rawParams.height !== undefined) extracted.height = Number(rawParams.height);
    if (rawParams.width !== undefined) extracted.width = Number(rawParams.width);
    if (rawParams.count !== undefined) extracted.count = Number(rawParams.count);

    // Fallback: merge any other plain keys
    for (const [key, val] of Object.entries(rawParams)) {
      if (
        !key.startsWith("_") &&
        !key.startsWith("$") &&
        key !== "injector" &&
        key !== "context" &&
        extracted[key] === undefined
      ) {
        const sanitized = deepSanitizeJson(val);
        if (sanitized !== undefined) {
          extracted[key] = sanitized;
        }
      }
    }

    // Include workbook styles snapshot
    try {
      if (workbook) {
        if (typeof workbook.save === "function") {
          const snap = workbook.save();
          if (snap && snap.styles) {
            extracted.workbookStyles = deepSanitizeJson(snap.styles);
          }
        } else if (typeof workbook.getStyles === "function") {
          const sObj = workbook.getStyles()?.toJSON?.();
          if (sObj) {
            extracted.workbookStyles = deepSanitizeJson(sObj);
          }
        } else if (typeof workbook.getSnapshot === "function") {
          const snap = workbook.getSnapshot();
          if (snap && snap.styles) {
            extracted.workbookStyles = deepSanitizeJson(snap.styles);
          }
        }
      }
    } catch {
      // Ignore styles extraction failure safely
    }

    // Final safety test: verify JSON.stringify succeeds
    JSON.stringify(extracted);
    return extracted;
  } catch (err) {
    console.warn(`[MutationSerializer] Failed to serialize mutation ${commandId}:`, err);
    // Absolute fallback: return minimal safe payload
    return {
      commandId,
      unitId: rawParams?.unitId ? String(rawParams.unitId) : undefined,
      subUnitId: rawParams?.subUnitId ? String(rawParams.subUnitId) : undefined,
    };
  }
}
