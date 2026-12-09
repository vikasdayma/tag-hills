"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  FolderOpen,
  Plus,
  Search,
  FileSpreadsheet,
  Users,
  Shield,
  Trash2,
  ExternalLink,
  ChevronRight,
  ArrowRight,
} from "lucide-react";

export default function WorkspacesPage() {
  const [workspaces, setWorkspaces] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");

  async function load() {
    try {
      const r = await fetch("/api/admin/workspaces");
      const d = await r.json();
      setWorkspaces(d.workspaces || []);
    } catch (e) {
      console.error("Failed to load workspaces:", e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function createWorkspace(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      await fetch("/api/admin/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim(), description: newDesc.trim() || undefined }),
      });
      setNewName("");
      setNewDesc("");
      load();
    } catch (e) {
      console.error(e);
    } finally {
      setCreating(false);
    }
  }

  async function deleteWorkspace(id: string, name: string) {
    if (!confirm(`Are you sure you want to delete workspace "${name}"?`)) return;
    await fetch(`/api/admin/workspaces/${id}`, { method: "DELETE" });
    load();
  }

  const filtered = workspaces.filter(ws =>
    ws.name.toLowerCase().includes(search.toLowerCase()) ||
    (ws.description && ws.description.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto animate-in fade-in duration-200">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <h1 className="text-2xl font-bold text-[#131b2e] tracking-tight">Workspaces</h1>
          <p className="text-xs text-[#505f76] mt-0.5">
            Organize spreadsheet data assets into secure, role-controlled departmental containers.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-[#737686] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search workspaces..."
              className="pl-9 pr-4 py-1.5 rounded-lg border border-[#c3c6d7] bg-white text-xs text-[#131b2e] placeholder-[#737686] focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 outline-none transition-all w-60"
            />
          </div>
        </div>
      </div>

      {/* Create Workspace Crystal Card */}
      <div className="crystal-card rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#f2f3ff] text-[#004ac6] flex items-center justify-center font-bold">
            <Plus className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#131b2e]">Create New Department Workspace</h2>
            <p className="text-[11px] text-[#505f76]">Instantiate a new secured partition for spreadsheets & access policies</p>
          </div>
        </div>

        <form onSubmit={createWorkspace} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6">
            <input
              value={newName}
              onChange={e => setNewName(e.target.value)}
              placeholder="Workspace name (e.g. Operations, Legal, Finance)"
              required
              className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2 text-xs text-[#131b2e] placeholder-[#737686] focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 outline-none transition-all"
            />
          </div>
          <div className="sm:col-span-4">
            <input
              value={newDesc}
              onChange={e => setNewDesc(e.target.value)}
              placeholder="Optional description / department purpose"
              className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2 text-xs text-[#131b2e] placeholder-[#737686] focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 outline-none transition-all"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={creating || !newName.trim()}
              className="w-full h-full bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-50 text-white px-4 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm shadow-blue-600/20 transition-all"
            >
              <Plus className="h-4 w-4" />
              <span>{creating ? "Creating..." : "Create"}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Workspaces Grid */}
      <div className="space-y-4">
        {loading ? (
          <div className="text-center py-16 text-[#737686] text-xs font-mono">
            Loading workspaces...
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-xl border border-dashed border-[#c3c6d7] p-8 shadow-sm">
            <FolderOpen className="h-8 w-8 text-[#737686] mx-auto mb-2" />
            <div className="text-sm font-semibold text-[#131b2e]">No workspaces match your query</div>
            <div className="text-xs text-[#505f76] mt-1">Create a new workspace above to begin partitioning spreadsheets.</div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map(ws => (
              <div
                key={ws.id}
                data-testid="workspace-card"
                data-workspace-id={ws.id}
                className="crystal-card rounded-xl p-5 flex flex-col justify-between group space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-[#f2f3ff] text-[#004ac6] flex items-center justify-center font-bold">
                        <FolderOpen className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="font-bold text-sm text-[#131b2e] tracking-tight group-hover:text-[#004ac6] transition-colors">
                          {ws.name}
                        </div>
                        <div className="text-[11px] text-[#505f76] line-clamp-1 mt-0.5">
                          {ws.description || "Department workspace container"}
                        </div>
                      </div>
                    </div>

                    <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {ws.status || "ACTIVE"}
                    </span>
                  </div>

                  {/* Resource Badges */}
                  <div className="flex items-center gap-3 pt-3 border-t border-[#e2e7ff] text-xs">
                    <span className="flex items-center gap-1.5 text-[#505f76] font-medium">
                      <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                      <span>{ws.workbooks?.length ?? 0} workbook(s)</span>
                    </span>
                    <span className="text-[#c3c6d7]">•</span>
                    <span className="flex items-center gap-1.5 text-[#505f76] font-medium">
                      <Shield className="h-3.5 w-3.5 text-purple-600" />
                      <span>{ws.memberships?.length ?? 0} role(s)</span>
                    </span>
                  </div>
                </div>

                {/* Footer Controls */}
                <div className="flex items-center justify-between pt-3 border-t border-[#e2e7ff]">
                  <button
                    onClick={() => deleteWorkspace(ws.id, ws.name)}
                    className="text-xs text-rose-500 hover:text-rose-700 px-2 py-1 transition-colors flex items-center gap-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>

                  <Link
                    href={`/admin/workspaces/${ws.id}`}
                    className="px-3 py-1.5 rounded-lg bg-[#eaedff] hover:bg-[#dbe1ff] text-[#004ac6] text-xs font-semibold flex items-center gap-1 transition-all"
                  >
                    <span>Manage →</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
