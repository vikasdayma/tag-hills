/**
 * Enterprise Formula Utilities & Circular Reference Protection
 */

export function colToNum(colStr: string): number {
  let num = 0;
  for (let i = 0; i < colStr.length; i++) {
    num = num * 26 + (colStr.charCodeAt(i) - 64);
  }
  return num - 1;
}

export function numToCol(col: number): string {
  let temp = col;
  let letter = "";
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

/**
 * Strips circular self-references from formula strings.
 * E.g., in cell K6 (row 5, col 10), formula "=SUM(J6:L6)" becomes "=SUM(J6,L6)".
 *
 * @param formula Formula string e.g. "=SUM(J6:L6)"
 * @param row0Based 0-based row index (5 for row 6)
 * @param col0Based 0-based col index (10 for column K)
 */
export function sanitizeCircularFormula(
  formula: string | null | undefined,
  row0Based: number,
  col0Based: number
): string {
  if (!formula || typeof formula !== "string") return (formula as any) ?? "";
  let f = formula.trim();
  if (!f.startsWith("=")) return f;

  const targetRow1Based = row0Based + 1;
  const targetColIndex = col0Based;

  // Protect literal string constants in formula e.g. "Total" or "USD"
  const strings: string[] = [];
  const masked = f.replace(/"([^"]*)"/g, (m) => {
    strings.push(m);
    return `__STR_${strings.length - 1}__`;
  });

  // 1. Detect range patterns: e.g. J6:L6, A1:B4, $J$6:$L$6
  const rangeRegex = /(\$?)([A-Za-z]{1,3})(\$?)([0-9]{1,7}):(\$?)([A-Za-z]{1,3})(\$?)([0-9]{1,7})/g;

  let transformed = masked.replace(
    rangeRegex,
    (_match, _c1Abs, startColStr, _r1Abs, startRowStr, _c2Abs, endColStr, _r2Abs, endRowStr) => {
      const c1 = colToNum(startColStr.toUpperCase());
      const r1 = parseInt(startRowStr, 10);
      const c2 = colToNum(endColStr.toUpperCase());
      const r2 = parseInt(endRowStr, 10);

      const minCol = Math.min(c1, c2);
      const maxCol = Math.max(c1, c2);
      const minRow = Math.min(r1, r2);
      const maxRow = Math.max(r1, r2);

      // Check if target cell (targetRow1Based, targetColIndex) is INSIDE this range
      const isInside =
        targetRow1Based >= minRow &&
        targetRow1Based <= maxRow &&
        targetColIndex >= minCol &&
        targetColIndex <= maxCol;

      if (!isInside) {
        return _match; // Range does not contain target cell, keep untouched
      }

      // If it's a 1-row horizontal range (e.g. J6:L6 on row 6):
      if (minRow === maxRow && minRow === targetRow1Based) {
        const leftCols: string[] = [];
        const rightCols: string[] = [];
        for (let c = minCol; c <= maxCol; c++) {
          if (c < targetColIndex) {
            leftCols.push(`${numToCol(c)}${targetRow1Based}`);
          } else if (c > targetColIndex) {
            rightCols.push(`${numToCol(c)}${targetRow1Based}`);
          }
        }

        const parts: string[] = [];
        if (leftCols.length === 1) parts.push(leftCols[0]);
        else if (leftCols.length > 1) parts.push(`${leftCols[0]}:${leftCols[leftCols.length - 1]}`);

        if (rightCols.length === 1) parts.push(rightCols[0]);
        else if (rightCols.length > 1) parts.push(`${rightCols[0]}:${rightCols[rightCols.length - 1]}`);

        if (parts.length === 0) return "0";
        return parts.join(",");
      }

      // If it's a 1-column vertical range (e.g. A1:A10 in A5):
      if (minCol === maxCol && minCol === targetColIndex) {
        const topRows: string[] = [];
        const bottomRows: string[] = [];
        const colLetter = numToCol(targetColIndex);
        for (let r = minRow; r <= maxRow; r++) {
          if (r < targetRow1Based) topRows.push(`${colLetter}${r}`);
          else if (r > targetRow1Based) bottomRows.push(`${colLetter}${r}`);
        }

        const parts: string[] = [];
        if (topRows.length === 1) parts.push(topRows[0]);
        else if (topRows.length > 1) parts.push(`${topRows[0]}:${topRows[topRows.length - 1]}`);

        if (bottomRows.length === 1) parts.push(bottomRows[0]);
        else if (bottomRows.length > 1) parts.push(`${bottomRows[0]}:${bottomRows[bottomRows.length - 1]}`);

        if (parts.length === 0) return "0";
        return parts.join(",");
      }

      // If target cell is at boundaries of multi-row block:
      if (targetRow1Based === maxRow && targetColIndex === maxCol) {
        if (minRow === maxRow) return `${numToCol(minCol)}${minRow}:${numToCol(maxCol - 1)}${minRow}`;
        if (minCol === maxCol) return `${numToCol(minCol)}${minRow}:${numToCol(minCol)}${maxRow - 1}`;
      }

      return _match;
    }
  );

  // 2. Detect single cell reference to itself (e.g. =K6 or =J6+K6 in K6)
  const singleRefRegex = /(?<![A-Za-z0-9_:!$])(\$?)([A-Za-z]{1,3})(\$?)([0-9]{1,7})(?!\w|\(|:)/g;
  transformed = transformed.replace(singleRefRegex, (match, _cAbs, colStr, _rAbs, rowStr) => {
    const c = colToNum(colStr.toUpperCase());
    const r = parseInt(rowStr, 10);
    if (r === targetRow1Based && c === targetColIndex) {
      // Direct self-reference: replace with 0 to prevent circular recursion
      return "0";
    }
    return match;
  });

  return transformed.replace(/__STR_(\d+)__/g, (_, idx) => strings[parseInt(idx, 10)]);
}

/**
 * Traverses workbook data and sanitizes all formulas in all sheets to eliminate circular loops.
 */
export function sanitizeWorkbookFormulas<T = any>(workbookData: T): T {
  if (!workbookData || typeof workbookData !== "object") return workbookData;
  const wb = workbookData as any;
  if (!wb.sheets || typeof wb.sheets !== "object") return workbookData;

  for (const sheet of Object.values<any>(wb.sheets)) {
    if (!sheet || !sheet.cellData) continue;
    for (const [rStr, rowObj] of Object.entries<any>(sheet.cellData)) {
      const r = parseInt(rStr, 10);
      if (isNaN(r) || !rowObj || typeof rowObj !== "object") continue;

      for (const [cStr, cell] of Object.entries<any>(rowObj)) {
        const c = parseInt(cStr, 10);
        if (isNaN(c) || !cell || typeof cell !== "object") continue;

        if (cell.f && typeof cell.f === "string") {
          const sanitized = sanitizeCircularFormula(cell.f, r, c);
          if (sanitized !== cell.f) {
            cell.f = sanitized;
            cell.v = null;
          }
        }
      }
    }
  }

  return workbookData;
}
