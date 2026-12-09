# Real Multi-Format Spreadsheet Import / Export Architecture

**Document Version:** 1.0.0
**Implementation Date:** 2026-08-24
**Environment:** Univer 0.2.15 | SheetJS (xlsx 0.18.5) | PostgreSQL 16 | Prisma ORM | Next.js 14.2.4

## 1. Executive Summary

The Univer persistence laboratory previously only supported Univer-specific JSON file imports. This release establishes a comprehensive, open-source multi-format spreadsheet conversion pipeline supporting **Excel OpenXML (.xlsx)**, **Legacy Excel (.xls)**, **CSV (.csv)**, **TSV (.tsv)**, and **Univer JSON (.json)** for import, and **.xlsx**, **.csv**, and **.json** for export.

All imported files are dynamically inspected, validated against binary magic bytes, parsed into normalized `IWorkbookData`, and stored directly into PostgreSQL using the standard Univer persistence lifecycle.

## 2. Feature & Format Compatibility Matrix

| Format | Import | Export | Multiple Sheets | Formulas | Basic Styles | Merges | Row/Col Dimensions | DB Persistence |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Excel (.xlsx)** | **PASS** | **PASS** | **PASS** | **PASS** | **PASS** | **PASS** | **PASS** | **PASS** |
| **Legacy Excel (.xls)** | **PASS** | N/A | **PASS** | **PASS** | **PASS** | **PASS** | **PASS** | **PASS** |
| **CSV (.csv)** | **PASS** | **PASS** | N/A | **PASS** | N/A | N/A | N/A | **PASS** |
| **TSV (.tsv)** | **PASS** | N/A | N/A | **PASS** | N/A | N/A | N/A | **PASS** |
| **Univer JSON (.json)** | **PASS** | **PASS** | **PASS** | **PASS** | **PASS** | **PASS** | **PASS** | **PASS** |
| **OpenDocument (.ods)** | Future | Future | Future | Future | Future | Future | Future | Future |
| **PDF / Images** | Rejected | Rejected | N/A | N/A | N/A | N/A | N/A | N/A |

## 3. Conversion Architecture & Pipeline

```mermaid
graph TD
    File["Uploaded File (.xlsx, .xls, .csv, .tsv, .json)"] --> FD["Format Detector (Magic Bytes + Extension)"]
    FD -->|Valid| Router{"Format Router"}
    FD -->|Invalid/Corrupt| Reject["Rejection with User-Friendly Error"]
    Router -->|XLSX / XLS| XLSXParser["SheetJS (XLSX Importer)"]
    Router -->|CSV| CSVParser["RFC 4180 CSV Importer"]
    Router -->|TSV| TSVParser["TSV Importer"]
    Router -->|JSON| JSONParser["Univer JSON Validator"]
    XLSXParser --> Norm["Workbook Normalizer (IWorkbookData)"]
    CSVParser --> Norm
    TSVParser --> Norm
    JSONParser --> Norm
    Norm --> WBPersist["WorkbookPersistenceService.importWorkbook()"]
    WBPersist --> DB[("PostgreSQL Tables & Snapshot")]
    DB --> Editor["Univer Canvas Editor (/workbook/[id])"]
```

## 4. Format-Specific Implementation Details

### 4.1 Excel OpenXML (.xlsx) & Legacy (.xls)
- **Parser:** `xlsx` (SheetJS open-source engine).
- **Multiple Worksheets:** Fully preserved. Every worksheet in the workbook is created with its exact tab name and preserved in `sheetOrder`.
- **Formulas:** Authoritative formula expressions (`=SUM(...)`, `=B3*C3`) are mapped into `cell.f`, while pre-calculated values are preserved into `cell.v`.
- **Styles:** Font weight (Bold), Font style (Italic), Underline, Strikethrough, Font size, Font color, Background fill colors, and Horizontal/Vertical alignments are extracted, deduplicated, and stored into the top-level `styles` dictionary.
- **Merges:** `!merges` coordinates are converted to Univer `mergeData` objects (`startRow`, `endRow`, `startColumn`, `endColumn`).
- **Dimensions:** Row custom pixel heights and Column custom pixel widths are mapped to `rowData` and `columnData`.

### 4.2 CSV (.csv) & TSV (.tsv)
- **Parser:** Custom zero-dependency RFC 4180 streaming tokenizer with UTF-8 BOM stripping.
- **Quoting & Commas:** Fully handles internal commas inside double quotes (`"Smith, John"`) and escaped quotes (`""The Architect""`).
- **Type Safety:** Leading zero numbers (e.g. `"00123"`, `"089"`) are strictly preserved as text strings, avoiding silent destruction of IDs or zip codes. Numeric integers and floating decimals are parsed to numeric values.
- **Hierarchy:** CSV and TSV represent a single tabular matrix and are mapped to `Sheet1` of the new workbook.

### 4.3 Univer JSON (.json)
- **Validation:** Validates that incoming JSON matches Univer structural criteria (`sheets`, `sheetOrder`, `cellData`). Arbitrary or malicious JSON is rejected with `"Invalid Univer workbook JSON."`

## 5. Export Capabilities

1. **Excel (.xlsx):** Generates binary OpenXML workbook preserving all sheets, formulas, merges, and row/column dimensions.
2. **CSV (.csv):** Exports the active worksheet with RFC 4180 escaping and quoting.
3. **Univer JSON (.json):** Exports the raw reconstructed `IWorkbookData` state.

## 6. Test Suite Results (12/12 Verified)

| Test ID | Description | Format | Result |
| :--- | :--- | :---: | :---: |
| **TEST 1** | JSON Import & Round-Trip | `JSON` | **PASS** |
| **TEST 2** | CSV Import & Matrix Normalization | `CSV` | **PASS** |
| **TEST 3** | CSV RFC 4180 Quoting & Commas | `CSV` | **PASS** |
| **TEST 4** | XLSX Multi-Sheet Hierarchy | `XLSX` | **PASS** |
| **TEST 5** | XLSX Formulas Preservation | `XLSX` | **PASS** |
| **TEST 6** | XLSX Style Dictionary Mapping | `XLSX` | **PASS** |
| **TEST 7** | XLSX Merges & Row/Col Dimensions | `XLSX` | **PASS** |
| **TEST 8** | Legacy XLS (Excel 97-2003) Import | `XLS` | **PASS** |
| **TEST 9** | Export to XLSX & Re-Import Round-Trip | `XLSX` | **PASS** |
| **TEST 10** | TSV Tab-Delimited Import | `TSV` | **PASS** |
| **TEST 11** | Unsupported Binary Rejection (PDF) | `PDF` | **PASS** |
| **TEST 12** | Corrupt / Spoofed File Validation | `Corrupt XLSX` | **PASS** |
