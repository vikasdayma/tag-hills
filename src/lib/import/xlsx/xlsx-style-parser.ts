import JSZip from "jszip";
import { IStyleData } from "../../persistence/types";

export interface ParsedXlsxStyles {
  // Map of sheet index (0-based) -> Cell coordinate (e.g. "A1", "0,0") -> IStyleData
  sheetCellStyles: Map<number, Map<string, IStyleData>>;
  // Map of sheet name -> Cell coordinate -> IStyleData
  sheetNameCellStyles: Map<string, Map<string, IStyleData>>;
}

/**
 * Standard Office Theme Palette Fallbacks
 */
const DEFAULT_THEME_COLORS: Record<number, string> = {
  0: "#FFFFFF", // Light 1
  1: "#000000", // Dark 1
  2: "#E7E6E6", // Light 2
  3: "#44546A", // Dark 2
  4: "#4472C4", // Accent 1 (Blue)
  5: "#ED7D31", // Accent 2 (Orange)
  6: "#A5A5A5", // Accent 3 (Gray)
  7: "#FFC000", // Accent 4 (Yellow/Gold)
  8: "#5B9BD5", // Accent 5 (Light Blue)
  9: "#70AD47", // Accent 6 (Green)
};

/**
 * Clean hex color string (handles ARGB to RGB, strips leading alpha if 8-char, strips '#')
 */
