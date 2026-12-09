"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Search, ChevronUp, ChevronDown, X } from "lucide-react";
import { IWorkbookData } from "@/lib/persistence/types";

interface SpreadsheetFindWidgetProps {
  isOpen: boolean;
  onClose: () => void;
  workbookData?: IWorkbookData | null;
  activeSheetId?: string;
  liveInstances?: any;
  onJumpToCell?: (sheetId: string, row: number, column: number, cellRef: string) => void;
}

interface CellMatch {
  row: number;
  col: number;
  cellRef: string;
  value: string;
}

export function SpreadsheetFindWidget({
  isOpen,
  onClose,
  workbookData,
  activeSheetId,
  liveInstances,
  onJumpToCell,
}: SpreadsheetFindWidgetProps) {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<CellMatch[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus and select input text when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.select();
        }
      }, 50);
    }
  }, [isOpen]);

  // Scan worksheet cell data for matches
  useEffect(() => {
    if (!isOpen || !query.trim() || !workbookData?.sheets) {
      setMatches([]);
      setCurrentIndex(-1);
      return;
    }

    const sId = activeSheetId || Object.keys(workbookData.sheets)[0];
    const sheet = workbookData.sheets[sId];
    if (!sheet || !sheet.cellData) {
      setMatches([]);
      setCurrentIndex(-1);
      return;
    }

    const searchTerm = caseSensitive ? query.trim() : query.trim().toLowerCase();
    const found: CellMatch[] = [];

    const cellData = sheet.cellData as Record<string, any>;
    const rowKeys = Object.keys(cellData).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));

    for (const rKey of rowKeys) {
      const r = parseInt(rKey, 10);
      if (isNaN(r)) continue;

      const rowObj: Record<string, any> = cellData[rKey];
      if (!rowObj || typeof rowObj !== "object") continue;

      const colKeys = Object.keys(rowObj).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
      for (const cKey of colKeys) {
        const c = parseInt(cKey, 10);
        if (isNaN(c)) continue;

        const cell: any = rowObj[cKey];
        if (!cell) continue;

        // Check formatted value, raw value, or formula string
        const valStr = cell.v !== undefined && cell.v !== null ? String(cell.v) : "";
        const formStr = cell.f ? String(cell.f) : "";

        const textToSearch = caseSensitive
          ? `${valStr} ${formStr}`
          : `${valStr} ${formStr}`.toLowerCase();

        if (textToSearch.includes(searchTerm)) {
          const colLetter = String.fromCharCode(65 + (c % 26));
          found.push({
            row: r,
            col: c,
            cellRef: `${colLetter}${r + 1}`,
            value: valStr || formStr,
          });
        }
      }
    }

    setMatches(found);
    if (found.length > 0) {
      setCurrentIndex(0);
    } else {
      setCurrentIndex(-1);
    }
  }, [isOpen, query, workbookData, activeSheetId, caseSensitive]);

  // Jump to active matched cell in Univer
  const jumpToMatch = useCallback(
    (index: number) => {
      if (index < 0 || index >= matches.length) return;
      const target = matches[index];
      if (!target) return;

      const sId = activeSheetId || (workbookData?.sheets ? Object.keys(workbookData.sheets)[0] : "sheet-1");

      // 1. Programmatically select the cell in Univer
      if (liveInstances?.selectionsService) {
        try {
          liveInstances.selectionsService.setSelections([
            {
              range: {
                startRow: target.row,
                endRow: target.row,
                startColumn: target.col,
                endColumn: target.col,
              },
            },
          ]);
        } catch {
          // Fallback if selectionsService format varies
        }
      }

      // 2. Scroll canvas viewport so cell is clearly visible
      if (liveInstances?.commandService) {
        try {
          liveInstances.commandService.executeCommand("sheet.command.scroll-to-cell", {
            range: {
              startRow: target.row,
              endRow: target.row,
              startColumn: target.col,
              endColumn: target.col,
            },
          });
        } catch {
          // ScrollToCell fallback
        }
      }

      // 3. Notify parent coordinate watcher
      if (onJumpToCell) {
        onJumpToCell(sId, target.row, target.col, target.cellRef);
      }
    },
    [matches, activeSheetId, workbookData, liveInstances, onJumpToCell]
  );

  // Jump when currentIndex updates
  useEffect(() => {
    if (currentIndex >= 0 && currentIndex < matches.length) {
      jumpToMatch(currentIndex);
    }
  }, [currentIndex, jumpToMatch, matches.length]);

  const handleNext = () => {
    if (matches.length === 0) return;
    setCurrentIndex((prev) => (prev + 1) % matches.length);
  };

  const handlePrev = () => {
    if (matches.length === 0) return;
    setCurrentIndex((prev) => (prev - 1 + matches.length) % matches.length);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (e.shiftKey) {
        handlePrev();
      } else {
        handleNext();
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="absolute top-3 right-5 z-40 flex items-center gap-1.5 bg-white border border-[#c3c6d7] rounded-xl shadow-xl px-3 py-2 animate-in fade-in slide-in-from-top-2 duration-150 text-xs text-[#131b2e]">
      <Search className="h-4 w-4 text-[#737686] shrink-0" />

      {/* Input */}
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Find in sheet..."
        className="w-48 bg-transparent text-xs text-[#131b2e] placeholder-[#737686] outline-none font-medium"
      />

      {/* Match Count Indicator */}
      <div className="px-2 py-0.5 rounded text-[11px] font-mono shrink-0 min-w-[58px] text-center bg-[#f2f3ff] text-[#505f76] border border-[#e2e7ff]">
        {query.trim() === "" ? (
          <span className="text-[#737686]">—</span>
        ) : matches.length === 0 ? (
          <span className="text-rose-600 font-semibold">0 of 0</span>
        ) : (
          <span className="text-[#004ac6] font-bold">
            {currentIndex + 1} of {matches.length}
          </span>
        )}
      </div>

      {/* Previous Match Button */}
      <button
        onClick={handlePrev}
        disabled={matches.length === 0}
        title="Previous match (Shift + Enter)"
        className="p-1 rounded-md hover:bg-[#f2f3ff] disabled:opacity-30 disabled:hover:bg-transparent text-[#505f76] hover:text-[#131b2e] transition-colors"
      >
        <ChevronUp className="h-4 w-4" />
      </button>

      {/* Next Match Button */}
      <button
        onClick={handleNext}
        disabled={matches.length === 0}
        title="Next match (Enter)"
        className="p-1 rounded-md hover:bg-[#f2f3ff] disabled:opacity-30 disabled:hover:bg-transparent text-[#505f76] hover:text-[#131b2e] transition-colors"
      >
        <ChevronDown className="h-4 w-4" />
      </button>

      {/* Case Sensitive Toggle */}
      <button
        onClick={() => setCaseSensitive((prev) => !prev)}
        title={caseSensitive ? "Match case (Active)" : "Match case (Inactive)"}
        className={`px-1.5 py-0.5 rounded text-[10px] font-bold tracking-tight border transition-colors ${
          caseSensitive
            ? "bg-[#004ac6] text-white border-[#004ac6]"
            : "bg-white text-[#737686] border-[#c3c6d7] hover:bg-[#f2f3ff]"
        }`}
      >
        Aa
      </button>

      <div className="w-[1px] h-4 bg-[#e2e7ff] mx-0.5" />

      {/* Close Button */}
      <button
        onClick={onClose}
        title="Close (Esc)"
        className="p-1 rounded-md hover:bg-[#f2f3ff] text-[#737686] hover:text-[#131b2e] transition-colors"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
