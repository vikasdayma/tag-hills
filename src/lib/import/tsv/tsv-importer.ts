import { ImportOptions, ImportResult, SpreadsheetImporter } from "../import-types";
import { csvImporter } from "../csv/csv-importer";

export class TsvImporter implements SpreadsheetImporter {
  import(input: Buffer | Uint8Array | string, options?: ImportOptions): ImportResult {
    return csvImporter.import(input, {
      ...options,
      delimiter: "\t",
    });
  }
}

export const tsvImporter = new TsvImporter();
