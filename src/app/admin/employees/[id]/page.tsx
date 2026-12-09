"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useParams } from "next/navigation";
import {
  Users,
  Shield,
  Key,
  Copy,
  Check,
  Plus,
  Trash2,
  Lock,
  RefreshCw,
  FolderOpen,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  ArrowRight,
  ChevronRight,
  UserCheck,
  UserX,
  Eye,
  EyeOff,
} from "lucide-react";

export default function EmployeeDetailPage() {
  const params = useParams();
  const id = (params?.id || "") as string;
  const router = useRouter();

  const [employee, setEmployee] = useState<any>(null);
  const [allRoles, setAllRoles] = useState<any[]>([]);
  const [effectiveAccess, setEffectiveAccess] = useState<any[]>([]);
  const [tab, setTab] = useState<"info" | "access" | "spreadsheets">("info");
  const [selRole, setSelRole] = useState("");
  const [msg, setMsg] = useState("");
  const [resetPw, setResetPw] = useState("");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);

  // Direct Workspace Spreadsheet Assignments State
  const [workspaceAssignments, setWorkspaceAssignments] = useState<any[]>([]);
  const [assignmentDrafts, setAssignmentDrafts] = useState<
    Record<string, { isRestricted: boolean; selectedWbIds: string[]; sheetAssignments: Record<string, string[]> }>
  >({});
  const [savingAssignmentWsId, setSavingAssignmentWsId] = useState<string | null>(null);

  // Password Modal State
  const [isPwModalOpen, setIsPwModalOpen] = useState(false);
  const [customPw, setCustomPw] = useState("");
  const [pwMode, setPwMode] = useState<"auto" | "custom">("auto");
  const [pwSaving, setPwSaving] = useState(false);

  async function load() {
    if (!id) return;
    setLoading(true);
    try {
      const [empRes, rolesRes, accessRes, wbAssignRes] = await Promise.all([
        fetch(`/api/admin/employees/${id}`).then(r => r.json()),
        fetch(`/api/admin/roles`).then(r => r.json()),
        fetch(`/api/admin/employees/${id}/effective-access`).then(r => r.json()),
        fetch(`/api/admin/employees/${id}/workbooks`).then(r => r.json()),
      ]);
      setEmployee(empRes.employee || null);
      setAllRoles(rolesRes.roles || []);
      setEffectiveAccess(accessRes.workspaces || []);
      const wsList = wbAssignRes.workspaces || [];
      setWorkspaceAssignments(wsList);

      const drafts: Record<string, { isRestricted: boolean; selectedWbIds: string[]; sheetAssignments: Record<string, string[]> }> = {};
      for (const ws of wsList) {
        const sheetMap: Record<string, string[]> = {};
        for (const wb of ws.workbooks || []) {
          sheetMap[wb.id] = Array.isArray(wb.allowedWorksheetIds) ? [...wb.allowedWorksheetIds] : [];
        }
        drafts[ws.id] = {
          isRestricted: ws.isRestricted,
          selectedWbIds: [...ws.assignedWorkbookIds],
          sheetAssignments: sheetMap,
        };
      }
      setAssignmentDrafts(drafts);
    } catch (e) {
      console.error("Failed to load employee data:", e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [id]);

  const assignedRoleIds = new Set(employee?.roles?.map((r: any) => r.id) || []);
  const unassignedRoles = allRoles.filter(r => !assignedRoleIds.has(r.id));

  async function assignRole() {
    if (!selRole) return;
    try {
      const r = await fetch(`/api/admin/employees/${id}/roles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleId: selRole }),
      });
      if (r.ok) {
        setMsg("✅ Role assigned successfully");
        setSelRole("");
        load();
      } else {
        const d = await r.json();
        setMsg("❌ " + (d.error || "Failed to assign role"));
      }
    } catch (e: any) {
      setMsg("❌ " + (e.message || "Network error"));
    }
  }

  async function revokeRole(roleId: string) {
    if (!confirm("Are you sure you want to revoke this role from the employee?")) return;
    try {
      const r = await fetch(`/api/admin/employees/${id}/roles/${roleId}`, { method: "DELETE" });
      if (r.ok) {
        setMsg("✅ Role revoked");
        load();
      } else {
        const d = await r.json();
        setMsg("❌ " + (d.error || "Failed to revoke role"));
      }
    } catch (e: any) {
      setMsg("❌ " + (e.message || "Network error"));
    }
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPwSaving(true);
    try {
      const body = pwMode === "custom" && customPw.trim() ? { customPassword: customPw.trim() } : {};
      const r = await fetch(`/api/admin/employees/${id}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await r.json();
      if (r.ok) {
        setResetPw(d.tempPassword);
        setMsg("✅ Password updated successfully");
        setIsPwModalOpen(false);
        setCustomPw("");
        load();
      } else {
        setMsg("❌ " + (d.error || "Password update failed"));
      }
    } catch (e: any) {
      setMsg("❌ " + (e.message || "Network error"));
    } finally {
      setPwSaving(false);
    }
  }

  async function toggleStatus() {
    const newStatus = employee?.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    try {
      const r = await fetch(`/api/admin/employees/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (r.ok) {
        setMsg(`✅ Employee status updated to ${newStatus}`);
        load();
      } else {
        const d = await r.json();
        setMsg("❌ " + (d.error || "Failed to update status"));
      }
    } catch (e: any) {
      setMsg("❌ " + (e.message || "Network error"));
    }
  }

  function toggleWorkbookSelection(workspaceId: string, workbookId: string) {
    setAssignmentDrafts(prev => {
      const current = prev[workspaceId] || { isRestricted: false, selectedWbIds: [], sheetAssignments: {} };
      const exists = current.selectedWbIds.includes(workbookId);
      const nextIds = exists
        ? current.selectedWbIds.filter(id => id !== workbookId)
        : [...current.selectedWbIds, workbookId];
      return {
        ...prev,
        [workspaceId]: {
          ...current,
          selectedWbIds: nextIds,
        },
      };
    });
  }

  function selectAllWorkbooks(workspaceId: string, allWorkbookIds: string[]) {
    setAssignmentDrafts(prev => {
      const current = prev[workspaceId] || { isRestricted: false, selectedWbIds: [], sheetAssignments: {} };
      return {
        ...prev,
        [workspaceId]: {
          ...current,
          selectedWbIds: [...allWorkbookIds],
        },
      };
    });
  }

  function deselectAllWorkbooks(workspaceId: string) {
    setAssignmentDrafts(prev => {
      const current = prev[workspaceId] || { isRestricted: false, selectedWbIds: [], sheetAssignments: {} };
      return {
        ...prev,
        [workspaceId]: {
          ...current,
          selectedWbIds: [],
        },
      };
    });
  }

  function isSheetAllowed(workspaceId: string, workbookId: string, sheet: { id: string; sheetId: string }): boolean {
    const draft = assignmentDrafts[workspaceId];
    if (!draft) return true;
    const allowed = draft.sheetAssignments?.[workbookId];
    if (!allowed || allowed.length === 0) return true;
    return allowed.includes(sheet.id) || allowed.includes(sheet.sheetId);
  }

  function toggleSheetSelection(
    workspaceId: string,
    workbookId: string,
    sheet: { id: string; sheetId: string },
    allSheets: Array<{ id: string; sheetId: string }>
  ) {
    setAssignmentDrafts(prev => {
      const current = prev[workspaceId] || { isRestricted: false, selectedWbIds: [], sheetAssignments: {} };
      const currentSheetMap = { ...(current.sheetAssignments || {}) };
      let currentAllowed = currentSheetMap[workbookId] ? [...currentSheetMap[workbookId]] : [];

      if (currentAllowed.length === 0) {
        currentAllowed = allSheets.map(s => s.id);
      }

      const isIncluded = currentAllowed.includes(sheet.id) || currentAllowed.includes(sheet.sheetId);
      let nextAllowed: string[];

      if (isIncluded) {
        nextAllowed = currentAllowed.filter(id => id !== sheet.id && id !== sheet.sheetId);
      } else {
        nextAllowed = [...currentAllowed, sheet.id];
      }

      if (nextAllowed.length >= allSheets.length) {
        nextAllowed = [];
      }

      currentSheetMap[workbookId] = nextAllowed;
      return {
        ...prev,
        [workspaceId]: {
          ...current,
          sheetAssignments: currentSheetMap,
        },
      };
    });
  }

  function setAllSheetsAllowed(workspaceId: string, workbookId: string) {
    setAssignmentDrafts(prev => {
      const current = prev[workspaceId] || { isRestricted: false, selectedWbIds: [], sheetAssignments: {} };
      const currentSheetMap = { ...(current.sheetAssignments || {}) };
      currentSheetMap[workbookId] = [];
      return {
        ...prev,
        [workspaceId]: {
          ...current,
          sheetAssignments: currentSheetMap,
        },
      };
    });
  }

  function setWorkspaceRestrictionMode(workspaceId: string, isRestricted: boolean) {
    setAssignmentDrafts(prev => {
      const current = prev[workspaceId] || { isRestricted: false, selectedWbIds: [], sheetAssignments: {} };
      return {
        ...prev,
        [workspaceId]: {
          ...current,
          isRestricted,
        },
      };
    });
  }

  async function handleSaveWorkbookAssignment(workspaceId: string) {
    const draft = assignmentDrafts[workspaceId];
    if (!draft) return;
    setSavingAssignmentWsId(workspaceId);
    try {
      const assignments = draft.isRestricted
        ? draft.selectedWbIds.map(wbId => ({
            workbookId: wbId,
            allowedWorksheetIds: draft.sheetAssignments?.[wbId] || [],
          }))
        : [];
      const res = await fetch(`/api/admin/employees/${id}/workbooks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, assignments }),
      });
      const data = await res.json();
      if (res.ok) {
        setMsg("✅ Spreadsheet and worksheet assignments updated successfully!");
        load();
      } else {
        setMsg("❌ " + (data.error || "Failed to update assignments"));
      }
    } catch (e: any) {
      setMsg("❌ " + (e.message || "Network error"));
    } finally {
      setSavingAssignmentWsId(null);
    }
  }

  function copyPassword(pw: string) {
    navigator.clipboard.writeText(pw);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (loading && !employee) {
    return (
      <div className="p-12 text-center text-xs font-mono text-[#505f76] animate-pulse">
        Loading employee profile & security matrix...
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="p-8 max-w-xl mx-auto text-center space-y-4">
        <AlertCircle className="h-12 w-12 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-[#131b2e]">Employee Not Found</h2>
        <p className="text-xs text-[#505f76]">The requested employee record does not exist or was deleted.</p>
        <Link href="/admin/employees" className="inline-block bg-[#004ac6] text-white px-4 py-2 rounded-lg text-xs font-semibold">
          Return to Employee Directory
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto animate-in fade-in duration-200">
      
      {/* Top Breadcrumbs & Employee Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[#e2e7ff]">
        <div>
          <div className="text-xs text-[#505f76] mb-1 flex items-center gap-1.5">
            <Link href="/admin/employees" className="hover:text-[#004ac6] font-medium transition-colors">
              Employees
            </Link>
            <span>/</span>
            <span className="text-[#131b2e] font-semibold">{employee.name}</span>
          </div>
          
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-[#131b2e] tracking-tight">
              {employee.name}
            </h1>
            <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-[#eaedff] text-[#004ac6] border border-[#c3c6d7]/50">
              @{employee.username}
            </span>
            {employee.employeeId && (
              <span className="text-xs font-mono text-[#505f76] bg-[#faf8ff] px-2 py-0.5 rounded border border-[#e2e7ff]">
                ID: {employee.employeeId}
              </span>
            )}
            <span
              className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border uppercase ${
                employee.status === "ACTIVE"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-rose-50 text-rose-700 border-rose-200"
              }`}
            >
              {employee.status}
            </span>
          </div>
        </div>

        {/* Header Action Buttons */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsPwModalOpen(true)}
            className="px-3.5 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all active:scale-[0.98]"
          >
            <Key className="h-4 w-4 text-amber-700" />
            <span>Reset Password</span>
          </button>

          <button
            type="button"
            onClick={toggleStatus}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-all active:scale-[0.98] ${
              employee.status === "ACTIVE"
                ? "bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-300"
                : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-300"
            }`}
          >
            {employee.status === "ACTIVE" ? (
              <>
                <UserX className="h-4 w-4" />
                <span>Deactivate Account</span>
              </>
            ) : (
              <>
                <UserCheck className="h-4 w-4" />
                <span>Activate Account</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Global Status Banner */}
      {msg && (
        <div
          className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 border ${
            msg.startsWith("✅")
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {msg.startsWith("✅") ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          )}
          <span>{msg}</span>
        </div>
      )}

      {/* Temporary Password Highlight Box (Visible After Generation) */}
      {resetPw && (
        <div className="crystal-card rounded-xl p-5 border-2 border-emerald-400 bg-emerald-50/60 shadow-sm space-y-2 animate-in fade-in">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Key className="h-5 w-5 text-emerald-700" />
              <h2 className="text-sm font-bold text-emerald-950">Temporary Password Generated</h2>
            </div>
            <span className="text-[11px] font-mono font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300">
              Active Temporary Credential
            </span>
          </div>

          <p className="text-xs text-emerald-800">
            Share this credential securely with <strong>{employee.name}</strong>. They can sign in immediately at <code>/login</code>.
          </p>

          <div className="flex items-center gap-3 pt-1">
            <div className="flex-1 bg-white border border-emerald-300 rounded-lg px-4 py-2.5 font-mono text-sm font-bold text-[#131b2e] tracking-wide select-all shadow-inner">
              {resetPw}
            </div>
            <button
              type="button"
              onClick={() => copyPassword(resetPw)}
              className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? "Copied!" : "Copy Password"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="border-b border-[#e2e7ff]">
        <div className="flex gap-8">
          <button
            onClick={() => setTab("info")}
            className={`py-3 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors ${
              tab === "info"
                ? "border-[#004ac6] text-[#004ac6]"
                : "border-transparent text-[#505f76] hover:text-[#131b2e]"
            }`}
          >
            <Shield className="h-4 w-4" />
            <span>Roles & Account Information</span>
          </button>

          <button
            onClick={() => setTab("access")}
            className={`py-3 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors ${
              tab === "access"
                ? "border-[#004ac6] text-[#004ac6]"
                : "border-transparent text-[#505f76] hover:text-[#131b2e]"
            }`}
          >
            <FolderOpen className="h-4 w-4" />
            <span>Effective Workspace & Sheet Access</span>
          </button>

          <button
            onClick={() => setTab("spreadsheets")}
            className={`py-3 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors ${
              tab === "spreadsheets"
                ? "border-[#004ac6] text-[#004ac6]"
                : "border-transparent text-[#505f76] hover:text-[#131b2e]"
            }`}
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Workspace Spreadsheet Assignments</span>
          </button>
        </div>
      </div>

      {/* Tab 1: Roles & Account Details */}
      {tab === "info" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          
          {/* Left Panel: Assigned Roles (Crystal Light Card) */}
          <div className="crystal-card rounded-xl p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-[#e2e7ff] pb-3.5">
              <div>
                <h2 className="text-sm font-bold text-[#131b2e] flex items-center gap-2">
                  <Shield className="h-4 w-4 text-[#004ac6]" />
                  <span>Assigned Roles ({employee.roles?.length || 0})</span>
                </h2>
                <p className="text-[11px] text-[#505f76]">Fine-grained authorization scopes attached to this employee</p>
              </div>
            </div>

            {/* List of Roles */}
            <div className="space-y-2.5">
              {(!employee.roles || employee.roles.length === 0) ? (
                <div className="p-6 text-center bg-[#faf8ff] rounded-xl border border-dashed border-[#c3c6d7] text-xs text-[#505f76]">
                  No security roles assigned. Use the dropdown below to assign a departmental role.
                </div>
              ) : (
                employee.roles.map((role: any) => (
                  <div
                    key={role.id}
                    className="p-3.5 rounded-lg bg-[#faf8ff] hover:bg-[#f2f3ff] border border-[#e2e7ff] flex items-center justify-between gap-3 transition-colors"
                  >
                    <div>
                      <div className="text-xs font-bold text-[#131b2e]">{role.name}</div>
                      <div className="text-[11px] text-[#505f76] mt-0.5 line-clamp-1">
                        {role.description || "Authorized operational role"}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        href={`/admin/roles/${role.id}`}
                        className="px-2.5 py-1 rounded bg-white hover:bg-[#eaedff] text-[#004ac6] border border-[#c3c6d7]/50 text-[11px] font-semibold transition-colors flex items-center gap-1 shadow-xs"
                      >
                        <span>Configure Permissions</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>

                      <button
                        type="button"
                        onClick={() => revokeRole(role.id)}
                        className="px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold transition-colors"
                      >
                        Revoke
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Add Role Action */}
            <div className="pt-3 border-t border-[#e2e7ff]">
              <label className="block text-[11px] font-mono text-[#505f76] uppercase tracking-wider mb-2 font-semibold">
                Assign Additional Role:
              </label>
              <div className="flex gap-2">
                <select
                  value={selRole}
                  onChange={e => setSelRole(e.target.value)}
                  className="flex-1 bg-white border border-[#c3c6d7] rounded-lg px-3 py-2 text-xs text-[#131b2e] focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15"
                >
                  <option value="">Select a role to assign...</option>
                  {unassignedRoles.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={assignRole}
                  disabled={!selRole}
                  className="px-4 py-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-50 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Assign Role</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Panel: Account & Credentials Details (Crystal Light Card) */}
          <div className="crystal-card rounded-xl p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-[#e2e7ff] pb-3.5">
              <div>
                <h2 className="text-sm font-bold text-[#131b2e] flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#004ac6]" />
                  <span>Account Details</span>
                </h2>
                <p className="text-[11px] text-[#505f76]">Enterprise directory credentials and session parameters</p>
              </div>
              <button
                type="button"
                onClick={() => setIsPwModalOpen(true)}
                className="text-xs font-semibold text-[#004ac6] hover:underline flex items-center gap-1"
              >
                <Key className="h-3.5 w-3.5" />
                <span>Change Password</span>
              </button>
            </div>

            {/* Account Metadata List */}
            <div className="divide-y divide-[#e2e7ff] text-xs">
              <div className="py-2.5 flex justify-between items-center">
                <span className="text-[#505f76] font-medium">Full Name</span>
                <span className="text-[#131b2e] font-bold">{employee.name}</span>
              </div>

              <div className="py-2.5 flex justify-between items-center">
                <span className="text-[#505f76] font-medium">Login ID (Username)</span>
                <span className="font-mono text-[#004ac6] font-bold bg-[#eaedff] px-2 py-0.5 rounded">
                  {employee.username}
                </span>
              </div>

              {employee.employeeId && (
                <div className="py-2.5 flex justify-between items-center">
                  <span className="text-[#505f76] font-medium">Employee ID</span>
                  <span className="font-mono text-[#131b2e] font-semibold">{employee.employeeId}</span>
                </div>
              )}

              <div className="py-2.5 flex justify-between items-center">
                <span className="text-[#505f76] font-medium">Account Status</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                    employee.status === "ACTIVE"
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-rose-50 text-rose-700 border border-rose-200"
                  }`}
                >
                  {employee.status}
                </span>
              </div>

              <div className="py-2.5 flex justify-between items-center">
                <span className="text-[#505f76] font-medium">Password Change Required</span>
                <span className="font-medium text-[#131b2e]">
                  {employee.mustChangePassword ? "Yes (On Next Login)" : "No"}
                </span>
              </div>

              <div className="py-2.5 flex justify-between items-center">
                <span className="text-[#505f76] font-medium">Last Login Time</span>
                <span className="font-mono text-[#505f76] text-[11px]">
                  {employee.lastLoginAt ? new Date(employee.lastLoginAt).toLocaleString() : "Never logged in"}
                </span>
              </div>

              <div className="py-2.5 flex justify-between items-center">
                <span className="text-[#505f76] font-medium">Account Created</span>
                <span className="font-mono text-[#505f76] text-[11px]">
                  {new Date(employee.createdAt).toLocaleString()}
                </span>
              </div>
            </div>

            {/* Quick Password Generation Tile */}
            <div className="p-3.5 rounded-lg bg-[#faf8ff] border border-[#e2e7ff] flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-[#131b2e]">Password Management</div>
                <div className="text-[11px] text-[#505f76]">Set new credentials or generate secure access token</div>
              </div>
              <button
                type="button"
                onClick={() => setIsPwModalOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#eaedff] border border-[#c3c6d7] text-xs font-bold text-[#004ac6] transition-colors shadow-xs"
              >
                Manage Password
              </button>
            </div>
          </div>

        </div>
      )}

      {/* Tab 2: Effective Workspace & Sheet Access */}
      {tab === "access" && (
        <div className="space-y-4">
          <div className="pb-2">
            <h2 className="text-sm font-bold text-[#131b2e]">
              Calculated Effective Workspace Permissions
            </h2>
            <p className="text-xs text-[#505f76]">
              Real-time merged permissions across all assigned roles. In case of conflicting policies, the most restrictive rule (HIDDEN &gt; VIEW &gt; EDIT) is strictly enforced.
            </p>
          </div>

          {effectiveAccess.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-xl border border-dashed border-[#c3c6d7] shadow-sm">
              <FolderOpen className="h-8 w-8 text-[#737686] mx-auto mb-2" />
              <div className="text-sm font-bold text-[#131b2e]">No Accessible Workspaces</div>
              <div className="text-xs text-[#505f76] mt-1">
                Assign roles that are mapped to department workspaces to grant spreadsheet access.
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {effectiveAccess.map((wa: any, i: number) => (
                <div
                  key={i}
                  className="crystal-card rounded-xl p-5 shadow-sm space-y-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#f2f3ff] text-[#004ac6] flex items-center justify-center font-bold">
                      <FolderOpen className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="font-bold text-sm text-[#131b2e]">{wa.workspaceName}</div>
                      <div className="text-xs text-[#505f76] font-mono">Workbook: {wa.workbookName}</div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#e2e7ff] space-y-2">
                    <div className="text-[11px] font-mono font-semibold text-[#505f76] uppercase tracking-wider">
                      Authorized Worksheets:
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {wa.worksheetAccess?.map((sh: any) => (
                        <span
                          key={sh.worksheetId || sh.sheetId}
                          className="px-2.5 py-1 rounded-md bg-[#faf8ff] text-[#131b2e] border border-[#e2e7ff] text-xs font-semibold flex items-center gap-1.5 shadow-xs"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                          <span>{sh.name}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Direct Workspace Spreadsheet Assignments */}
      {tab === "spreadsheets" && (
        <div className="space-y-6">
          <div className="bg-white border border-[#e2e7ff] rounded-2xl p-6 shadow-sm">
            <h2 className="text-base font-bold text-[#131b2e] flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-[#004ac6]" />
              <span>Direct Spreadsheet (Workbook) Access Control</span>
            </h2>
            <p className="text-xs text-[#5c647a] mt-1">
              Select which individual spreadsheets within each assigned workspace this employee can see and work on.
              By default, employees have access to all spreadsheets in their workspaces.
            </p>
          </div>

          {workspaceAssignments.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-dashed border-[#c3c6d7] text-xs text-[#505f76] space-y-2">
              <FolderOpen className="h-8 w-8 mx-auto text-[#757b90]" />
              <p className="font-bold text-sm text-[#131b2e]">No Workspace Memberships Found</p>
              <p className="max-w-md mx-auto">
                This employee has no active workspace memberships through their assigned roles. Assign a role in the &quot;Roles &amp; Account Information&quot; tab first.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {workspaceAssignments.map(ws => {
                const draft = assignmentDrafts[ws.id] || { isRestricted: false, selectedWbIds: [] };
                const isSaving = savingAssignmentWsId === ws.id;

                return (
                  <div key={ws.id} className="bg-white border border-[#e2e7ff] rounded-2xl overflow-hidden shadow-sm">
                    <div className="p-5 bg-[#f8f9ff] border-b border-[#e2e7ff] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-base font-bold text-[#131b2e]">🗂️ {ws.name}</span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            draft.isRestricted
                              ? "bg-amber-100 text-amber-800 border border-amber-300"
                              : "bg-emerald-100 text-emerald-800 border border-emerald-300"
                          }`}>
                            {draft.isRestricted
                              ? `Restricted: ${draft.selectedWbIds.length} of ${ws.workbooks.length} Spreadsheets`
                              : "Full Workspace Access (All Spreadsheets)"}
                          </span>
                        </div>
                        {ws.description && <p className="text-xs text-[#505f76] mt-0.5">{ws.description}</p>}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSaveWorkbookAssignment(ws.id)}
                        disabled={isSaving}
                        className="px-4 py-2 bg-[#0052cc] hover:bg-[#0043a8] disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 self-start sm:self-auto"
                      >
                        <span>💾</span>
                        <span>{isSaving ? "Saving..." : "Save Assignments"}</span>
                      </button>
                    </div>

                    <div className="p-6 space-y-5">
                      {/* Mode Choice */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label
                          onClick={() => setWorkspaceRestrictionMode(ws.id, false)}
                          className={`p-4 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                            !draft.isRestricted
                              ? "bg-emerald-50/50 border-emerald-400 ring-1 ring-emerald-400"
                              : "bg-slate-50/50 border-[#e2e7ff] hover:bg-slate-100/50"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`ws-mode-${ws.id}`}
                            checked={!draft.isRestricted}
                            onChange={() => setWorkspaceRestrictionMode(ws.id, false)}
                            className="mt-0.5 text-emerald-600 focus:ring-emerald-500"
                          />
                          <div>
                            <div className="font-bold text-xs text-[#131b2e]">All Spreadsheets (Default)</div>
                            <p className="text-[11px] text-[#505f76] mt-0.5">
                              Employee can view and access all spreadsheets in this workspace governed by their role.
                            </p>
                          </div>
                        </label>

                        <label
                          onClick={() => setWorkspaceRestrictionMode(ws.id, true)}
                          className={`p-4 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                            draft.isRestricted
                              ? "bg-amber-50/50 border-amber-400 ring-1 ring-amber-400"
                              : "bg-slate-50/50 border-[#e2e7ff] hover:bg-slate-100/50"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`ws-mode-${ws.id}`}
                            checked={draft.isRestricted}
                            onChange={() => setWorkspaceRestrictionMode(ws.id, true)}
                            className="mt-0.5 text-amber-600 focus:ring-amber-500"
                          />
                          <div>
                            <div className="font-bold text-xs text-[#131b2e]">Assign Specific Spreadsheets</div>
                            <p className="text-[11px] text-[#505f76] mt-0.5">
                              Restrict employee to only the specific workbooks checked below.
                            </p>
                          </div>
                        </label>
                      </div>

                      {/* Workbooks Checkbox List */}
                      {ws.workbooks.length === 0 ? (
                        <div className="p-4 bg-slate-50 rounded-xl text-center text-xs text-[#757b90]">
                          No spreadsheets currently in this workspace.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <div className="text-xs font-bold uppercase tracking-wider text-[#5c647a]">
                              Spreadsheets in {ws.name} ({ws.workbooks.length}):
                            </div>
                            {draft.isRestricted && ws.workbooks.length > 0 && (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => selectAllWorkbooks(ws.id, ws.workbooks.map((w: any) => w.id))}
                                  className="text-[11px] text-blue-600 hover:text-blue-800 font-medium hover:underline"
                                >
                                  Select All
                                </button>
                                <span className="text-slate-300">|</span>
                                <button
                                  type="button"
                                  onClick={() => deselectAllWorkbooks(ws.id)}
                                  className="text-[11px] text-slate-500 hover:text-slate-700 font-medium hover:underline"
                                >
                                  Deselect All
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                            {ws.workbooks.map((wb: any) => {
                              const isWbChecked = !draft.isRestricted || draft.selectedWbIds.includes(wb.id);
                              const sheets = wb.worksheets || [];
                              const hasMultipleSheets = sheets.length > 1;
                              const allowedCount = hasMultipleSheets
                                ? (draft.sheetAssignments?.[wb.id]?.length || 0) === 0
                                  ? sheets.length
                                  : draft.sheetAssignments[wb.id].filter((id: string) =>
                                      sheets.some((s: any) => s.id === id || s.sheetId === id)
                                    ).length
                                : sheets.length;

                              return (
                                <div
                                  key={wb.id}
                                  className={`p-3.5 rounded-xl border transition-all flex flex-col justify-between ${
                                    draft.isRestricted
                                      ? isWbChecked
                                        ? "bg-blue-50/50 border-blue-300 ring-1 ring-blue-300"
                                        : "bg-white border-[#e2e7ff] hover:bg-slate-50 opacity-60"
                                      : "bg-slate-50/70 border-[#e2e7ff]"
                                  }`}
                                >
                                  <div>
                                    {/* Workbook Checkbox & Title */}
                                    <label className="flex items-start gap-3 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        disabled={!draft.isRestricted}
                                        checked={isWbChecked}
                                        onChange={() => toggleWorkbookSelection(ws.id, wb.id)}
                                        className="mt-0.5 rounded text-[#0052cc] focus:ring-[#0052cc]"
                                      />
                                      <div className="min-w-0 flex-1">
                                        <div className="font-bold text-xs text-[#131b2e] truncate flex items-center gap-1.5">
                                          <span>📄</span>
                                          <span className="truncate" title={wb.name}>{wb.name}</span>
                                        </div>
                                        <div className="text-[10px] text-[#757b90] font-mono mt-0.5">
                                          ID: {wb.unitId || wb.id.slice(0, 8)}
                                        </div>
                                      </div>
                                    </label>

                                    {/* Worksheets Level Granular Control */}
                                    {hasMultipleSheets && (
                                      <div className="mt-3 pt-2.5 border-t border-slate-200/80 space-y-1.5">
                                        <div className="flex items-center justify-between text-[10px]">
                                          <span className="font-semibold text-slate-700 flex items-center gap-1">
                                            <span>📑</span> Worksheets ({sheets.length}):
                                          </span>
                                          {(!draft.sheetAssignments?.[wb.id] || draft.sheetAssignments[wb.id].length === 0) ? (
                                            <span className="text-emerald-700 font-medium bg-emerald-100/80 px-1.5 py-0.2 rounded text-[9px]">
                                              All Sheets
                                            </span>
                                          ) : (
                                            <button
                                              type="button"
                                              disabled={!draft.isRestricted || !isWbChecked}
                                              onClick={() => setAllSheetsAllowed(ws.id, wb.id)}
                                              className="text-[10px] text-blue-600 hover:text-blue-800 font-medium underline"
                                            >
                                              Allow All
                                            </button>
                                          )}
                                        </div>

                                        <div className="space-y-1 bg-white/80 p-1.5 rounded-lg border border-slate-200/60">
                                          {sheets.map((sh: any) => {
                                            const isShAllowed = isSheetAllowed(ws.id, wb.id, sh);
                                            return (
                                              <label
                                                key={sh.id || sh.sheetId}
                                                className={`flex items-center gap-2 p-1 rounded text-[11px] transition-all cursor-pointer ${
                                                  !draft.isRestricted || !isWbChecked
                                                    ? "text-slate-400 cursor-default"
                                                    : isShAllowed
                                                    ? "bg-blue-50 text-blue-900 font-medium"
                                                    : "text-slate-400 hover:bg-slate-100"
                                                }`}
                                              >
                                                <input
                                                  type="checkbox"
                                                  disabled={!draft.isRestricted || !isWbChecked}
                                                  checked={isShAllowed}
                                                  onChange={() => toggleSheetSelection(ws.id, wb.id, sh, sheets)}
                                                  className="rounded text-blue-600 focus:ring-blue-500 h-3.5 w-3.5"
                                                />
                                                <span className="truncate">📊 {sh.name}</span>
                                              </label>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    )}

                                    {sheets.length === 1 && (
                                      <div className="mt-2 text-[10px] text-slate-400 flex items-center gap-1">
                                        <span>📊</span>
                                        <span className="truncate">{sheets[0].name} (Single sheet)</span>
                                      </div>
                                    )}
                                  </div>

                                  {draft.isRestricted && isWbChecked && hasMultipleSheets && (
                                    <div className="mt-2 text-[9px] text-[#757b90] font-mono text-right">
                                      {allowedCount} of {sheets.length} sheets granted
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Password Reset / Custom Set Modal */}
      {isPwModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl border border-[#e2e7ff] shadow-2xl max-w-md w-full p-6 space-y-5 animate-in zoom-in-95">
            
            <div className="flex items-center justify-between border-b border-[#e2e7ff] pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-amber-100 text-amber-800">
                  <Key className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#131b2e]">Reset Password</h3>
                  <p className="text-xs text-[#505f76]">For @{employee.username} ({employee.name})</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPwModalOpen(false)}
                className="text-[#737686] hover:text-[#131b2e] text-sm p-1 rounded"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              {/* Option Selector */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-[#faf8ff] rounded-xl border border-[#e2e7ff]">
                <button
                  type="button"
                  onClick={() => setPwMode("auto")}
                  className={`py-2 text-xs font-bold rounded-lg transition-all ${
                    pwMode === "auto"
                      ? "bg-white text-[#004ac6] shadow-sm border border-[#c3c6d7]/50"
                      : "text-[#505f76] hover:text-[#131b2e]"
                  }`}
                >
                  ⚡ Auto-Generate
                </button>
                <button
                  type="button"
                  onClick={() => setPwMode("custom")}
                  className={`py-2 text-xs font-bold rounded-lg transition-all ${
                    pwMode === "custom"
                      ? "bg-white text-[#004ac6] shadow-sm border border-[#c3c6d7]/50"
                      : "text-[#505f76] hover:text-[#131b2e]"
                  }`}
                >
                  ✏️ Set Custom Password
                </button>
              </div>

              {pwMode === "auto" ? (
                <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-900 space-y-1">
                  <p className="font-bold">A secure 12-character password will be generated.</p>
                  <p className="text-[11px] text-blue-800">
                    The password will be displayed with a 1-click copy button immediately upon confirmation.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#131b2e]">
                    Enter New Password
                  </label>
                  <input
                    type="text"
                    value={customPw}
                    onChange={e => setCustomPw(e.target.value)}
                    placeholder="e.g. EmployeePass2026!"
                    required={pwMode === "custom"}
                    className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2.5 text-xs text-[#131b2e] placeholder-[#737686] focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 font-mono"
                  />
                  <p className="text-[10px] text-[#505f76]">Minimum 8 characters recommended.</p>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#e2e7ff]">
                <button
                  type="button"
                  onClick={() => setIsPwModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#c3c6d7] text-xs font-semibold text-[#505f76] hover:bg-[#f2f3ff] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pwSaving || (pwMode === "custom" && !customPw.trim())}
                  className="px-4 py-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-50 text-white text-xs font-bold transition-all shadow-sm"
                >
                  {pwSaving ? "Saving..." : "Confirm & Save Password"}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

    </div>
  );
}
