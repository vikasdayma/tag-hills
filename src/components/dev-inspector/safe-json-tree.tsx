"use client";

import React, { useState, useMemo } from "react";
import {
  ChevronRight,
  ChevronDown,
  Copy,
  Check,
  Search,
  Download,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { safeSerialize } from "@/lib/univer/safe-inspect";

interface SafeJsonTreeProps {
  data: any;
  title?: string;
  initialExpandDepth?: number;
  maxHeight?: string;
  allowDownload?: boolean;
  filename?: string;
}

export function SafeJsonTree({
  data,
  title = "JSON Structure",
  initialExpandDepth = 2,
  maxHeight = "550px",
  allowDownload = true,
  filename = "univer-data.json",
}: SafeJsonTreeProps) {
  const [copied, setCopied] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandAll, setExpandAll] = useState<boolean | null>(null);

  const safeData = useMemo(() => {
    try {
      return safeSerialize(data, 5);
    } catch (e: any) {
      return { error: `Serialization failure: ${e?.message}` };
    }
  }, [data]);

  const jsonString = useMemo(() => {
    try {
      return JSON.stringify(safeData, null, 2);
    } catch {
      return "[Unable to stringify]";
    }
  }, [safeData]);

  const handleCopy = () => {
    navigator.clipboard.writeText(jsonString);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const calculatedStats = useMemo(() => {
    const sizeBytes = new TextEncoder().encode(jsonString).length;
    let sizeFormatted = `${sizeBytes} B`;
    if (sizeBytes > 1024 * 1024) {
      sizeFormatted = `${(sizeBytes / (1024 * 1024)).toFixed(2)} MB`;
    } else if (sizeBytes > 1024) {
      sizeFormatted = `${(sizeBytes / 1024).toFixed(2)} KB`;
    }
    return { sizeFormatted, sizeBytes };
  }, [jsonString]);

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-slate-900 text-slate-100 overflow-hidden shadow-md">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-950 border-b border-slate-800 text-xs">
        <div className="flex items-center gap-2 font-mono">
          <span className="font-semibold text-sky-400">{title}</span>
          <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded">
            {calculatedStats.sizeFormatted}
          </span>
        </div>

        {/* Search input */}
        <div className="relative flex items-center min-w-[200px]">
          <Search className="absolute left-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            placeholder="Search keys/values..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-2 py-1 text-xs bg-slate-900 border border-slate-700 rounded text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500"
          />
        </div>

        {/* Controls */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setExpandAll(true)}
            className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-[11px] flex items-center gap-1"
            title="Expand All"
          >
            <Maximize2 className="h-3 w-3" /> Expand
          </button>
          <button
            onClick={() => setExpandAll(false)}
            className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-[11px] flex items-center gap-1"
            title="Collapse All"
          >
            <Minimize2 className="h-3 w-3" /> Collapse
          </button>
          <div className="h-3.5 w-px bg-slate-800 mx-1" />
          <button
            onClick={handleCopy}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
            title="Copy JSON"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy JSON</span>
              </>
            )}
          </button>
          {allowDownload && (
            <button
              onClick={handleDownload}
              className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
              title="Download Snapshot"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download</span>
            </button>
          )}
        </div>
      </div>

      {/* Tree Content */}
      <div
        className="p-4 font-mono text-xs overflow-auto select-text leading-relaxed"
        style={{ maxHeight }}
      >
        <TreeNode
          name="root"
          value={safeData}
          depth={0}
          initialExpandDepth={initialExpandDepth}
          expandAll={expandAll}
          searchQuery={searchQuery.toLowerCase()}
        />
      </div>
    </div>
  );
}

function TreeNode({
  name,
  value,
  depth,
  initialExpandDepth,
  expandAll,
  searchQuery,
}: {
  name: string;
  value: any;
  depth: number;
  initialExpandDepth: number;
  expandAll: boolean | null;
  searchQuery: string;
}) {
  const isObject = value !== null && typeof value === "object";
  const isArray = Array.isArray(value);

  const [expanded, setExpanded] = useState<boolean>(
    expandAll !== null ? expandAll : depth < initialExpandDepth
  );

  React.useEffect(() => {
    if (expandAll !== null) {
      setExpanded(expandAll);
    }
  }, [expandAll]);

  // Handle Primitive rendering
  if (!isObject) {
    let formattedVal: React.ReactNode;
    let typeClass = "text-slate-300";

    if (value === null) {
      formattedVal = "null";
      typeClass = "text-rose-400 font-semibold";
    } else if (value === "__UNDEFINED__" || value === undefined) {
      formattedVal = "undefined";
      typeClass = "text-slate-500 italic";
    } else if (typeof value === "string") {
      if (value.startsWith("[Function")) {
        formattedVal = value;
        typeClass = "text-amber-400 italic";
      } else if (value === "[Circular Reference]") {
        formattedVal = value;
        typeClass = "text-orange-400 font-semibold";
      } else {
        formattedVal = `"${value}"`;
        typeClass = "text-emerald-400";
      }
    } else if (typeof value === "number") {
      formattedVal = String(value);
      typeClass = "text-blue-400";
    } else if (typeof value === "boolean") {
      formattedVal = value ? "true" : "false";
      typeClass = "text-purple-400 font-semibold";
    } else {
      formattedVal = String(value);
    }

    const matchesSearch =
      searchQuery &&
      (name.toLowerCase().includes(searchQuery) ||
        String(value).toLowerCase().includes(searchQuery));

    return (
      <div
        className={`flex items-start py-0.5 pl-4 hover:bg-slate-800/40 rounded ${
          matchesSearch ? "bg-amber-500/20 px-1" : ""
        }`}
      >
        <span className="text-slate-400 mr-1.5 font-medium">{name}:</span>
        <span className={`${typeClass} break-all`}>{formattedVal}</span>
      </div>
    );
  }

  // Handle Object / Array rendering
  const entries = isArray
    ? value.map((v, i) => [String(i), v] as [string, any])
    : Object.entries(value);

  const count = entries.length;

  return (
    <div className="py-0.5">
      <div
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1.5 cursor-pointer hover:bg-slate-800/60 rounded px-1 py-0.5 select-none"
      >
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        )}
        <span className="text-sky-300 font-medium">{name}:</span>
        <span className="text-slate-500 text-[11px]">
          {isArray ? `Array(${count})` : `Object {${count}}`}
        </span>
      </div>

      {expanded && (
        <div className="pl-4 ml-2 border-l border-slate-800 space-y-0.5 mt-0.5">
          {entries.map(([childKey, childVal]) => (
            <TreeNode
              key={childKey}
              name={childKey}
              value={childVal}
              depth={depth + 1}
              initialExpandDepth={initialExpandDepth}
              expandAll={expandAll}
              searchQuery={searchQuery}
            />
          ))}
        </div>
      )}
    </div>
  );
}
