import { ImportOptions, ImportResult, SpreadsheetImporter } from "../import-types";
import { xlsxImporter } from "../xlsx/xlsx-importer";

export class XlsImporter implements SpreadsheetImporter {
  async import(input: Buffer | Uint8Array | string, options?: ImportOptions): Promise<ImportResult> {
    return xlsxImporter.import(input, {
      ...options,
      filename: options?.filename || "spreadsheet.xls",
    });
  }
}

export const xlsImporter = new XlsImporter();
