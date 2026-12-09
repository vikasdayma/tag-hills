import { FormatDetectionResult, SupportedSpreadsheetFormat } from "./import-types";

/**
 * Magic byte signatures for spreadsheet and binary formats
 */
const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04]; // PK.. (xlsx, zip, docx)
const XLS_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]; // OLE2 CFBF (legacy xls)
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46]; // %PDF
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47]; // .PNG
const JPEG_MAGIC = [0xff, 0xd8, 0xff]; // JPEG

function matchesMagicBytes(buffer: Buffer | Uint8Array, magic: number[]): boolean {
  if (buffer.length < magic.length) return false;
  for (let i = 0; i < magic.length; i++) {
    if (buffer[i] !== magic[i]) return false;
  }
  return true;
}

/**
 * Detect spreadsheet format from filename, buffer, and optional MIME type
 */
export function detectSpreadsheetFormat(
  filename: string,
  buffer?: Buffer | Uint8Array,
  mimeType?: string
): FormatDetectionResult {
  const ext = (filename.split(".").pop() || "").toLowerCase().trim();

  // 1. Check known non-spreadsheet binary files
  if (buffer && buffer.length > 4) {
    if (matchesMagicBytes(buffer, PDF_MAGIC)) {
      return {
        format: "unsupported",
        extension: ext,
        isSupported: false,
        reason: "PDF document is not a supported spreadsheet format.",
      };
    }
    if (matchesMagicBytes(buffer, PNG_MAGIC) || matchesMagicBytes(buffer, JPEG_MAGIC)) {
      return {
        format: "unsupported",
        extension: ext,
        isSupported: false,
        reason: "Image file is not a supported spreadsheet format.",
      };
    }
  }

  // 2. XLSX (Excel OpenXML)
  if (ext === "xlsx" || ext === "xlsm") {
    if (buffer && !matchesMagicBytes(buffer, ZIP_MAGIC)) {
      return {
        format: "unsupported",
        extension: ext,
        isSupported: false,
        reason: "File has .xlsx extension but contains invalid or corrupted binary data.",
      };
    }
    return {
      format: "xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      extension: ext,
      isSupported: true,
    };
  }

  // 3. XLS (Excel 97-2003 Legacy)
  if (ext === "xls") {
    if (buffer && !matchesMagicBytes(buffer, XLS_MAGIC)) {
      // In rare cases some export systems save CSV/HTML with .xls extension
      const textHeader = buffer.slice(0, 100).toString("utf8");
      if (textHeader.includes(",") || textHeader.includes("\t")) {
        return {
          format: textHeader.includes("\t") ? "tsv" : "csv",
          extension: ext,
          isSupported: true,
        };
      }
      return {
        format: "unsupported",
        extension: ext,
        isSupported: false,
        reason: "File has .xls extension but contains invalid legacy Excel data.",
      };
    }
    return {
      format: "xls",
      mimeType: "application/vnd.ms-excel",
      extension: ext,
      isSupported: true,
    };
  }

  // 4. CSV (Comma Separated Values)
  if (ext === "csv") {
    return {
      format: "csv",
      mimeType: "text/csv",
      extension: ext,
      isSupported: true,
    };
  }

  // 5. TSV (Tab Separated Values)
  if (ext === "tsv" || ext === "tab") {
    return {
      format: "tsv",
      mimeType: "text/tab-separated-values",
      extension: ext,
      isSupported: true,
    };
  }

  // 6. JSON (Univer Workbook)
  if (ext === "json") {
    if (buffer) {
      try {
        const text = Buffer.isBuffer(buffer) ? buffer.toString("utf8") : new TextDecoder().decode(buffer);
        const trimmed = text.trim();
        if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
          return {
            format: "unsupported",
            extension: ext,
            isSupported: false,
            reason: "JSON file does not contain valid JSON syntax.",
          };
        }
      } catch {
        return {
          format: "unsupported",
          extension: ext,
          isSupported: false,
          reason: "Malformed JSON file.",
        };
      }
    }
    return {
      format: "json",
      mimeType: "application/json",
      extension: ext,
      isSupported: true,
    };
  }

  // 7. Auto-detect from Buffer if extension is ambiguous or missing
  if (buffer && buffer.length > 0) {
    if (matchesMagicBytes(buffer, ZIP_MAGIC)) {
      return {
        format: "xlsx",
        extension: "xlsx",
        isSupported: true,
      };
    }
    if (matchesMagicBytes(buffer, XLS_MAGIC)) {
      return {
        format: "xls",
        extension: "xls",
        isSupported: true,
      };
    }
    try {
      const text = buffer.toString("utf8", 0, Math.min(buffer.length, 1024)).trim();
      if (text.startsWith("{") && (text.includes("sheetOrder") || text.includes("sheets"))) {
        return { format: "json", extension: "json", isSupported: true };
      }
      if (text.includes("\t") && text.includes("\n")) {
        return { format: "tsv", extension: "tsv", isSupported: true };
      }
      if (text.includes(",") && text.includes("\n")) {
        return { format: "csv", extension: "csv", isSupported: true };
      }
    } catch {
      // Ignore
    }
  }

  return {
    format: "unsupported",
    extension: ext || "unknown",
    isSupported: false,
    reason: `Unsupported file format (.${ext || "unknown"}). Supported formats: .xlsx, .xls, .csv, .tsv, .json`,
  };
}
