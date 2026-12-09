"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Link2,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  Trash2,
  ArrowRight,
  ArrowLeftRight,
  Database,
  Layers,
  FileSpreadsheet,
  Eye,
  Settings2,
  X,
  Play,
  FolderOpen,
  Check,
} from "lucide-react";

export default function AdminConnectionsPage() {
  const [connections, setConnections] = useState<any[]>([]);
  const [workspaces, setWorkspaces] = useState<any[]>([]);
  const [workbooks, setWorkbooks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [msg, setMsg] = useState("");
  const [syncingConnId, setSyncingConnId] = useState<string | null>(null);

  // Create Wizard State
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [wizardSaving, setWizardSaving] = useState(false);
  const [wizardError, setWizardError] = useState<string | null>(null);

  // Wizard Form Fields
  const [connName, setConnName] = useState("");
  const [connDesc, setConnDesc] = useState("");
  const [connType, setConnType] = useState<"LOOKUP" | "REFERENCE" | "ONE_WAY_SYNC" | "TWO_WAY_SYNC">("LOOKUP");

  const [sourceWsId, setSourceWsId] = useState("");
  const [sourceWbId, setSourceWbId] = useState("");
  const [sourceSheetId, setSourceSheetId] = useState("");
  const [sourceColId, setSourceColId] = useState("0");
  const [sourceColName, setSourceColName] = useState("");

  const [targetWsId, setTargetWsId] = useState("");
  const [targetWbId, setTargetWbId] = useState("");
  const [targetSheetId, setTargetSheetId] = useState("");
  const [targetColId, setTargetColId] = useState("0");
  const [targetColName, setTargetColName] = useState("");

  // Lookup Specific Fields
  const [lookupSourceKeyCol, setLookupSourceKeyCol] = useState("0");
  const [lookupTargetKeyCol, setLookupTargetKeyCol] = useState("0");
  const [lookupReturnCol, setLookupReturnCol] = useState("1");

  // Dynamic Columns State
  const [sourceColumns, setSourceColumns] = useState<any[]>([]);
  const [targetColumns, setTargetColumns] = useState<any[]>([]);
  const [loadingSourceCols, setLoadingSourceCols] = useState(false);
  const [loadingTargetCols, setLoadingTargetCols] = useState(false);

  // Live Preview State
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState<any>(null);

  async function loadData() {
    setLoading(true);
    try {
      const [connRes, wsRes, wbRes] = await Promise.all([
        fetch("/api/admin/connections").then(r => r.json()),
        fetch("/api/admin/workspaces").then(r => r.json()),
        fetch("/api/admin/workbooks").then(r => r.json()),
      ]);
      setConnections(connRes.connections || []);
      setWorkspaces(wsRes.workspaces || []);
      setWorkbooks(wbRes.workbooks || []);
    } catch (e) {
      console.error("Failed to load connections:", e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  // Filtered connections
  const filteredConnections = connections.filter(c => {
    const matchSearch =
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.sourceWorkbook?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.targetWorkbook?.name?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchStatus = statusFilter === "ALL" || c.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const selectedSourceWb = workbooks.find(w => w.id === sourceWbId);
  const selectedTargetWb = workbooks.find(w => w.id === targetWbId);

  const sourceSheets = selectedSourceWb?.worksheets || selectedSourceWb?.sheets || [];
  const targetSheets = selectedTargetWb?.worksheets || selectedTargetWb?.sheets || [];

  useEffect(() => {
    if (sourceSheets.length > 0) {
      setSourceSheetId(sourceSheets[0].id || sourceSheets[0].sheetId || "");
    } else {
      setSourceSheetId("");
    }
  }, [sourceWbId, selectedSourceWb]);

  useEffect(() => {
    if (targetSheets.length > 0) {
      setTargetSheetId(targetSheets[0].id || targetSheets[0].sheetId || "");
    } else {
      setTargetSheetId("");
    }
  }, [targetWbId, selectedTargetWb]);

  // Load Source Columns when source sheet changes
  useEffect(() => {
    if (!sourceSheetId) {
      setSourceColumns([]);
      return;
    }
    setLoadingSourceCols(true);
    fetch(`/api/admin/worksheets/${sourceSheetId}/preview`)
      .then(r => r.json())
      .then(d => {
        if (d.success && d.columns?.length > 0) {
          setSourceColumns(d.columns);
          const first = d.columns[0];
          setSourceColId(String(first.index));
          setSourceColName(first.name || `Column ${first.letter}`);
          setLookupSourceKeyCol(String(first.index));
          const second = d.columns[1] || first;
          setLookupReturnCol(String(second.index));
        } else {
          const fallback = Array.from({ length: 8 }, (_, i) => ({
            index: i,
            letter: String.fromCharCode(65 + i),
            name: `Column ${String.fromCharCode(65 + i)}`,
          }));
          setSourceColumns(fallback);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingSourceCols(false));
  }, [sourceSheetId]);

  // Load Target Columns when target sheet changes
  useEffect(() => {
    if (!targetSheetId) {
      setTargetColumns([]);
      return;
    }
    setLoadingTargetCols(true);
    fetch(`/api/admin/worksheets/${targetSheetId}/preview`)
      .then(r => r.json())
      .then(d => {
        if (d.success && d.columns?.length > 0) {
          setTargetColumns(d.columns);
          const first = d.columns[0];
          setTargetColId(String(first.index));
          setTargetColName(first.name || `Column ${first.letter}`);
          setLookupTargetKeyCol(String(first.index));
        } else {
          const fallback = Array.from({ length: 8 }, (_, i) => ({
            index: i,
            letter: String.fromCharCode(65 + i),
            name: `Column ${String.fromCharCode(65 + i)}`,
          }));
          setTargetColumns(fallback);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingTargetCols(false));
  }, [targetSheetId]);

  async function handleToggleStatus(id: string, currentStatus: string) {
    const nextStatus = currentStatus === "ACTIVE" ? "DISABLED" : "ACTIVE";
    try {
      const res = await fetch(`/api/admin/connections/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        setMsg(`Connection ${nextStatus === "ACTIVE" ? "activated" : "disabled"}`);
        loadData();
      }
    } catch (e) {
      console.error(e);
    }
  }

  async function handleDeleteConnection(id: string) {
    if (!confirm("Are you sure you want to delete this spreadsheet connection from PostgreSQL?")) return;
    try {
      const res = await fetch(`/api/admin/connections/${id}`, { method: "DELETE" });
      if (res.ok) {
        setMsg("✅ Connection deleted successfully");
        loadData();
      }
    } catch (e) {
      console.error(e);
    }
  }

  async function handleManualSync(id: string) {
    setSyncingConnId(id);
    try {
      const res = await fetch(`/api/admin/connections/${id}/sync`, { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setMsg(`✅ ${data.message || "Connection synced successfully"}`);
        loadData();
      } else {
        setMsg(`❌ ${data.error || "Failed to sync connection"}`);
      }
    } catch (e: any) {
      setMsg(`❌ ${e.message || "Network error"}`);
    } finally {
      setSyncingConnId(null);
    }
  }

  async function fetchLivePreview() {
    setPreviewLoading(true);
    setWizardError(null);
    try {
      const res = await fetch("/api/admin/connections/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: connName || "Preview",
          connectionType: connType,
          sourceWorkbookId: sourceWbId,
          sourceWorksheetId: sourceSheetId,
          sourceColumnId: sourceColId,
          targetWorkbookId: targetWbId,
          targetWorksheetId: targetSheetId,
          targetColumnId: targetColId,
          lookupConfig:
            connType === "LOOKUP"
              ? {
                  sourceKeyCol: lookupSourceKeyCol,
                  targetKeyCol: lookupTargetKeyCol,
                  returnCol: lookupReturnCol,
                }
              : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setWizardError(data.error || "Failed to load live preview");
      } else {
        setPreviewData(data.preview);
      }
    } catch (err: any) {
      setWizardError(err.message || "Failed to load preview");
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleSaveConnection(e: React.FormEvent) {
    e.preventDefault();
    setWizardSaving(true);
    setWizardError(null);

    try {
      const res = await fetch("/api/admin/connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: connName.trim(),
          description: connDesc.trim() || undefined,
          connectionType: connType,
          syncDirection: connType === "TWO_WAY_SYNC" ? "TWO_WAY" : "ONE_WAY",
          sourceWorkspaceId: sourceWsId || undefined,
          sourceWorkbookId: sourceWbId,
          sourceWorksheetId: sourceSheetId,
          sourceColumnId: sourceColId,
          sourceColumnName: sourceColName || `Column ${sourceColId}`,
          targetWorkspaceId: targetWsId || undefined,
          targetWorkbookId: targetWbId,
          targetWorksheetId: targetSheetId,
          targetColumnId: targetColId,
          targetColumnName: targetColName || `Column ${targetColId}`,
          lookupConfig:
            connType === "LOOKUP"
              ? {
                  sourceKeyCol: lookupSourceKeyCol,
                  targetKeyCol: lookupTargetKeyCol,
                  returnCol: lookupReturnCol,
                }
              : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setWizardError(data.error || "Failed to create connection");
      } else {
        setMsg("✅ Connection created and synced successfully!");
        setIsWizardOpen(false);
        setWizardStep(1);
        loadData();
      }
    } catch (err: any) {
      setWizardError(err.message || "Network error");
    } finally {
      setWizardSaving(false);
    }
  }

  const CONNECTION_TYPES = [
    {
      id: "LOOKUP",
      title: "Relational Key Lookup (VLOOKUP)",
      badge: "VLOOKUP",
      badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
      icon: "🔍",
      shortDesc: "Matches rows across sheets by a common Key (e.g. Employee ID, SKU) and pulls data into the target column.",
      detailedDesc:
        "When a target row has a Key (e.g. 'EMP-001') that matches a source row's Key, the system automatically retrieves the specified return column (e.g. 'Department' or 'Salary') and populates the target cell.",
    },
    {
      id: "ONE_WAY_SYNC",
      title: "One-Way Master Data Push",
      badge: "1-WAY SYNC",
      badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
      icon: "➡️",
      shortDesc: "Master-to-Replica continuous data pipe. Source column edits automatically overwrite the target column.",
      detailedDesc:
        "The source spreadsheet serves as the single source of truth. Whenever any cell in the source column is edited, inserted, or cleared, the corresponding row in the target column is updated immediately.",
    },
    {
      id: "REFERENCE",
      title: "Direct Cell-to-Cell Reference",
      badge: "REFERENCE",
      badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
      icon: "🔗",
      shortDesc: "Live cell reference link. Preserves formulas, numbers, and strings from source column to target column.",
      detailedDesc:
        "Target spreadsheet references the source column row-for-row. Any cell calculations or direct edits in the source column mirror to the target workbook.",
    },
    {
      id: "TWO_WAY_SYNC",
      title: "Bi-Directional Synchronous Mirror",
      badge: "2-WAY SYNC",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
      icon: "🔄",
      shortDesc: "Bi-directional mirror. Edits made in either spreadsheet synchronize to the other without loops.",
      detailedDesc:
        "Both spreadsheets stay synchronized. Editing Column A in Workbook 1 updates Column B in Workbook 2, and editing Column B in Workbook 2 updates Column A in Workbook 1.",
    },
  ];

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto animate-in fade-in duration-200 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <h1 className="text-2xl font-bold text-[#131b2e] tracking-tight flex items-center gap-2.5">
            <Link2 className="h-6 w-6 text-[#0052cc]" />
            <span>Spreadsheet Connections & Data Pipelines</span>
          </h1>
          <p className="text-xs text-[#505f76] mt-0.5">
            Connect worksheets and workbooks with real-time Relational Lookup, One-Way Sync, Reference Links, and Bi-Directional Mirrors.
          </p>
        </div>

        <button
          onClick={() => {
            setIsWizardOpen(true);
            setWizardStep(1);
            setWizardError(null);
            setPreviewData(null);
          }}
          className="px-4 py-2.5 bg-[#0052cc] hover:bg-[#0043a8] text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md shadow-blue-600/20 transition-all self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>New Connection</span>
        </button>
      </div>

      {msg && (
        <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center justify-between shadow-sm">
          <span className="font-bold">{msg}</span>
          <button onClick={() => setMsg("")} className="text-emerald-600 hover:text-emerald-950 font-bold">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-center gap-3 bg-white p-3.5 rounded-xl border border-[#e2e7ff] shadow-sm">
        <div className="relative flex-1 w-full">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#737686]" />
          <input
            type="text"
            placeholder="Search connections by name, source, or target workbook..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-[#c3c6d7] rounded-lg text-[#131b2e] placeholder-[#737686] focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 outline-none transition-all"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          {["ALL", "ACTIVE", "DISABLED"].map(st => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === st
                  ? "bg-[#0052cc] text-white shadow-sm"
                  : "bg-[#f2f3ff] text-[#505f76] hover:text-[#131b2e]"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Connections List */}
      {loading ? (
        <div className="text-center py-16 text-[#737686] text-xs font-mono flex flex-col items-center gap-2">
          <RefreshCw className="h-6 w-6 animate-spin text-[#004ac6]" />
          <span>Loading spreadsheet connections...</span>
        </div>
      ) : filteredConnections.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-[#c3c6d7] p-8 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-[#f2f3ff] text-[#0052cc] flex items-center justify-center mx-auto mb-3">
            <Link2 className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-bold text-[#131b2e]">No spreadsheet connections found</h3>
          <p className="text-xs text-[#505f76] mt-1 max-w-sm mx-auto">
            Create connections to cross-reference employee rosters, lookup salaries, or synchronize inventory data across sheets.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredConnections.map(conn => {
            const typeMeta = CONNECTION_TYPES.find(t => t.id === conn.connectionType) || CONNECTION_TYPES[0];
            const isSyncing = syncingConnId === conn.id;

            return (
              <div
                key={conn.id}
                className="bg-white border border-[#e2e7ff] rounded-2xl p-5 hover:border-[#c3c6d7] transition-all space-y-4 shadow-sm flex flex-col justify-between"
              >
                {/* Card Header */}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-[#131b2e] tracking-tight">{conn.name}</h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase ${
                          conn.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-slate-100 text-slate-600 border border-slate-200"
                        }`}
                      >
                        {conn.status}
                      </span>
                    </div>
                    {conn.description && (
                      <p className="text-xs text-[#505f76] mt-0.5">{conn.description}</p>
                    )}
                  </div>

                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border ${typeMeta.badgeClass}`}>
                    {typeMeta.badge}
                  </span>
                </div>

                {/* Source -> Target Visual Diagram */}
                <div className="bg-[#faf8ff] border border-[#e2e7ff] rounded-xl p-3.5 flex items-center justify-between text-xs font-mono gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] text-[#737686] uppercase block font-sans font-bold">
                      SOURCE
                    </span>
                    <span className="text-[#004ac6] font-bold truncate block">
                      📄 {conn.sourceWorkbook?.name || "Workbook"}
                    </span>
                    <span className="text-[#505f76] text-[11px]">
                      Col: {conn.sourceColumnName || `Col ${conn.sourceColumnId}`}
                    </span>
                  </div>

                  <div className="shrink-0 text-[#0052cc] px-2">
                    {conn.connectionType === "TWO_WAY_SYNC" ? (
                      <ArrowLeftRight className="h-4 w-4" />
                    ) : (
                      <ArrowRight className="h-4 w-4" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 text-right">
                    <span className="text-[10px] text-[#737686] uppercase block font-sans font-bold">
                      TARGET
                    </span>
                    <span className="text-emerald-700 font-bold truncate block">
                      📄 {conn.targetWorkbook?.name || "Workbook"}
                    </span>
                    <span className="text-[#505f76] text-[11px]">
                      Col: {conn.targetColumnName || `Col ${conn.targetColumnId}`}
                    </span>
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="flex items-center justify-between pt-2 border-t border-[#e2e7ff] text-xs">
                  <span className="text-[#737686] text-[11px] font-mono">
                    Synced: {conn.lastSyncAt ? new Date(conn.lastSyncAt).toLocaleTimeString() : "Ready"}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleManualSync(conn.id)}
                      disabled={isSyncing}
                      className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-[#0052cc] rounded-lg text-xs font-bold transition-colors flex items-center gap-1 border border-blue-200 disabled:opacity-50"
                      title="Trigger immediate sync from source to target"
                    >
                      <RefreshCw className={`h-3 w-3 ${isSyncing ? "animate-spin" : ""}`} />
                      <span>{isSyncing ? "Syncing..." : "Sync Now"}</span>
                    </button>

                    <button
                      onClick={() => handleToggleStatus(conn.id, conn.status)}
                      className="px-2.5 py-1 bg-[#f2f3ff] hover:bg-[#e2e7ff] text-[#505f76] hover:text-[#131b2e] rounded-lg text-xs font-semibold transition-colors"
                    >
                      {conn.status === "ACTIVE" ? "Disable" : "Enable"}
                    </button>
                    <button
                      onClick={() => handleDeleteConnection(conn.id)}
                      className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                      title="Delete Connection"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* CREATE CONNECTION WIZARD MODAL */}
      {/* ========================================================================= */}
      {isWizardOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white border border-[#e2e7ff] rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Wizard Header */}
            <div className="px-6 py-4 border-b border-[#e2e7ff] flex items-center justify-between bg-[#faf8ff]">
              <div>
                <h2 className="text-base font-bold text-[#131b2e] flex items-center gap-2">
                  <Link2 className="h-5 w-5 text-[#0052cc]" />
                  <span>Create Spreadsheet Connection</span>
                </h2>
                <p className="text-xs text-[#505f76] mt-0.5">Step {wizardStep} of 5</p>
              </div>
              <button
                onClick={() => setIsWizardOpen(false)}
                className="text-[#737686] hover:text-[#131b2e] p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Step Indicators */}
            <div className="grid grid-cols-5 border-b border-[#e2e7ff] text-center text-xs font-bold bg-[#f8f9ff]">
              {[
                { step: 1, label: "1. Source" },
                { step: 2, label: "2. Target" },
                { step: 3, label: "3. Type & Config" },
                { step: 4, label: "4. Live Preview" },
                { step: 5, label: "5. Confirm" },
              ].map(s => (
                <div
                  key={s.step}
                  className={`py-2.5 transition-colors ${
                    wizardStep === s.step
                      ? "bg-white text-[#0052cc] border-b-2 border-[#0052cc]"
                      : wizardStep > s.step
                      ? "text-emerald-700"
                      : "text-[#757b90]"
                  }`}
                >
                  {s.label}
                </div>
              ))}
            </div>

            {/* Step Content */}
            <div className="p-6 flex-1 overflow-y-auto space-y-5">
              {wizardError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{wizardError}</span>
                </div>
              )}

              {/* STEP 1: SOURCE SELECTION */}
              {wizardStep === 1 && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#131b2e]">Step 1: Choose Source Spreadsheet</h3>
                    <p className="text-xs text-[#505f76] mt-0.5">
                      Select the workbook, worksheet, and column that will provide the source data.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#505f76] mb-1">
                      Source Workspace (Optional)
                    </label>
                    <select
                      value={sourceWsId}
                      onChange={e => setSourceWsId(e.target.value)}
                      className="w-full bg-[#f8f9ff] border border-[#c3c6d7] rounded-xl px-3.5 py-2.5 text-xs text-[#131b2e] focus:outline-none focus:border-[#0052cc]"
                    >
                      <option value="">-- Direct Workbook (Any Workspace) --</option>
                      {workspaces.map(ws => (
                        <option key={ws.id} value={ws.id}>🗂️ {ws.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#505f76] mb-1">
                      Source Workbook *
                    </label>
                    <select
                      value={sourceWbId}
                      onChange={e => setSourceWbId(e.target.value)}
                      className="w-full bg-[#f8f9ff] border border-[#c3c6d7] rounded-xl px-3.5 py-2.5 text-xs text-[#131b2e] focus:outline-none focus:border-[#0052cc]"
                      required
                    >
                      <option value="">-- Select Source Workbook --</option>
                      {workbooks.map(wb => (
                        <option key={wb.id} value={wb.id}>📄 {wb.name}</option>
                      ))}
                    </select>
                  </div>

                  {selectedSourceWb && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-[#505f76] mb-1">
                          Source Worksheet *
                        </label>
                        <select
                          value={sourceSheetId}
                          onChange={e => setSourceSheetId(e.target.value)}
                          className="w-full bg-[#f8f9ff] border border-[#c3c6d7] rounded-xl px-3.5 py-2.5 text-xs text-[#131b2e] focus:outline-none focus:border-[#0052cc]"
                          required
                        >
                          <option value="">-- Select Source Worksheet --</option>
                          {sourceSheets.map((sh: any) => (
                            <option key={sh.id || sh.sheetId} value={sh.id || sh.sheetId}>
                              📋 {sh.name || "Sheet"}
                            </option>
                          ))}
                        </select>
                      </div>

                      {sourceSheetId && (
                        <div>
                          <label className="block text-xs font-semibold text-[#505f76] mb-1">
                            Source Column (Data Field) *
                          </label>
                          {loadingSourceCols ? (
                            <div className="py-2 text-xs text-[#757b90] font-mono">Loading columns...</div>
                          ) : (
                            <select
                              value={sourceColId}
                              onChange={e => {
                                setSourceColId(e.target.value);
                                const found = sourceColumns.find(c => String(c.index) === e.target.value);
                                setSourceColName(found?.name || `Column ${found?.letter || e.target.value}`);
                              }}
                              className="w-full bg-white border border-[#c3c6d7] rounded-xl px-3.5 py-2.5 text-xs text-[#131b2e] font-medium focus:outline-none focus:border-[#0052cc]"
                            >
                              {sourceColumns.map((col: any) => (
                                <option key={col.index} value={String(col.index)}>
                                  Col {col.letter || String.fromCharCode(65 + col.index)}: {col.name || `Column ${col.letter}`}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* STEP 2: TARGET SELECTION */}
              {wizardStep === 2 && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#131b2e]">Step 2: Choose Target Destination Spreadsheet</h3>
                    <p className="text-xs text-[#505f76] mt-0.5">
                      Select the destination workbook, worksheet, and column that will receive the synced data.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#505f76] mb-1">
                      Target Workspace (Optional)
                    </label>
                    <select
                      value={targetWsId}
                      onChange={e => setTargetWsId(e.target.value)}
                      className="w-full bg-[#f8f9ff] border border-[#c3c6d7] rounded-xl px-3.5 py-2.5 text-xs text-[#131b2e] focus:outline-none focus:border-[#0052cc]"
                    >
                      <option value="">-- Direct Workbook (Any Workspace) --</option>
                      {workspaces.map(ws => (
                        <option key={ws.id} value={ws.id}>🗂️ {ws.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#505f76] mb-1">
                      Target Workbook *
                    </label>
                    <select
                      value={targetWbId}
                      onChange={e => setTargetWbId(e.target.value)}
                      className="w-full bg-[#f8f9ff] border border-[#c3c6d7] rounded-xl px-3.5 py-2.5 text-xs text-[#131b2e] focus:outline-none focus:border-[#0052cc]"
                      required
                    >
                      <option value="">-- Select Target Workbook --</option>
                      {workbooks.filter(w => w.id !== sourceWbId).map(wb => (
                        <option key={wb.id} value={wb.id}>📄 {wb.name}</option>
                      ))}
                    </select>
                  </div>

                  {selectedTargetWb && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-[#505f76] mb-1">
                          Target Worksheet *
                        </label>
                        <select
                          value={targetSheetId}
                          onChange={e => setTargetSheetId(e.target.value)}
                          className="w-full bg-[#f8f9ff] border border-[#c3c6d7] rounded-xl px-3.5 py-2.5 text-xs text-[#131b2e] focus:outline-none focus:border-[#0052cc]"
                          required
                        >
                          <option value="">-- Select Target Worksheet --</option>
                          {targetSheets.map((sh: any) => (
                            <option key={sh.id || sh.sheetId} value={sh.id || sh.sheetId}>
                              📋 {sh.name || "Sheet"}
                            </option>
                          ))}
                        </select>
                      </div>

                      {targetSheetId && (
                        <div>
                          <label className="block text-xs font-semibold text-[#505f76] mb-1">
                            Target Column (Destination Field) *
                          </label>
                          {loadingTargetCols ? (
                            <div className="py-2 text-xs text-[#757b90] font-mono">Loading columns...</div>
                          ) : (
                            <select
                              value={targetColId}
                              onChange={e => {
                                setTargetColId(e.target.value);
                                const found = targetColumns.find(c => String(c.index) === e.target.value);
                                setTargetColName(found?.name || `Column ${found?.letter || e.target.value}`);
                              }}
                              className="w-full bg-white border border-[#c3c6d7] rounded-xl px-3.5 py-2.5 text-xs text-[#131b2e] font-medium focus:outline-none focus:border-[#0052cc]"
                            >
                              {targetColumns.map((col: any) => (
                                <option key={col.index} value={String(col.index)}>
                                  Col {col.letter || String.fromCharCode(65 + col.index)}: {col.name || `Column ${col.letter}`}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* STEP 3: CONNECTION TYPE & CONFIG */}
              {wizardStep === 3 && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-sm font-bold text-[#131b2e]">Step 3: Define Connection Semantics & Behavior</h3>
                    <p className="text-xs text-[#505f76] mt-0.5">
                      Choose how data flows between the source and target spreadsheets.
                    </p>
                  </div>

                  {/* 4 Connection Types with rich visual cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {CONNECTION_TYPES.map(t => {
                      const isSel = connType === t.id;
                      return (
                        <div
                          key={t.id}
                          onClick={() => setConnType(t.id as any)}
                          className={`p-4 rounded-2xl border text-left cursor-pointer transition-all space-y-2 ${
                            isSel
                              ? "bg-blue-50/70 border-[#0052cc] ring-2 ring-[#0052cc]/20 shadow-sm"
                              : "bg-white border-[#e2e7ff] hover:bg-slate-50/70"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xl">{t.icon}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${t.badgeClass}`}>
                              {t.badge}
                            </span>
                          </div>
                          <div className="font-bold text-xs text-[#131b2e]">{t.title}</div>
                          <p className="text-[11px] text-[#5c647a] leading-relaxed">{t.shortDesc}</p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Selected Type Detailed Guide Card */}
                  <div className="p-4 rounded-xl bg-[#f8f9ff] border border-[#e2e7ff] text-xs text-[#131b2e] space-y-1">
                    <span className="font-bold text-[#0052cc]">Behavior Summary: </span>
                    <span className="text-[#505f76]">
                      {CONNECTION_TYPES.find(t => t.id === connType)?.detailedDesc}
                    </span>
                  </div>

                  {/* Specific LOOKUP Fields */}
                  {connType === "LOOKUP" && (
                    <div className="p-5 rounded-2xl border border-purple-200 bg-purple-50/40 space-y-4">
                      <div className="font-bold text-xs text-purple-900 flex items-center gap-1.5">
                        <span>🔍</span>
                        <span>Key Match Configuration (VLOOKUP Join)</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-[#5c647a] mb-1">
                            1. Target Sheet Match Key
                          </label>
                          <select
                            value={lookupTargetKeyCol}
                            onChange={e => setLookupTargetKeyCol(e.target.value)}
                            className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3 py-2 text-xs text-[#131b2e]"
                          >
                            {targetColumns.map((col: any) => (
                              <option key={col.index} value={String(col.index)}>
                                Col {col.letter}: {col.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-[#5c647a] mb-1">
                            2. Source Sheet Match Key
                          </label>
                          <select
                            value={lookupSourceKeyCol}
                            onChange={e => setLookupSourceKeyCol(e.target.value)}
                            className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3 py-2 text-xs text-[#131b2e]"
                          >
                            {sourceColumns.map((col: any) => (
                              <option key={col.index} value={String(col.index)}>
                                Col {col.letter}: {col.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-[#5c647a] mb-1">
                            3. Source Return Column
                          </label>
                          <select
                            value={lookupReturnCol}
                            onChange={e => setLookupReturnCol(e.target.value)}
                            className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3 py-2 text-xs text-[#131b2e]"
                          >
                            {sourceColumns.map((col: any) => (
                              <option key={col.index} value={String(col.index)}>
                                Col {col.letter}: {col.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Connection Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <div>
                      <label className="block text-xs font-semibold text-[#505f76] mb-1">
                        Connection Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={connName}
                        onChange={e => setConnName(e.target.value)}
                        placeholder="e.g. Sync Employee Names to Payroll"
                        className="w-full bg-white border border-[#c3c6d7] rounded-xl px-3.5 py-2.5 text-xs text-[#131b2e]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#505f76] mb-1">
                        Description (Optional)
                      </label>
                      <input
                        type="text"
                        value={connDesc}
                        onChange={e => setConnDesc(e.target.value)}
                        placeholder="e.g. Daily propagation of employee rosters"
                        className="w-full bg-white border border-[#c3c6d7] rounded-xl px-3.5 py-2.5 text-xs text-[#131b2e]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 4: LIVE PREVIEW & VALIDATION */}
              {wizardStep === 4 && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-[#131b2e]">Step 4: Live Data Pipeline Simulation</h3>
                      <p className="text-xs text-[#505f76] mt-0.5">
                        Simulate how data from source rows will map into target destination cells.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={fetchLivePreview}
                      disabled={previewLoading}
                      className="px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-[#0052cc] rounded-xl text-xs font-bold flex items-center gap-1.5 border border-blue-200"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${previewLoading ? "animate-spin" : ""}`} />
                      <span>Simulate Pipeline</span>
                    </button>
                  </div>

                  {previewLoading ? (
                    <div className="p-12 text-center text-xs font-mono text-[#757b90] flex flex-col items-center gap-2">
                      <RefreshCw className="h-6 w-6 animate-spin text-[#0052cc]" />
                      <span>Simulating connection against PostgreSQL data...</span>
                    </div>
                  ) : previewData ? (
                    <div className="space-y-4">
                      <div className="overflow-x-auto border border-[#e2e7ff] rounded-2xl bg-white shadow-sm">
                        <table className="w-full text-xs text-left">
                          <thead>
                            <tr className="bg-[#f8f9ff] border-b border-[#e2e7ff] text-[#5c647a] font-bold">
                              <th className="px-4 py-3">Row</th>
                              <th className="px-4 py-3 text-[#0052cc]">Source Column Value</th>
                              <th className="px-4 py-3 text-[#757b90]">Target Before</th>
                              <th className="px-4 py-3 text-emerald-700">Target After Sync</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#f0f3ff] font-mono">
                            {previewData.previewRows?.map((row: any) => (
                              <tr key={row.row} className="hover:bg-slate-50/80">
                                <td className="px-4 py-2.5 font-bold text-[#131b2e]">{row.row === 0 ? "Header" : `Row ${row.row}`}</td>
                                <td className="px-4 py-2.5 text-[#0052cc] font-semibold">{String(row.sourceVal || "—")}</td>
                                <td className="px-4 py-2.5 text-[#757b90]">{String(row.targetValBefore || "—")}</td>
                                <td className="px-4 py-2.5 text-emerald-700 font-bold bg-emerald-50/40">{String(row.targetValAfter || "—")}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    <div className="p-8 text-center bg-[#f8f9ff] rounded-2xl border border-dashed border-[#c3c6d7] text-xs text-[#505f76] space-y-2">
                      <Play className="h-6 w-6 mx-auto text-[#0052cc]" />
                      <p className="font-bold text-[#131b2e]">Ready for Live Simulation</p>
                      <p>Click &quot;Simulate Pipeline&quot; above to preview live row transformations before creating.</p>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 5: FINAL CONFIRMATION */}
              {wizardStep === 5 && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#131b2e]">Step 5: Review & Confirm Connection</h3>
                    <p className="text-xs text-[#505f76] mt-0.5">
                      Confirm configuration details. Once created, initial data will be synchronized immediately.
                    </p>
                  </div>

                  <div className="bg-[#f8f9ff] border border-[#e2e7ff] rounded-2xl p-5 space-y-3 text-xs">
                    <div className="flex items-center justify-between pb-2 border-b border-[#e2e7ff]">
                      <span className="text-[#5c647a] font-bold">Connection Name:</span>
                      <span className="font-bold text-[#131b2e]">{connName || "Untitled Connection"}</span>
                    </div>

                    <div className="flex items-center justify-between pb-2 border-b border-[#e2e7ff]">
                      <span className="text-[#5c647a] font-bold">Connection Type:</span>
                      <span className="font-bold text-[#0052cc]">{connType}</span>
                    </div>

                    <div className="flex items-center justify-between pb-2 border-b border-[#e2e7ff]">
                      <span className="text-[#5c647a] font-bold">Source:</span>
                      <span className="font-mono text-[#131b2e]">
                        {selectedSourceWb?.name} › {sourceColName || `Col ${sourceColId}`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[#5c647a] font-bold">Target:</span>
                      <span className="font-mono text-emerald-700 font-bold">
                        {selectedTargetWb?.name} › {targetColName || `Col ${targetColId}`}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Wizard Navigation Footer */}
            <div className="px-6 py-4 border-t border-[#e2e7ff] bg-[#faf8ff] flex items-center justify-between">
              {wizardStep > 1 ? (
                <button
                  type="button"
                  onClick={() => setWizardStep(s => s - 1)}
                  className="px-4 py-2 border border-[#c3c6d7] text-xs font-semibold text-[#505f76] hover:bg-slate-100 rounded-xl transition-colors"
                >
                  ← Back
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                {wizardStep < 5 ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (wizardStep === 1 && !sourceWbId) {
                        setWizardError("Please select a source workbook");
                        return;
                      }
                      if (wizardStep === 2 && !targetWbId) {
                        setWizardError("Please select a target workbook");
                        return;
                      }
                      if (wizardStep === 3 && !connName.trim()) {
                        setWizardError("Please provide a connection name");
                        return;
                      }
                      setWizardError(null);
                      setWizardStep(s => s + 1);
                      if (wizardStep === 3) fetchLivePreview();
                    }}
                    className="px-5 py-2.5 bg-[#0052cc] hover:bg-[#0043a8] text-white text-xs font-bold rounded-xl transition-all shadow-sm flex items-center gap-1.5"
                  >
                    <span>Continue</span>
                    <span>→</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSaveConnection}
                    disabled={wizardSaving}
                    className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-all shadow-sm flex items-center gap-2"
                  >
                    <span>✓</span>
                    <span>{wizardSaving ? "Creating & Syncing..." : "Create & Synchronize Connection"}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
