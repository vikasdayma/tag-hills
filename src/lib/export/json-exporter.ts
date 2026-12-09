import { IWorkbookData } from "../persistence/types";

export class JsonExporter {
  export(workbookData: IWorkbookData): {
    buffer: Buffer;
    mimeType: string;
    extension: string;
  } {
    const jsonStr = JSON.stringify(workbookData, null, 2);
    return {
      buffer: Buffer.from(jsonStr, "utf8"),
      mimeType: "application/json",
      extension: "json",
    };
  }
}

export const jsonExporter = new JsonExporter();
