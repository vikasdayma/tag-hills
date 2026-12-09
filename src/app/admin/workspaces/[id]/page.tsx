"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useParams } from "next/navigation";
import {
  FolderOpen,
  FileSpreadsheet,
  Shield,
  Plus,
  ArrowLeft,
  Edit2,
  Trash2,
  ExternalLink,
  ChevronRight,
  CheckCircle2,
  X,
  Lock,
} from "lucide-react";

export default function WorkspaceDetailPage() {
  const params = useParams();
  const id = (params?.id || "") as string;
  const router = useRouter();

  const [workspace, setWorkspace] = useState<any>(null);
  const [allWorkbooks, setAllWorkbooks] = useState<any[]>([]);
  const [allRoles, setAllRoles] = useState<any[]>([]);
  const [selWorkbook, setSelWorkbook] = useState("");
  const [selRole, setSelRole] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);

  // Edit Workspace state
  const [isEditingWs, setIsEditingWs] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");

  // Create Workbook inside workspace
  const [showCreateWb, setShowCreateWb] = useState(false);
  const [newWbName, setNewWbName] = useState("");
  const [creatingWb, setCreatingWb] = useState(false);

  async function load() {
    if (!id) return;
    setLoading(true);
    try {
      const [wsRes, wbRes, roleRes] = await Promise.all([
        fetch(`/api/admin/workspaces/${id}`).then(r => r.json()),
        fetch(`/api/admin/workbooks`).then(r => r.json()),
        fetch(`/api/admin/roles`).then(r => r.json()),
      ]);
      if (wsRes.workspace) {
        setWorkspace(wsRes.workspace);
        setEditName(wsRes.workspace.name || "");
        setEditDesc(wsRes.workspace.description || "");
      }
      setAllWorkbooks(wbRes.workbooks || []);
      setAllRoles(roleRes.roles || []);
    } catch (e) {
      console.error("Failed to load workspace data:", e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [id]);

  async function handleSaveWorkspace() {
    if (!editName.trim()) return;
    try {
      const r = await fetch(`/api/admin/workspaces/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName.trim(), description: editDesc.trim() }),
      });
      if (r.ok) {
        setMsg("✅ Workspace updated successfully");
        setIsEditingWs(false);
        load();
      } else {
        const d = await r.json();
        setMsg("❌ " + (d.error || "Failed to update workspace"));
      }
    } catch (e: any) {
      setMsg("❌ " + (e.message || "Network error"));
    }
  }

  async function assignWorkbook() {
    if (!selWorkbook) return;
    try {
      const r = await fetch(`/api/admin/workspaces/${id}/workbooks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workbookId: selWorkbook }),
      });
      if (r.ok) {
        setMsg("✅ Workbook assigned to workspace");
        setSelWorkbook("");
        load();
      } else {
        const d = await r.json();
        setMsg("❌ " + (d.error || "Failed to assign workbook"));
      }
    } catch (e: any) {
      setMsg("❌ " + (e.message || "Network error"));
    }
  }

  async function handleCreateAndAssignWorkbook(e: React.FormEvent) {
    e.preventDefault();
    if (!newWbName.trim()) return;
    setCreatingWb(true);
    try {
      const createRes = await fetch("/api/admin/workbooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newWbName.trim(), description: `Created inside ${workspace.name}` }),
      });
      const createData = await createRes.json();
      if (!createRes.ok || !createData.workbook) {
        throw new Error(createData.error || "Failed to create workbook");
      }

      await fetch(`/api/admin/workspaces/${id}/workbooks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workbookId: createData.workbook.id }),
      });

      setMsg("✅ Created and assigned new workbook");
      setNewWbName("");
      setShowCreateWb(false);
      load();
    } catch (e: any) {
      setMsg("❌ " + (e.message || "Network error"));
    } finally {
      setCreatingWb(false);
    }
  }

  async function removeWorkbook(wbId: string) {
    if (!confirm("Remove this workbook from the workspace?")) return;
    try {
      const r = await fetch(`/api/admin/workspaces/${id}/workbooks/${wbId}`, { method: "DELETE" });
      if (r.ok) {
        setMsg("✅ Workbook unassigned from workspace");
        load();
      } else {
        const d = await r.json();
        setMsg("❌ " + (d.error || "Failed to remove workbook"));
      }
    } catch (e: any) {
      setMsg("❌ " + (e.message || "Network error"));
    }
  }

  async function grantRoleAccess() {
    if (!selRole) return;
    try {
      const r = await fetch(`/api/admin/workspaces/${id}/roles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleId: selRole }),
      });
      if (r.ok) {
        setMsg("✅ Role granted workspace access");
        setSelRole("");
        load();
      } else {
        const d = await r.json();
        setMsg("❌ " + (d.error || "Failed to grant role access"));
      }
    } catch (e: any) {
      setMsg("❌ " + (e.message || "Network error"));
    }
  }

  async function revokeRoleAccess(roleId: string) {
    if (!confirm("Revoke workspace access for this role?")) return;
    try {
      const r = await fetch(`/api/admin/workspaces/${id}/roles/${roleId}`, { method: "DELETE" });
      if (r.ok) {
        setMsg("✅ Role access revoked");
        load();
      } else {
        const d = await r.json();
        setMsg("❌ " + (d.error || "Failed to revoke role access"));
      }
    } catch (e: any) {
      setMsg("❌ " + (e.message || "Network error"));
    }
  }

  if (loading || !workspace) {
    return <div className="p-8 text-[#737686] text-xs font-mono">Loading workspace configuration details...</div>;
  }

  const assignedWorkbookIds = new Set(workspace.workbooks?.map((w: any) => w.workbook?.id).filter(Boolean) || []);
  const unassignedWorkbooks = allWorkbooks.filter(w => !assignedWorkbookIds.has(w.id));

  const assignedRoleIds = new Set(workspace.memberships?.map((m: any) => m.role?.id).filter(Boolean) || []);
  const unassignedRoles = allRoles.filter(r => !assignedRoleIds.has(r.id));

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto animate-in fade-in duration-200">
      {/* Top Header & Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-[#505f76] mb-1">
            <Link href="/admin/workspaces" className="hover:text-[#004ac6] transition-colors">Workspaces</Link>
            <ChevronRight className="h-3 w-3 text-[#737686]" />
            <span className="text-[#004ac6] font-semibold">{workspace.name}</span>
          </div>
          <h1 className="text-2xl font-bold text-[#131b2e] tracking-tight flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#f2f3ff] text-[#004ac6] flex items-center justify-center text-sm font-bold">
              <FolderOpen className="h-4.5 w-4.5" />
            </div>
            <span>{workspace.name}</span>
          </h1>
          <p className="text-xs text-[#505f76] mt-0.5">
            {workspace.description || "Manage assigned spreadsheets and role memberships for this workspace"}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setIsEditingWs(!isEditingWs)}
            className="px-3.5 py-2 rounded-lg bg-white hover:bg-[#f2f3ff] border border-[#c3c6d7] text-xs font-semibold text-[#131b2e] transition-all flex items-center gap-1.5 shadow-sm"
          >
            <Edit2 className="h-3.5 w-3.5" />
            <span>{isEditingWs ? "Cancel" : "Edit Workspace"}</span>
          </button>
          <Link
            href="/admin/workspaces"
            className="px-3.5 py-2 rounded-lg bg-white hover:bg-[#f2f3ff] border border-[#c3c6d7] text-xs font-semibold text-[#505f76] flex items-center gap-1.5 transition-colors shadow-sm"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </Link>
        </div>
      </div>

      {/* Inline Workspace Editor */}
      {isEditingWs && (
        <div className="crystal-card rounded-xl p-5 shadow-sm space-y-4 animate-in fade-in">
          <h2 className="text-sm font-bold text-[#131b2e]">Edit Workspace Metadata</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-mono text-[#505f76] uppercase mb-1.5">
                Workspace Name
              </label>
              <input
                type="text"
                value={editName}
                onChange={e => setEditName(e.target.value)}
                className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2 text-xs text-[#131b2e] focus:outline-none focus:border-[#004ac6]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-[#505f76] uppercase mb-1.5">
                Description
              </label>
              <input
                type="text"
                value={editDesc}
                onChange={e => setEditDesc(e.target.value)}
                className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2 text-xs text-[#131b2e] focus:outline-none focus:border-[#004ac6]"
              />
            </div>
          </div>
          <div className="flex items-center gap-3 pt-2">
            <button
              onClick={handleSaveWorkspace}
              className="bg-[#2563eb] hover:bg-[#1d4ed8] text-white px-5 py-2 rounded-lg text-xs font-semibold shadow-sm transition-colors"
            >
              Save Changes
            </button>
          </div>
        </div>
      )}

      {/* Global Status Message */}
      {msg && (
        <div className="p-3.5 rounded-lg text-xs bg-white border border-[#e2e7ff] flex items-center justify-between shadow-sm font-mono text-[#131b2e]">
          <span>{msg}</span>
          <button onClick={() => setMsg("")} className="text-[#737686] hover:text-[#131b2e]">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 1. ASSIGNED WORKBOOKS SECTION */}
      <div className="crystal-card rounded-xl p-5 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#e2e7ff]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#131b2e]">Assigned Workbooks ({workspace.workbooks?.length || 0})</h2>
              <p className="text-[11px] text-[#505f76]">Spreadsheets partitioned within this workspace container</p>
            </div>
          </div>

          <button
            onClick={() => setShowCreateWb(true)}
            className="px-3.5 py-1.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Workbook</span>
          </button>
        </div>

        {/* Workbooks Grid */}
        {workspace.workbooks?.length === 0 ? (
          <div className="text-center py-10 text-[#737686] text-xs font-mono bg-[#faf8ff] rounded-lg border border-dashed border-[#c3c6d7] p-6">
            No workbooks assigned yet. Create a new workbook or link an existing one below.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {workspace.workbooks.map((wwb: any) => (
              <div
                key={wwb.id}
                className="bg-[#faf8ff] border border-[#e2e7ff] hover:border-[#c3c6d7] rounded-xl p-4 flex items-center justify-between transition-colors shadow-sm group"
              >
                <div>
                  <div className="font-semibold text-[#131b2e] text-xs flex items-center gap-2">
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>{wwb.displayName || wwb.workbook?.name || "Untitled Workbook"}</span>
                  </div>
                  <div className="text-[10px] font-mono text-[#505f76] mt-1">
                    {wwb.workbook?.worksheets?.length || 1} sheet(s) · Synced to PostgreSQL
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href={`/workbook/${wwb.workbook?.id}`}
                    className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold flex items-center gap-1 transition-all"
                  >
                    <span>Open</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                  <button
                    onClick={() => removeWorkbook(wwb.workbook?.id)}
                    className="text-[#737686] hover:text-rose-600 text-xs px-2 py-1 transition-colors"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Assign Existing Workbook Form */}
        {unassignedWorkbooks.length > 0 && (
          <div className="pt-4 border-t border-[#e2e7ff] flex flex-col sm:flex-row items-center gap-3">
            <select
              value={selWorkbook}
              onChange={e => setSelWorkbook(e.target.value)}
              className="flex-1 w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2 text-xs text-[#131b2e] focus:outline-none focus:border-[#004ac6]"
            >
              <option value="">-- Assign Existing Workbook to Workspace --</option>
              {unassignedWorkbooks.map(wb => (
                <option key={wb.id} value={wb.id}>📑 {wb.name}</option>
              ))}
            </select>
            <button
              onClick={assignWorkbook}
              disabled={!selWorkbook}
              className="w-full sm:w-auto bg-[#eaedff] hover:bg-[#dbe1ff] text-[#004ac6] disabled:opacity-50 px-5 py-2 rounded-lg text-xs font-semibold border border-[#c3c6d7]/40 transition-colors"
            >
              Assign Workbook
            </button>
          </div>
        )}
      </div>

      {/* 2. AUTHORIZED ROLES & MEMBERSHIPS SECTION */}
      <div className="crystal-card rounded-xl p-5 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#e2e7ff]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center font-bold">
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#131b2e]">Authorized Roles ({workspace.memberships?.length || 0})</h2>
              <p className="text-[11px] text-[#505f76]">Security roles authorized to view or edit within this partition</p>
            </div>
          </div>
        </div>

        {/* Roles List */}
        {workspace.memberships?.length === 0 ? (
          <div className="text-center py-10 text-[#737686] text-xs font-mono bg-[#faf8ff] rounded-lg border border-dashed border-[#c3c6d7] p-6">
            No roles granted access yet. Select a role below to authorize workspace membership.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {workspace.memberships.map((m: any) => (
              <div
                key={m.id}
                className="bg-[#faf8ff] border border-[#e2e7ff] hover:border-[#c3c6d7] rounded-xl p-4 flex flex-col justify-between transition-colors shadow-sm"
              >
                <div>
                  <div className="font-bold text-[#131b2e] text-xs mb-1 flex items-center gap-2">
                    <Shield className="h-3.5 w-3.5 text-purple-600" />
                    <span>{m.role?.name}</span>
                  </div>
                  <div className="text-[11px] text-[#505f76] line-clamp-2">
                    {m.role?.description || "No description provided."}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#e2e7ff] flex items-center justify-between">
                  <Link
                    href={`/admin/roles/${m.role?.id}`}
                    className="text-xs text-purple-700 hover:text-purple-900 font-semibold flex items-center gap-1"
                  >
                    <span>Configure Access</span>
                    <ChevronRight className="h-3 w-3" />
                  </Link>
                  <button
                    onClick={() => revokeRoleAccess(m.role?.id)}
                    className="text-xs text-[#737686] hover:text-rose-600 transition-colors"
                  >
                    Revoke
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Grant Role Access Form */}
        {unassignedRoles.length > 0 && (
          <div className="pt-4 border-t border-[#e2e7ff] flex flex-col sm:flex-row items-center gap-3">
            <select
              value={selRole}
              onChange={e => setSelRole(e.target.value)}
              className="flex-1 w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2 text-xs text-[#131b2e] focus:outline-none focus:border-[#004ac6]"
            >
              <option value="">-- Grant Access to Role --</option>
              {unassignedRoles.map(r => (
                <option key={r.id} value={r.id}>🎭 {r.name}</option>
              ))}
            </select>
            <button
              onClick={grantRoleAccess}
              disabled={!selRole}
              className="w-full sm:w-auto bg-[#eaedff] hover:bg-[#dbe1ff] text-[#004ac6] disabled:opacity-50 px-5 py-2 rounded-lg text-xs font-semibold border border-[#c3c6d7]/40 transition-colors"
            >
              Grant Access
            </button>
          </div>
        )}
      </div>

      {/* Create Workbook Modal */}
      {showCreateWb && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white border border-[#e2e7ff] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#131b2e]">Create Workbook in {workspace.name}</h2>
              <button onClick={() => setShowCreateWb(false)} className="text-[#737686] hover:text-[#131b2e]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateAndAssignWorkbook} className="space-y-4">
              <input
                type="text"
                required
                placeholder="e.g. Q3 Sales Forecast"
                value={newWbName}
                onChange={e => setNewWbName(e.target.value)}
                className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2 text-xs text-[#131b2e] focus:outline-none focus:border-[#004ac6]"
              />
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateWb(false)}
                  className="flex-1 bg-[#f2f3ff] hover:bg-[#e2e7ff] text-[#505f76] py-2 rounded-lg text-xs font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingWb}
                  className="flex-1 bg-[#2563eb] hover:bg-[#1d4ed8] text-white py-2 rounded-lg text-xs font-semibold disabled:opacity-50 shadow-sm transition-all"
                >
                  {creatingWb ? "Creating..." : "Create & Assign"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
