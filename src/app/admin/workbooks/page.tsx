"use client";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  FileSpreadsheet,
  Plus,
  Search,
  Upload,
  FolderOpen,
  Edit2,
  Trash2,
  ExternalLink,
  ChevronRight,
  X,
  Table,
  LayoutGrid,
  Filter,
  Layers,
} from "lucide-react";

export default function AdminWorkbooksPage() {
  const [workbooks, setWorkbooks] = useState<any[]>([]);
  const [workspaces, setWorkspaces] = useState<any[]>([]);
  const [selectedWs, setSelectedWs] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

  // Create Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newWbName, setNewWbName] = useState("");
  const [newWbDesc, setNewWbDesc] = useState("");
  const [newWbWorkspaceId, setNewWbWorkspaceId] = useState("");
  const [creating, setCreating] = useState(false);

  // Import Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importWsId, setImportWsId] = useState("");
  const [importing, setImporting] = useState(false);

  // Rename Modal
  const [renamingWb, setRenamingWb] = useState<any>(null);
  const [renameValue, setRenameValue] = useState("");

  async function loadData() {
    setLoading(true);
    try {
      const [wbRes, wsRes] = await Promise.all([
        fetch("/api/admin/workbooks").then(r => r.json()),
        fetch("/api/admin/workspaces").then(r => r.json()),
      ]);
      setWorkbooks(wbRes.workbooks || []);
      setWorkspaces(wsRes.workspaces || []);
    } catch (e) {
      console.error("Failed to load workbooks:", e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleCreateWorkbook(e: React.FormEvent) {
    e.preventDefault();
    if (!newWbName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/admin/workbooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newWbName.trim(),
          description: newWbDesc.trim() || undefined,
          workspaceId: newWbWorkspaceId || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setMsg("✅ Workbook created successfully");
        setShowCreateModal(false);
        setNewWbName("");
        setNewWbDesc("");
        setNewWbWorkspaceId("");
        loadData();
      } else {
        setMsg("❌ " + (data.error || "Failed to create workbook"));
      }
    } catch (e: any) {
      setMsg("❌ " + (e.message || "Network error"));
    } finally {
      setCreating(false);
    }
  }

  async function handleImportSpreadsheet(e: React.FormEvent) {
    e.preventDefault();
    if (!importFile) return;
    setImporting(true);
    try {
      const formData = new FormData();
      formData.append("file", importFile);
      if (importWsId) formData.append("workspaceId", importWsId);

      const res = await fetch("/api/persistence/workbooks/import", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setMsg(`✅ Imported spreadsheet "${data.data?.workbook?.name || importFile.name}" successfully!`);
        setShowImportModal(false);
        setImportFile(null);
        setImportWsId("");
        loadData();
      } else {
        setMsg("❌ " + (data.error || "Failed to import spreadsheet"));
      }
    } catch (err: any) {
      setMsg("❌ " + (err.message || "Network error while importing"));
    } finally {
      setImporting(false);
    }
  }

  async function handleRenameWorkbook(e: React.FormEvent) {
    e.preventDefault();
    if (!renamingWb || !renameValue.trim()) return;
    try {
      const res = await fetch(`/api/admin/workbooks/${renamingWb.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: renameValue.trim() }),
      });
      if (res.ok) {
        setMsg("✅ Workbook renamed successfully");
        setRenamingWb(null);
        loadData();
      } else {
        const d = await res.json();
        setMsg("❌ " + (d.error || "Failed to rename workbook"));
      }
    } catch (e: any) {
      setMsg("❌ " + (e.message || "Network error"));
    }
  }

  async function handleDeleteWorkbook(wb: any) {
    if (!confirm(`Are you sure you want to delete workbook "${wb.name}"? This action cannot be undone.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/workbooks/${wb.id}`, { method: "DELETE" });
      if (res.ok) {
        setMsg("✅ Workbook deleted");
        loadData();
      } else {
        const d = await res.json();
        setMsg("❌ " + (d.error || "Failed to delete workbook"));
      }
    } catch (e: any) {
      setMsg("❌ " + (e.message || "Network error"));
    }
  }

  const filteredWorkbooks = workbooks.filter(wb => {
    const matchesSearch = wb.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (wb.description && wb.description.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesWs = selectedWs === "ALL" || wb.workspaces?.some((w: any) => w.id === selectedWs);
    return matchesSearch && matchesWs;
  });

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <h1 className="text-2xl font-bold text-[#131b2e] tracking-tight">Workbooks</h1>
          <p className="text-xs text-[#505f76] mt-0.5">
            Relational spreadsheet entities backed by PostgreSQL event-sourcing persistence.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowImportModal(true)}
            className="px-3.5 py-2 rounded-lg bg-white hover:bg-[#f2f3ff] border border-[#c3c6d7] text-xs font-semibold text-[#131b2e] transition-colors flex items-center gap-2 shadow-sm"
          >
            <Upload className="h-3.5 w-3.5 text-[#004ac6]" />
            <span>Import Sheet</span>
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-3.5 py-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold flex items-center gap-2 shadow-sm shadow-blue-600/20 transition-all"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Workbook</span>
          </button>
        </div>
      </div>

      {/* Status Alert Banner */}
      {msg && (
        <div className="p-3.5 rounded-lg text-xs bg-white border border-[#e2e7ff] flex items-center justify-between shadow-sm font-mono text-[#131b2e]">
          <span>{msg}</span>
          <button onClick={() => setMsg("")} className="text-[#737686] hover:text-[#131b2e]">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Filters Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-3.5 bg-white border border-[#e2e7ff] rounded-xl shadow-sm">
        <div className="flex items-center gap-3 w-full sm:w-auto flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-[#737686] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search workbooks by name or description..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-lg border border-[#c3c6d7] bg-white text-xs text-[#131b2e] placeholder-[#737686] focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 outline-none transition-all"
            />
          </div>

          <div className="w-48">
            <select
              value={selectedWs}
              onChange={e => setSelectedWs(e.target.value)}
              className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3 py-2 text-xs text-[#131b2e] focus:border-[#004ac6] outline-none cursor-pointer"
            >
              <option value="ALL">All Workspaces</option>
              {workspaces.map(ws => (
                <option key={ws.id} value={ws.id}>🗂️ {ws.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Grid/Table Switcher */}
        <div className="flex items-center gap-1 p-1 bg-[#f2f3ff] border border-[#c3c6d7]/50 rounded-lg">
          <button
            onClick={() => setViewMode("grid")}
            className={`p-1.5 rounded-md text-xs transition-colors ${viewMode === "grid" ? "bg-white text-[#004ac6] shadow-sm" : "text-[#737686] hover:text-[#131b2e]"}`}
            title="Grid View"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            onClick={() => setViewMode("table")}
            className={`p-1.5 rounded-md text-xs transition-colors ${viewMode === "table" ? "bg-white text-[#004ac6] shadow-sm" : "text-[#737686] hover:text-[#131b2e]"}`}
            title="Table View"
          >
            <Table className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Workbooks Main View */}
      {loading ? (
        <div className="p-16 text-center text-[#737686] text-xs font-mono">
          Loading spreadsheet repository...
        </div>
      ) : filteredWorkbooks.length === 0 ? (
        <div className="bg-white border border-[#e2e7ff] rounded-xl p-16 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 rounded-lg bg-[#f2f3ff] text-[#737686] flex items-center justify-center mx-auto">
            <FileSpreadsheet className="h-6 w-6" />
          </div>
          <div className="text-sm font-bold text-[#131b2e]">No workbooks found</div>
          <p className="text-xs text-[#505f76] max-w-sm mx-auto">
            No spreadsheets match your filter. Create a new workbook to start managing relational sheets.
          </p>
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold transition-colors"
          >
            + Create Workbook
          </button>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredWorkbooks.map(wb => (
            <div
              key={wb.id}
              className="crystal-card p-5 rounded-xl flex flex-col justify-between group space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
                      <FileSpreadsheet className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="font-bold text-sm text-[#131b2e] tracking-tight group-hover:text-[#004ac6] transition-colors">
                        {wb.name}
                      </div>
                      <div className="text-[11px] text-[#505f76] line-clamp-1 mt-0.5">
                        {wb.description || "Relational spreadsheet asset"}
                      </div>
                    </div>
                  </div>

                  <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                    v{wb.version || 1}
                  </span>
                </div>

                {/* Workspace Tag */}
                <div className="flex items-center gap-2 pt-3 border-t border-[#e2e7ff] text-xs text-[#505f76]">
                  <FolderOpen className="h-3.5 w-3.5 text-[#737686]" />
                  <span>{wb.workspaces?.[0]?.name || "Unassigned"}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-3 border-t border-[#e2e7ff]">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      setRenamingWb(wb);
                      setRenameValue(wb.name);
                    }}
                    className="p-1.5 text-[#737686] hover:text-[#131b2e] hover:bg-[#f2f3ff] rounded-md transition-colors"
                    title="Rename"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => handleDeleteWorkbook(wb)}
                    className="p-1.5 text-[#737686] hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <Link
                  href={`/workbook/${wb.id}`}
                  className="px-3.5 py-1.5 rounded-lg bg-[#eaedff] hover:bg-[#dbe1ff] text-[#004ac6] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <span>Open Studio</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Table View */
        <div className="bg-white border border-[#e2e7ff] rounded-xl shadow-sm overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#f2f3ff] border-b border-[#e2e7ff] text-[#505f76] font-semibold">
              <tr>
                <th className="px-6 py-3.5">Workbook Name</th>
                <th className="px-6 py-3.5">Workspace</th>
                <th className="px-6 py-3.5">Version</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e7ff] text-[#131b2e]">
              {filteredWorkbooks.map(wb => (
                <tr key={wb.id} className="hover:bg-[#faf8ff] transition-colors">
                  <td className="px-6 py-3.5 font-bold flex items-center gap-2.5">
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                    <span>{wb.name}</span>
                  </td>
                  <td className="px-6 py-3.5 text-[#505f76]">
                    {wb.workspaces?.[0]?.name || "Unassigned"}
                  </td>
                  <td className="px-6 py-3.5 font-mono">
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold border border-blue-200">
                      v{wb.version || 1}
                    </span>
                  </td>
                  <td className="px-6 py-3.5 text-right space-x-2">
                    <Link
                      href={`/workbook/${wb.id}`}
                      className="inline-flex items-center gap-1 px-3 py-1 bg-[#eaedff] text-[#004ac6] rounded-md font-semibold text-xs hover:bg-[#dbe1ff] transition-colors"
                    >
                      <span>Open</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white border border-[#e2e7ff] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#131b2e]">Create New Spreadsheet Asset</h2>
              <button onClick={() => setShowCreateModal(false)} className="text-[#737686] hover:text-[#131b2e]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateWorkbook} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#505f76] mb-1">Workbook Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. FY2026 Headcount Projections"
                  value={newWbName}
                  onChange={e => setNewWbName(e.target.value)}
                  className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2 text-xs text-[#131b2e] focus:outline-none focus:border-[#004ac6]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#505f76] mb-1">Description (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Quarterly department budget sheet"
                  value={newWbDesc}
                  onChange={e => setNewWbDesc(e.target.value)}
                  className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2 text-xs text-[#131b2e] focus:outline-none focus:border-[#004ac6]"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 bg-[#f2f3ff] hover:bg-[#e2e7ff] text-[#505f76] py-2 rounded-lg text-xs font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="flex-1 bg-[#2563eb] hover:bg-[#1d4ed8] text-white py-2 rounded-lg text-xs font-semibold disabled:opacity-50 shadow-sm transition-all"
                >
                  {creating ? "Creating..." : "Create Workbook"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {renamingWb && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white border border-[#e2e7ff] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#131b2e]">Rename Workbook</h2>
              <button onClick={() => setRenamingWb(null)} className="text-[#737686] hover:text-[#131b2e]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleRenameWorkbook} className="space-y-4">
              <input
                type="text"
                required
                value={renameValue}
                onChange={e => setRenameValue(e.target.value)}
                className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2 text-xs text-[#131b2e] focus:outline-none focus:border-[#004ac6]"
              />
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setRenamingWb(null)}
                  className="flex-1 bg-[#f2f3ff] hover:bg-[#e2e7ff] text-[#505f76] py-2 rounded-lg text-xs font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-[#2563eb] hover:bg-[#1d4ed8] text-white py-2 rounded-lg text-xs font-semibold transition-all shadow-sm"
                >
                  Save Name
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Spreadsheet Modal */}
      {showImportModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white border border-[#e2e7ff] rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#e2e7ff] text-[#004ac6] flex items-center justify-center">
                  <Upload className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#131b2e]">Import Spreadsheet</h2>
                  <p className="text-[11px] text-[#505f76]">Supports .xlsx, .xls, .csv, .tsv, and Univer .json</p>
                </div>
              </div>
              <button onClick={() => setShowImportModal(false)} className="text-[#737686] hover:text-[#131b2e]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleImportSpreadsheet} className="space-y-4">
              {/* File Dropzone */}
              <div className="border-2 border-dashed border-[#c3c6d7] hover:border-[#004ac6] rounded-xl p-6 text-center cursor-pointer transition-colors bg-[#f8f9ff]">
                <input
                  type="file"
                  id="spreadsheet-file"
                  accept=".xlsx,.xls,.csv,.tsv,.json"
                  onChange={e => {
                    if (e.target.files && e.target.files[0]) {
                      setImportFile(e.target.files[0]);
                    }
                  }}
                  className="hidden"
                />
                <label htmlFor="spreadsheet-file" className="cursor-pointer block">
                  <FileSpreadsheet className="h-8 w-8 text-[#004ac6] mx-auto mb-2" />
                  {importFile ? (
                    <div>
                      <p className="text-xs font-bold text-[#131b2e]">{importFile.name}</p>
                      <p className="text-[11px] text-emerald-600 font-medium mt-0.5">
                        {(importFile.size / 1024).toFixed(1)} KB — Ready to import
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p className="text-xs font-semibold text-[#131b2e]">Click to select a spreadsheet file</p>
                      <p className="text-[11px] text-[#737686] mt-0.5">Preserves all cell styles, background colors, bold fonts, and formulas</p>
                    </div>
                  )}
                </label>
              </div>

              {/* Optional Workspace Assignment */}
              <div>
                <label className="block text-xs font-semibold text-[#505f76] mb-1">Assign to Workspace (Optional)</label>
                <select
                  value={importWsId}
                  onChange={e => setImportWsId(e.target.value)}
                  className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2 text-xs text-[#131b2e] focus:outline-none focus:border-[#004ac6]"
                >
                  <option value="">-- No initial workspace --</option>
                  {workspaces.map(ws => (
                    <option key={ws.id} value={ws.id}>🗂️ {ws.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowImportModal(false);
                    setImportFile(null);
                  }}
                  className="flex-1 bg-[#f2f3ff] hover:bg-[#e2e7ff] text-[#505f76] py-2 rounded-lg text-xs font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!importFile || importing}
                  className="flex-1 bg-[#2563eb] hover:bg-[#1d4ed8] text-white py-2 rounded-lg text-xs font-semibold disabled:opacity-50 transition-all shadow-sm flex items-center justify-center gap-1.5"
                >
                  {importing ? "Importing & Formatting..." : "Import File"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