function normalizeHexColor(colorStr?: string): string | null {
  if (!colorStr) return null;
  let clean = colorStr.replace(/^#/, "").trim().toUpperCase();
  if (clean.length === 8) {
    // ARGB: e.g. FFFF0000 (Alpha=FF, RGB=FF0000) -> FF0000
    clean = clean.substring(2);
  }
  if (clean.length === 6) {
    return `#${clean}`;
  }
  return null;
}

/**
 * Fast XML element attribute extractor regex
 */
function getAttr(tag: string, attrName: string): string | null {
  const match = tag.match(new RegExp(`${attrName}=["']([^"']*)["']`, "i"));
  return match ? match[1] : null;
}

/**
 * Parse OpenXML styles.xml and worksheet XMLs directly from XLSX ZIP archive
 */
export async function extractXlsxStyles(buffer: Buffer | Uint8Array): Promise<ParsedXlsxStyles> {
  const zip = await JSZip.loadAsync(buffer);

  const parsedStyles: ParsedXlsxStyles = {
    sheetCellStyles: new Map(),
    sheetNameCellStyles: new Map(),
  };

  const stylesXmlFile = zip.file("xl/styles.xml") || zip.file("styles.xml");
  if (!stylesXmlFile) {
    return parsedStyles;
  }

  const stylesXml = await stylesXmlFile.async("string");

  // 1. Parse <fonts>
  const fonts: Array<Partial<IStyleData> & { color?: string }> = [];
  const fontsBlock = stylesXml.match(/<fonts[^>]*>([\s\S]*?)<\/fonts>/i);
  if (fontsBlock) {
    const fontTags = fontsBlock[1].match(/<font[\s\S]*?<\/font>/gi) || [];
    for (const f of fontTags) {
      const fontObj: Partial<IStyleData> & { color?: string } = {};

      if (/<b(\/|\s|>)/i.test(f) && !/<b\s+val=["']0["']/i.test(f) && !/<b\s+val=["']false["']/i.test(f)) {
        fontObj.bl = 1;
      }
      if (/<i(\/|\s|>)/i.test(f) && !/<i\s+val=["']0["']/i.test(f) && !/<i\s+val=["']false["']/i.test(f)) {
        fontObj.it = 1;
      }
      if (/<u(\/|\s|>)/i.test(f) && !/<u\s+val=["']none["']/i.test(f)) {
        fontObj.ul = { s: 1 };
      }
      if (/<strike(\/|\s|>)/i.test(f)) {
        fontObj.st = { s: 1 };
      }

      const szMatch = f.match(/<sz\s+val=["']([^"']+)["']/i);
      if (szMatch) {
        const sz = parseFloat(szMatch[1]);
        if (!isNaN(sz) && sz > 0) fontObj.fs = sz;
      }

      const nameMatch = f.match(/<name\s+val=["']([^"']+)["']/i);
      if (nameMatch) {
        fontObj.ff = nameMatch[1];
      }

      // Font Color (direct RGB or theme color)
      const colorMatch = f.match(/<color[^>]+rgb=["']([^"']+)["']/i);
      if (colorMatch) {
        const hex = normalizeHexColor(colorMatch[1]);
        if (hex) fontObj.cl = { rgb: hex };
      } else {
        const themeMatch = f.match(/<color[^>]+theme=["']([^"']+)["']/i);
        if (themeMatch) {
          const themeIdx = parseInt(themeMatch[1], 10);
          if (DEFAULT_THEME_COLORS[themeIdx]) {
            fontObj.cl = { rgb: DEFAULT_THEME_COLORS[themeIdx] };
          }
        }
      }

      fonts.push(fontObj);
    }
  }

  // 2. Parse <fills>
  const fills: Array<{ bg?: string }> = [];
  const fillsBlock = stylesXml.match(/<fills[^>]*>([\s\S]*?)<\/fills>/i);
  if (fillsBlock) {
    const fillTags = fillsBlock[1].match(/<fill[\s\S]*?<\/fill>/gi) || [];
    for (const fill of fillTags) {
      let bgHex: string | null = null;
      const fgMatch = fill.match(/<fgColor[^>]+rgb=["']([^"']+)["']/i);
      if (fgMatch) {
        bgHex = normalizeHexColor(fgMatch[1]);
      } else {
        const themeMatch = fill.match(/<fgColor[^>]+theme=["']([^"']+)["']/i);
        if (themeMatch) {
          const themeIdx = parseInt(themeMatch[1], 10);
          if (DEFAULT_THEME_COLORS[themeIdx]) {
            bgHex = DEFAULT_THEME_COLORS[themeIdx];
          }
        } else {
          const bgMatch = fill.match(/<bgColor[^>]+rgb=["']([^"']+)["']/i);
          if (bgMatch) bgHex = normalizeHexColor(bgMatch[1]);
        }
      }
      fills.push(bgHex ? { bg: bgHex } : {});
    }
  }

  // 3. Parse <cellXfs> (Mapping style index to Font + Fill + Alignment)
  const cellXfs: IStyleData[] = [];
  const cellXfsBlock = stylesXml.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/i);
  if (cellXfsBlock) {
    const xfTags = cellXfsBlock[1].match(/<xf[\s\S]*?(\/>|<\/xf>)/gi) || [];
    for (const xf of xfTags) {
      const style: IStyleData = {};
      let hasStyle = false;

      const fontIdStr = getAttr(xf, "fontId");
      if (fontIdStr !== null) {
        const fontId = parseInt(fontIdStr, 10);
        const font = fonts[fontId];
        if (font) {
          if (font.bl) { style.bl = 1; hasStyle = true; }
          if (font.it) { style.it = 1; hasStyle = true; }
          if (font.ul) { style.ul = font.ul; hasStyle = true; }
          if (font.st) { style.st = font.st; hasStyle = true; }
          if (font.fs) { style.fs = font.fs; hasStyle = true; }
          if (font.ff) { style.ff = font.ff; hasStyle = true; }
          if (font.cl) { style.cl = font.cl; hasStyle = true; }
        }
      }

      const fillIdStr = getAttr(xf, "fillId");
      if (fillIdStr !== null) {
        const fillId = parseInt(fillIdStr, 10);
        const fill = fills[fillId];
        if (fill && fill.bg) {
          style.bg = { rgb: fill.bg };
          hasStyle = true;
        }
      }

      const alignMatch = xf.match(/<alignment[\s\S]*?(\/>|<\/alignment>)/i);
      if (alignMatch) {
        const alignTag = alignMatch[0];
        const hAlign = getAttr(alignTag, "horizontal");
        if (hAlign === "center") { style.ht = 2; hasStyle = true; }
        else if (hAlign === "right") { style.ht = 3; hasStyle = true; }
        else if (hAlign === "left") { style.ht = 1; hasStyle = true; }

        const vAlign = getAttr(alignTag, "vertical");
        if (vAlign === "center" || vAlign === "middle") {
          (style as any).vt = 2;
          (style as any).va = 2;
          hasStyle = true;
        } else if (vAlign === "top") {
          (style as any).vt = 1;
          (style as any).va = 1;
          hasStyle = true;
        } else if (vAlign === "bottom") {
          (style as any).vt = 3;
          (style as any).va = 3;
          hasStyle = true;
        }

        const wrap = getAttr(alignTag, "wrapText");
        if (wrap === "1" || wrap === "true") {
          style.tb = 3;
          hasStyle = true;
        }
      }

      cellXfs.push(hasStyle ? style : {});
    }
  }

  // 4. Parse Worksheet XML files for cell `s="..."` coordinates
  const sheetFiles = Object.keys(zip.files).filter(
    (f) => f.startsWith("xl/worksheets/sheet") && f.endsWith(".xml")
  ).sort((a, b) => {
    const numA = parseInt(a.replace(/[^0-9]/g, ""), 10) || 0;
    const numB = parseInt(b.replace(/[^0-9]/g, ""), 10) || 0;
    return numA - numB;
  });

  for (let sheetIdx = 0; sheetIdx < sheetFiles.length; sheetIdx++) {
    const sheetFilePath = sheetFiles[sheetIdx];
    const sheetXml = await zip.file(sheetFilePath)!.async("string");

    const sheetMap = new Map<string, IStyleData>();

    // Fast regex match for cell elements: <c r="A1" s="1" ...
    const cellRegex = /<c\s+([^>]+)>/gi;
    let match;
    while ((match = cellRegex.exec(sheetXml)) !== null) {
      const attrs = match[1];
      const rMatch = attrs.match(/r=["']([A-Z0-9]+)["']/i);
      const sMatch = attrs.match(/s=["']([0-9]+)["']/i);

      if (rMatch && sMatch) {
        const cellRef = rMatch[1].toUpperCase();
        const styleIdx = parseInt(sMatch[1], 10);
        const style = cellXfs[styleIdx];

        if (style && Object.keys(style).length > 0) {
          sheetMap.set(cellRef, style);
        }
      }
    }

    parsedStyles.sheetCellStyles.set(sheetIdx, sheetMap);
  }

  return parsedStyles;
}
