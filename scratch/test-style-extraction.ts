import JSZip from "jszip";
import { importService } from "../src/lib/import/import-service";

async function testStyleExtraction() {
  const zip = new JSZip();

  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`
  );

  zip.file(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="FinancialReport" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`
  );

  zip.file(
    "xl/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><name val="Calibri"/><sz val="11"/></font>
    <font><b/><sz val="14"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E3A8A"/></patternFill></fill>
  </fills>
  <cellXfs count="2">
    <xf fontId="0" fillId="0"/>
    <xf fontId="1" fillId="2" applyFont="1" applyFill="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
  </cellXfs>
</styleSheet>`
  );

  zip.file(
    "xl/worksheets/sheet1.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:B1"/>
  <sheetData>
    <row r="1">
      <c r="A1" s="1" t="inlineStr"><is><t>Executive Dashboard</t></is></c>
      <c r="B1" s="0" t="inlineStr"><is><t>Normal Text</t></is></c>
    </row>
  </sheetData>
</worksheet>`
  );

  const zipBuf = await zip.generateAsync({ type: "nodebuffer" });
  const result = await importService.parseFile(zipBuf, "dashboard.xlsx");

  console.log("==================================================");
  console.log("WORKBOOK STYLES DICTIONARY:");
  console.log(JSON.stringify(result.workbookData.styles, null, 2));
  console.log("==================================================");
  console.log("CELL A1 DATA (Styled Header):", result.workbookData.sheets["sheet-1"]?.cellData?.[0]?.[0]);
  console.log("CELL B1 DATA (Unstyled):", result.workbookData.sheets["sheet-1"]?.cellData?.[0]?.[1]);
  console.log("==================================================");
}

testStyleExtraction().catch(console.error);
