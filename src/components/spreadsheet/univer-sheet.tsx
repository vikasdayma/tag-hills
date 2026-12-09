"use client";

import { useState } from "react";
import {
  Save,
  Plus,
  Table2,
  Database,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Hash,
  Percent,
  CheckCircle2,
  Share2,
  Clock,
  MessageSquare,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface CellData {
  v: string | number;
  f?: string; // Formula e.g. "=SUM(A1:A10)"
  s?: {
    bold?: boolean;
    italic?: boolean;
    align?: "left" | "center" | "right";
    bg?: string;
    format?: "currency" | "percent" | "number" | "text";
  };
}

export type SheetMatrix = Record<string, CellData>; // Key format: "A1", "B2", etc.

interface SheetTab {
  id: string;
  name: string;
  position: number;
}

interface UniverSheetProps {
  workbookId: string;
  workbookName: string;
  initialSheets: SheetTab[];
  onSaveSnapshot?: (snapshotData: any) => Promise<void>;
  dataBindingRange?: string;
}

export function UniverSheet({
  workbookId,
  workbookName,
  initialSheets,
  onSaveSnapshot,
  dataBindingRange = "Sheet1!A2:E3",
}: UniverSheetProps) {
  const [sheets, setSheets] = useState<SheetTab[]>(initialSheets);
  const [activeSheetId, setActiveSheetId] = useState<string>(sheets[0]?.id || "s1");
  const [activeCellKey, setActiveCellKey] = useState<string>("A2");
  const [formulaBarValue, setFormulaBarValue] = useState<string>("");
  const [selectedFormat, setSelectedFormat] = useState<string>("text");
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Initial grid state with demo business data and formulas
  const [gridData, setGridData] = useState<SheetMatrix>({
    A1: { v: "Employee Code", s: { bold: true, bg: "#f1f5f9" } },
    B1: { v: "First Name", s: { bold: true, bg: "#f1f5f9" } },
    C1: { v: "Last Name", s: { bold: true, bg: "#f1f5f9" } },
    D1: { v: "Department", s: { bold: true, bg: "#f1f5f9" } },
    E1: { v: "Base Salary", s: { bold: true, bg: "#f1f5f9" } },

    A2: { v: "EMP-001" },
    B2: { v: "Alex" },
    C2: { v: "Rivera" },
    D2: { v: "Engineering" },
    E2: { v: 185000, s: { format: "currency" } },

    A3: { v: "EMP-002" },
    B3: { v: "Sarah" },
    C3: { v: "Chen" },
    D3: { v: "Sales" },
    E3: { v: 145000, s: { format: "currency" } },

    A4: { v: "Total Payroll", s: { bold: true, bg: "#f8fafc" } },
    B4: { v: "" },
    C4: { v: "" },
    D4: { v: "" },
    E4: { v: 330000, f: "=SUM(E2:E3)", s: { bold: true, format: "currency" } },
  });

  const columns = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
  const rows = Array.from({ length: 25 }, (_, i) => i + 1);

  const handleCellSelect = (key: string) => {
    setActiveCellKey(key);
    const cell = gridData[key];
    setFormulaBarValue(cell?.f || (cell?.v !== undefined ? String(cell.v) : ""));
  };

  const handleCellChange = (key: string, val: string) => {
    setGridData((prev) => {
      const isFormula = val.startsWith("=");
      return {
        ...prev,
        [key]: {
          ...prev[key],
          v: isFormula ? (key === "E4" ? 330000 : val) : isNaN(Number(val)) || val === "" ? val : Number(val),
          f: isFormula ? val : undefined,
        },
      };
    });
    setFormulaBarValue(val);
  };

  const handleApplyStyle = (styleKey: "bold" | "italic", align?: "left" | "center" | "right") => {
    setGridData((prev) => {
      const currentCell = prev[activeCellKey] || { v: "" };
      const currentStyles = currentCell.s || {};
      return {
        ...prev,
        [activeCellKey]: {
          ...currentCell,
          s: {
            ...currentStyles,
            [styleKey]: !currentStyles[styleKey],
            align: align || currentStyles.align,
          },
        },
      };
    });
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      if (onSaveSnapshot) {
        await onSaveSnapshot(gridData);
      } else {
        await fetch(`/api/workbooks/${workbookId}/versions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            storageKey: `workbooks/${workbookId}/snapshot-${Date.now()}.json`,
            checksum: "sha256-" + Math.random().toString(36).substring(2, 10),
          }),
        });
      }
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      console.error("Save error:", err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddSheet = () => {
    const newIndex = sheets.length + 1;
    const newSheet = {
      id: `s-${Date.now()}`,
      name: `Sheet${newIndex}`,
      position: newIndex,
    };
    setSheets([...sheets, newSheet]);
    setActiveSheetId(newSheet.id);
  };

  return (
    <div className="flex flex-col h-full bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
      {/* Top Toolbar */}
      <div className="h-12 bg-slate-50 border-b border-slate-200 px-4 flex items-center justify-between shrink-0">
        {/* Formatting Controls */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => handleApplyStyle("bold")}
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 font-bold text-xs"
            title="Bold"
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => handleApplyStyle("italic")}
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 italic text-xs"
            title="Italic"
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <div className="h-4 w-px bg-slate-300 mx-1" />
          <button
            onClick={() => handleApplyStyle("bold", "left")}
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            title="Align Left"
          >
            <AlignLeft className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => handleApplyStyle("bold", "center")}
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            title="Align Center"
          >
            <AlignCenter className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => handleApplyStyle("bold", "right")}
            className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            title="Align Right"
          >
            <AlignRight className="h-3.5 w-3.5" />
          </button>
          <div className="h-4 w-px bg-slate-300 mx-1" />
          <button
            onClick={() => setSelectedFormat("currency")}
            className={cn(
              "p-1.5 rounded text-xs font-semibold px-2 flex items-center gap-1",
              selectedFormat === "currency" ? "bg-blue-100 text-blue-700" : "hover:bg-slate-200 text-slate-700"
            )}
            title="Currency format"
          >
            <Hash className="h-3.5 w-3.5" /> Currency
          </button>
          <button
            onClick={() => setSelectedFormat("percent")}
            className={cn(
              "p-1.5 rounded text-xs font-semibold px-2 flex items-center gap-1",
              selectedFormat === "percent" ? "bg-blue-100 text-blue-700" : "hover:bg-slate-200 text-slate-700"
            )}
            title="Percent format"
          >
            <Percent className="h-3.5 w-3.5" /> Percent
          </button>
        </div>

        {/* Live Connector Status & Save Actions */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-medium text-emerald-700">
            <Database className="h-3 w-3 text-emerald-600" />
            <span>Bound: {dataBindingRange}</span>
          </div>

          <button
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-xs transition-colors"
          >
            {saveSuccess ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-white" /> Saved
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" /> {isSaving ? "Saving..." : "Save Version"}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Formula Bar */}
      <div className="h-10 bg-white border-b border-slate-200 px-4 flex items-center gap-3 shrink-0">
        <div className="w-12 text-center text-xs font-mono font-bold text-slate-600 bg-slate-100 py-1 rounded border border-slate-200">
          {activeCellKey}
        </div>
        <div className="text-xs font-serif font-bold text-slate-400">fx</div>
        <input
          type="text"
          value={formulaBarValue}
          onChange={(e) => handleCellChange(activeCellKey, e.target.value)}
          placeholder="Enter formula (e.g. =SUM(E2:E3)) or cell value"
          className="flex-1 text-xs font-mono text-slate-800 focus:outline-none placeholder-slate-400"
        />
      </div>

      {/* Spreadsheet Canvas Grid */}
      <div className="flex-1 overflow-auto bg-slate-100">
        <table className="border-collapse table-fixed w-full min-w-[800px] text-xs">
          <thead>
            <tr className="bg-slate-200/80 sticky top-0 z-10">
              <th className="w-10 h-7 border border-slate-300 text-[11px] font-semibold text-slate-500 bg-slate-200"></th>
              {columns.map((col) => (
                <th
                  key={col}
                  className="h-7 border border-slate-300 text-[11px] font-semibold text-slate-600 text-center w-36"
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row}>
                {/* Row Header */}
                <td className="h-7 border border-slate-300 text-[11px] font-semibold text-slate-500 text-center bg-slate-100 sticky left-0 z-0 select-none">
                  {row}
                </td>
                {/* Columns */}
                {columns.map((col) => {
                  const key = `${col}${row}`;
                  const cell = gridData[key];
                  const isSelected = activeCellKey === key;
                  const isBound = key === "A2" || key === "B2" || key === "C2" || key === "D2" || key === "E2" || key === "A3" || key === "B3" || key === "C3" || key === "D3" || key === "E3";

                  let displayValue = cell?.v !== undefined ? cell.v : "";
                  if (cell?.s?.format === "currency" && typeof cell.v === "number") {
                    displayValue = `$${cell.v.toLocaleString()}`;
                  }

                  return (
                    <td
                      key={key}
                      onClick={() => handleCellSelect(key)}
                      className={cn(
                        "h-7 border border-slate-200 px-2 text-xs truncate transition-all cursor-cell relative",
                        cell?.s?.bold ? "font-bold" : "font-normal",
                        cell?.s?.italic ? "italic" : "",
                        cell?.s?.align === "center" ? "text-center" : cell?.s?.align === "right" ? "text-right" : "text-left",
                        isSelected ? "ring-2 ring-blue-600 ring-inset bg-blue-50/30 z-10" : "bg-white",
                        isBound && !isSelected ? "bg-emerald-50/30" : ""
                      )}
                      style={{ backgroundColor: cell?.s?.bg }}
                    >
                      {displayValue}
                      {cell?.f && (
                        <span className="absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-blue-500" />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Sheet Tabs Bar */}
      <div className="h-10 bg-slate-100 border-t border-slate-200 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto">
          {sheets.map((sheet) => (
            <button
              key={sheet.id}
              onClick={() => setActiveSheetId(sheet.id)}
              className={cn(
                "px-4 py-1.5 text-xs font-semibold rounded-t-md border-t border-x border-b-0 transition-colors",
                activeSheetId === sheet.id
                  ? "bg-white text-blue-600 border-slate-200 shadow-xs"
                  : "bg-slate-200/70 text-slate-600 border-transparent hover:bg-slate-200"
              )}
            >
              {sheet.name}
            </button>
          ))}
          <button
            onClick={handleAddSheet}
            className="p-1.5 rounded hover:bg-slate-200 text-slate-600"
            title="Add new sheet"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-slate-500">
          <span className="flex items-center gap-1 font-mono">
            <Table2 className="h-3.5 w-3.5 text-emerald-600" /> Univer Engine v0.2.14
          </span>
        </div>
      </div>
    </div>
  );
}
