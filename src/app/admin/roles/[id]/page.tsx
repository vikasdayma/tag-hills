"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useRouter, useParams } from "next/navigation";

const ACCESS_LEVELS = ["VIEW", "EDIT", "HIDDEN"] as const;
type AccessLevel = (typeof ACCESS_LEVELS)[number];

const ACCESS_COLORS: Record<AccessLevel, { badge: string; border: string; bg: string; text: string }> = {
  EDIT: {
    badge: "bg-emerald-50 text-emerald-700 border-emerald-300",
    border: "border-emerald-300",
    bg: "bg-emerald-50/50",
    text: "text-emerald-700",
  },
  VIEW: {
    badge: "bg-blue-50 text-blue-700 border-blue-300",
    border: "border-blue-300",
    bg: "bg-blue-50/50",
    text: "text-blue-700",
  },
  HIDDEN: {
    badge: "bg-rose-50 text-rose-700 border-rose-300",
    border: "border-rose-300",
    bg: "bg-rose-50/50",
    text: "text-rose-700",
  },
};

export default function RoleDetailPage() {
  const params = useParams();
  const id = (params?.id || "") as string;
  const router = useRouter();

  // Role info & edit state
  const [role, setRole] = useState<any>(null);
  const [isEditingRole, setIsEditingRole] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [roleSaveMsg, setRoleSaveMsg] = useState("");

  // Active Tab
  const [activeTab, setActiveTab] = useState<"policies" | "builder" | "members">("policies");

  // Hierarchy Navigation (Workspace -> Workbook -> Worksheet)
  const [workspaces, setWorkspaces] = useState<any[]>([]);
  const [workbooks, setWorkbooks] = useState<any[]>([]);
  const [worksheets, setWorksheets] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);

  const [selWorkspace, setSelWorkspace] = useState("");
  const [selWorkbook, setSelWorkbook] = useState("");
  const [selWorksheet, setSelWorksheet] = useState("");

  // Real Header & Worksheet Data state
  const [sheetPreview, setSheetPreview] = useState<{
    columns: Array<{ index: number; letter: string; header: string; hasData: boolean }>;
    sampleRows: Array<{ rowIndex: number; cells: Record<number, { value: any; displayValue: string }> }>;
  } | null>(null);
  const [loadingSheetPreview, setLoadingSheetPreview] = useState(false);
  const skipPolicyResetRef = useRef<boolean>(false);

  // Access Control Configuration
  const [defaultAccess, setDefaultAccess] = useState<AccessLevel>("HIDDEN");
  const [columnAccessMap, setColumnAccessMap] = useState<Record<number, AccessLevel>>({});

  // Advanced Access: Row Rules & Cell Exceptions
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [rowRules, setRowRules] = useState<Array<{ start: number; end: number; access: AccessLevel }>>([]);
  const [cellExceptions, setCellExceptions] = useState<Array<{ row: number; col: number; access: AccessLevel }>>([]);
  const [newCellCoord, setNewCellCoord] = useState("");
  const [newCellAccess, setNewCellAccess] = useState<AccessLevel>("VIEW");

  // Preview as Employee mode
  const [previewEmployeeId, setPreviewEmployeeId] = useState("");
  const [simulatedEmployeeView, setSimulatedEmployeeView] = useState<any>(null);
  const [loadingEmployeePreview, setLoadingEmployeePreview] = useState(false);

  // Members & Access Tab State
  const [members, setMembers] = useState<any[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [membersFilterWs, setMembersFilterWs] = useState("ALL");
  const [roleWorkspaces, setRoleWorkspaces] = useState<any[]>([]);

  // Save states
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");

  // Load initial role, workspaces, employees
  async function loadInitial() {
    if (!id) return;
    try {
      const [roleRes, wsRes, empRes] = await Promise.all([
        fetch(`/api/admin/roles/${id}`).then(r => r.json()),
        fetch("/api/admin/workspaces").then(r => r.json()),
        fetch("/api/admin/employees").then(r => r.json()),
      ]);
      if (roleRes.role) {
        setRole(roleRes.role);
        setEditName(roleRes.role.name || "");
        setEditDesc(roleRes.role.description || "");
      }
      setWorkspaces(wsRes.workspaces || []);
      setEmployees(empRes.employees || []);
    } catch (e) {
      console.error("Failed to load role details:", e);
    }
  }

  useEffect(() => {
    loadInitial();
  }, [id]);

  async function loadMembers() {
    if (!id) return;
    setLoadingMembers(true);
    try {
      const res = await fetch(`/api/admin/roles/${id}/members`);
      const data = await res.json();
      setMembers(data.members || []);
      setRoleWorkspaces(data.workspaces || []);
    } catch (e) {
      console.error("Failed to load role members:", e);
    } finally {
      setLoadingMembers(false);
    }
  }

  useEffect(() => {
    if (activeTab === "members") loadMembers();
  }, [activeTab, id]);

  // When Workspace changes, update workbooks while preserving selection if valid
  useEffect(() => {
    if (!selWorkspace) {
      setWorkbooks([]);
      setSelWorkbook("");
      setWorksheets([]);
      setSelWorksheet("");
      setSheetPreview(null);
      return;
    }
    const ws = workspaces.find(w => w.id === selWorkspace);
    const wbs = ws?.workbooks?.map((wwb: any) => wwb.workbook).filter(Boolean) || [];
    setWorkbooks(wbs);
    setSelWorkbook(prev => {
      if (prev && wbs.some((wb: any) => wb.id === prev)) {
        return prev;
      }
      return wbs.length > 0 ? wbs[0].id : "";
    });
  }, [selWorkspace, workspaces]);

  // When Workbook changes, load worksheets dynamically while preserving selection if valid
  useEffect(() => {
    if (!selWorkbook) {
      setWorksheets([]);
      setSelWorksheet("");
      setSheetPreview(null);
      return;
    }

    const ws = workspaces.find(w => w.id === selWorkspace);
    const wb = ws?.workbooks?.find((wwb: any) => (wwb.workbook?.id === selWorkbook || wwb.workbookId === selWorkbook))?.workbook ||
               workbooks.find(w => w.id === selWorkbook);
    const existingSheets = Array.isArray(wb?.worksheets) && wb.worksheets.length > 0 ? wb.worksheets : [];

    if (existingSheets.length > 0) {
      setWorksheets(existingSheets);
      setSelWorksheet(prev => {
        if (prev && existingSheets.some((s: any) => s.id === prev || s.sheetId === prev)) {
          return prev;
        }
        return existingSheets[0].id;
      });
      return;
    }

    fetch(`/api/admin/workbooks/${selWorkbook}`)
      .then(r => r.json())
      .then(data => {
        const fetchedSheets = data.workbook?.worksheets || data.worksheets || [];
        if (fetchedSheets.length > 0) {
          setWorksheets(fetchedSheets);
          setSelWorksheet(prev => {
            if (prev && fetchedSheets.some((s: any) => s.id === prev || s.sheetId === prev)) {
              return prev;
            }
            return fetchedSheets[0].id;
          });
        }
      })
      .catch(() => {});
  }, [selWorkbook]);

  // Load a policy directly into the visual builder
  function loadPolicyIntoBuilder(pol: any) {
    if (!pol) return;
    skipPolicyResetRef.current = true;

    if (pol.workspaceId) setSelWorkspace(pol.workspaceId);
    if (pol.workbookId) {
      setSelWorkbook(pol.workbookId);
      // Ensure worksheets are loaded for this workbook
      fetch(`/api/persistence/workbooks/${pol.workbookId}`)
        .then(r => r.json())
        .then(data => {
          if (Array.isArray(data.worksheets)) {
            setWorksheets(data.worksheets);
          }
        })
        .catch(() => {});
    }

    if (pol.worksheetId) {
      setSelWorksheet(pol.worksheetId);
      setLoadingSheetPreview(true);
      fetch(`/api/admin/worksheets/${pol.worksheetId}/preview`)
        .then(r => r.json())
        .then(data => {
          if (data.success) {
            setSheetPreview({
              columns: data.columns || [],
              sampleRows: data.sampleRows || [],
            });
          }
        })
        .catch(() => {})
        .finally(() => setLoadingSheetPreview(false));
    } else {
      setSelWorksheet("");
      setSheetPreview(null);
    }

    setDefaultAccess(pol.defaultAccess || "HIDDEN");
    const colMap: Record<number, AccessLevel> = {};
    const rRules: any[] = [];
    const cExcepts: any[] = [];

    (pol.rules || []).forEach((r: any) => {
      if (r.dimension === "COLUMN") {
        for (let c = r.targetStart; c <= r.targetEnd; c++) {
          colMap[c] = r.access;
        }
      } else if (r.dimension === "ROW") {
        rRules.push({ start: r.targetStart, end: r.targetEnd, access: r.access });
      } else if (r.dimension === "CELL") {
        cExcepts.push({ row: r.targetStart, col: r.targetEnd, access: r.access });
      }
    });

    setColumnAccessMap(colMap);
    setRowRules(rRules);
    setCellExceptions(cExcepts);
    setActiveTab("builder");
  }

  // When Worksheet changes, fetch real headers & sample data from PostgreSQL
  // When Worksheet or Workbook changes, load preview or workbook policy
  useEffect(() => {
    if (skipPolicyResetRef.current) {
      skipPolicyResetRef.current = false;
      return;
    }

    if (!selWorksheet) {
      setSheetPreview(null);
      if (selWorkbook && selWorkspace) {
        // Look for workbook-level policy (workbookId set, worksheetId null)
        const wbPolicy = role?.permissionPolicies?.find(
          (p: any) =>
            p.workspaceId === selWorkspace &&
            p.workbookId === selWorkbook &&
            (p.worksheetId === null || p.worksheetId === undefined || p.worksheetId === "")
        );
        setDefaultAccess(wbPolicy?.defaultAccess || "HIDDEN");
        setColumnAccessMap({});
        setRowRules([]);
        setCellExceptions([]);
      }
      return;
    }

    // IMMEDIATELY find matching policy for this worksheet (supporting both worksheet id and sheetId)
    const currentSheet = worksheets.find((s: any) => s.id === selWorksheet || s.sheetId === selWorksheet);
    const existingPolicy = role?.permissionPolicies?.find(
      (p: any) =>
        p.workspaceId === selWorkspace &&
        p.workbookId === selWorkbook &&
        (p.worksheetId === selWorksheet ||
         (currentSheet && (p.worksheetId === currentSheet.id || p.worksheetId === currentSheet.sheetId)))
    );

    // CRITICAL: Synchronously reset or load this sheet's policy BEFORE network fetch
    // This completely prevents column access rules from sheet 1 leaking into sheet 2!
    if (existingPolicy) {
      setDefaultAccess(existingPolicy.defaultAccess || "HIDDEN");
      const colMap: Record<number, AccessLevel> = {};
      const rRules: any[] = [];
      const cExcepts: any[] = [];

      (existingPolicy.rules || []).forEach((r: any) => {
        if (r.dimension === "COLUMN") {
          for (let c = r.targetStart; c <= r.targetEnd; c++) {
            colMap[c] = r.access;
          }
        } else if (r.dimension === "ROW") {
          rRules.push({ start: r.targetStart, end: r.targetEnd, access: r.access });
        } else if (r.dimension === "CELL") {
          cExcepts.push({ row: r.targetStart, col: r.targetEnd, access: r.access });
        }
      });

      setColumnAccessMap(colMap);
      setRowRules(rRules);
      setCellExceptions(cExcepts);
    } else {
      // Check for workbook-level fallback policy
      const wbPolicy = role?.permissionPolicies?.find(
        (p: any) =>
          p.workspaceId === selWorkspace &&
          p.workbookId === selWorkbook &&
          (p.worksheetId === null || p.worksheetId === undefined || p.worksheetId === "")
      );
      setDefaultAccess(wbPolicy?.defaultAccess || "HIDDEN");
      setColumnAccessMap({});
      setRowRules([]);
      setCellExceptions([]);
    }

    // Now fetch preview headers for this specific worksheet
    setLoadingSheetPreview(true);
    setSheetPreview(null);

    fetch(`/api/admin/worksheets/${selWorksheet}/preview`)
      .then(r => r.json())
      .then(data => {
        if (data.success) {
          setSheetPreview({
            columns: data.columns || [],
            sampleRows: data.sampleRows || [],
          });
        }
      })
      .catch(e => console.error("Error loading worksheet preview:", e))
      .finally(() => setLoadingSheetPreview(false));
  }, [selWorksheet, role, selWorkspace, selWorkbook, worksheets]);

  // When Preview as Employee is toggled
  useEffect(() => {
    if (!selWorksheet || !previewEmployeeId) {
      setSimulatedEmployeeView(null);
      return;
    }
    setLoadingEmployeePreview(true);
    fetch(`/api/admin/worksheets/${selWorksheet}/preview?previewUserId=${previewEmployeeId}`)
      .then(r => r.json())
      .then(data => {
        if (data.success && data.simulatedEmployeeView) {
          setSimulatedEmployeeView(data.simulatedEmployeeView);
        }
      })
      .catch(console.error)
      .finally(() => setLoadingEmployeePreview(false));
  }, [previewEmployeeId, selWorksheet]);

  function setColAccess(colIdx: number, access: AccessLevel) {
    setColumnAccessMap(prev => ({
      ...prev,
      [colIdx]: access,
    }));
  }

  function setAllColumns(access: AccessLevel) {
    if (!sheetPreview) return;
    const newMap: Record<number, AccessLevel> = {};
    sheetPreview.columns.forEach(col => {
      newMap[col.index] = access;
    });
    setColumnAccessMap(newMap);
  }

  // Parse Excel coordinate (e.g. D10 -> row: 9, col: 3)
  function parseCellCoordinate(coordStr: string): { row: number; col: number } | null {
    const match = coordStr.trim().toUpperCase().match(/^([A-Z]+)(\d+)$/);
    if (!match) return null;
    const colStr = match[1];
    const rowNum = parseInt(match[2], 10);
    if (isNaN(rowNum) || rowNum < 1) return null;

    let colIdx = 0;
    for (let i = 0; i < colStr.length; i++) {
      colIdx = colIdx * 26 + (colStr.charCodeAt(i) - 64);
    }
    return { row: rowNum - 1, col: colIdx - 1 };
  }

  function addCellException() {
    const parsed = parseCellCoordinate(newCellCoord);
    if (!parsed) {
      setSaveMsg("❌ Invalid cell coordinate. Example: D10 or B2");
      return;
    }
    setCellExceptions(prev => [...prev, { row: parsed.row, col: parsed.col, access: newCellAccess }]);
    setNewCellCoord("");
  }

  function addRowRule() {
    setRowRules(prev => [...prev, { start: 1, end: 100, access: "VIEW" }]);
  }

  // Delete configured permission policy
  async function handleDeletePolicy(policyId: string) {
    if (!confirm("Are you sure you want to delete this configured permission policy from PostgreSQL?")) return;
    setSaving(true);
    setSaveMsg("");
    try {
      const res = await fetch(`/api/admin/roles/${id}/permissions?policyId=${policyId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (res.ok) {
        setSaveMsg("🗑️ Permission policy deleted successfully from PostgreSQL!");
        // Reset editor state if matching deleted policy
        setDefaultAccess("HIDDEN");
        setColumnAccessMap({});
        setRowRules([]);
        setCellExceptions([]);
        await loadInitial();
      } else {
        setSaveMsg("❌ " + (data.error || "Failed to delete policy"));
      }
    } catch (e: any) {
      setSaveMsg("❌ " + (e.message || "Network error"));
    } finally {
      setSaving(false);
    }
  }

  // Save full permission policy
  async function handleSavePermissions() {
    if (!selWorkspace) {
      setSaveMsg("❌ Please select a workspace first");
      return;
    }
    setSaving(true);
    setSaveMsg("");

    try {
      const rules: Array<{
        dimension: "COLUMN" | "ROW" | "CELL";
        targetStart: number;
        targetEnd: number;
        access: AccessLevel;
      }> = [];

      // Column rules
      Object.entries(columnAccessMap).forEach(([colStr, access]) => {
        const colIdx = parseInt(colStr, 10);
        if (!isNaN(colIdx)) {
          rules.push({
            dimension: "COLUMN",
            targetStart: colIdx,
            targetEnd: colIdx,
            access,
          });
        }
      });

      // Row rules
      rowRules.forEach(r => {
        rules.push({
          dimension: "ROW",
          targetStart: r.start,
          targetEnd: r.end,
          access: r.access,
        });
      });

      // Cell rules
      cellExceptions.forEach(c => {
        rules.push({
          dimension: "CELL",
          targetStart: c.row,
          targetEnd: c.col,
          access: c.access,
        });
      });

      const res = await fetch(`/api/admin/roles/${id}/permissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: selWorkspace,
          workbookId: selWorkbook || null,
          worksheetId: selWorksheet || null,
          defaultAccess,
          rules,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setSaveMsg("✅ Permission policy saved to PostgreSQL successfully!");
        if (data.policy) {
          setRole((prev: any) => {
            if (!prev) return prev;
            const existing = (prev.permissionPolicies || []).filter(
              (p: any) =>
                p.id !== data.policy.id &&
                !(
                  p.workspaceId === data.policy.workspaceId &&
                  p.workbookId === data.policy.workbookId &&
                  (p.worksheetId === data.policy.worksheetId ||
                   (!p.worksheetId && !data.policy.worksheetId))
                )
            );
            return {
              ...prev,
              permissionPolicies: [...existing, data.policy],
            };
          });
        }
        loadInitial();
      } else {
        setSaveMsg("❌ " + (data.error || "Failed to save policy"));
      }
    } catch (e: any) {
      setSaveMsg("❌ " + (e.message || "Network error"));
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveRoleDetails() {
    if (!editName.trim()) return;
    setRoleSaveMsg("Saving...");
    try {
      const r = await fetch(`/api/admin/roles/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName.trim(), description: editDesc.trim() }),
      });
      const d = await r.json();
      if (r.ok) {
        setRoleSaveMsg("✅ Role updated");
        setIsEditingRole(false);
        loadInitial();
      } else {
        setRoleSaveMsg("❌ " + (d.error || "Failed to update role"));
      }
    } catch (e: any) {
      setRoleSaveMsg("❌ " + (e.message || "Network error"));
    }
  }

  if (!role) {
    return <div className="p-8 text-[#5c647a] text-sm">Loading role details...</div>;
  }

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8 font-sans">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#e2e7ff]">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#757b90] mb-1">
            <Link href="/admin/roles" className="hover:text-[#0052cc] transition-colors">Roles & Access</Link>
            <span>/</span>
            <span className="text-[#0052cc] font-bold">{role.name}</span>
          </div>
          <h1 className="text-2xl font-bold text-[#131b2e] flex items-center gap-2">
            <span>🎭</span> {role.name}
          </h1>
          <p className="text-[#5c647a] text-sm mt-0.5">
            {role.description || "Configure 6-level spreadsheet permissions (Workspace → Workbook → Worksheet → Column → Row → Cell)"}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsEditingRole(!isEditingRole)}
            className="border border-[#e2e7ff] hover:bg-slate-50 text-[#131b2e] px-4 py-2 rounded-xl text-sm font-semibold transition-colors bg-white shadow-sm"
          >
            {isEditingRole ? "Cancel Edit" : "Edit Role Info"}
          </button>
          <Link
            href="/admin/roles"
            className="border border-[#e2e7ff] hover:bg-slate-50 text-[#5c647a] px-4 py-2 rounded-xl text-sm font-semibold transition-colors bg-white shadow-sm"
          >
            ← Back to Roles
          </Link>
        </div>
      </div>

      {/* Inline Role Info Editor */}
      {isEditingRole && (
        <div className="bg-white border border-[#e2e7ff] rounded-2xl p-6 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-[#131b2e]">Edit Role Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#5c647a] uppercase tracking-wider mb-1.5">
                Role Name
              </label>
              <input
                type="text"
                value={editName}
                onChange={e => setEditName(e.target.value)}
                className="w-full bg-[#f8f9ff] border border-[#e2e7ff] rounded-xl px-4 py-2.5 text-sm text-[#131b2e] focus:outline-none focus:ring-2 focus:ring-[#0052cc]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5c647a] uppercase tracking-wider mb-1.5">
                Description
              </label>
              <input
                type="text"
                value={editDesc}
                onChange={e => setEditDesc(e.target.value)}
                className="w-full bg-[#f8f9ff] border border-[#e2e7ff] rounded-xl px-4 py-2.5 text-sm text-[#131b2e] focus:outline-none focus:ring-2 focus:ring-[#0052cc]"
              />
            </div>
          </div>
          <div className="flex items-center gap-3 pt-2">
            <button
              onClick={handleSaveRoleDetails}
              className="bg-[#0052cc] hover:bg-[#0043a8] text-white px-5 py-2 rounded-xl text-sm font-semibold transition-colors shadow-sm"
            >
              Save Changes
            </button>
            <button
              type="button"
              onClick={() => setIsEditingRole(false)}
              className="border border-[#e2e7ff] hover:bg-slate-50 text-[#5c647a] px-4 py-2 rounded-xl text-sm font-semibold transition-colors bg-white shadow-sm"
            >
              Cancel
            </button>
            {roleSaveMsg && <span className="text-sm font-medium">{roleSaveMsg}</span>}
          </div>
        </div>
      )}

      {/* Global Status Message */}
      {saveMsg && (
        <div className={`p-4 rounded-xl text-sm flex items-center justify-between shadow-sm ${
          saveMsg.startsWith("✅") || saveMsg.startsWith("🗑️")
            ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
            : "bg-rose-50 border border-rose-200 text-rose-800"
        }`}>
          <span className="font-bold">{saveMsg}</span>
          <button onClick={() => setSaveMsg("")} className="text-xs opacity-70 hover:opacity-100 font-bold">Dismiss</button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB NAVIGATION: Policies | Builder | Members & Access */}
      {/* ========================================================================= */}
      <div className="border-b border-[#e2e7ff]">
        <div className="flex gap-0">
          {[
            { key: "policies", label: "📋 Permission Policies", count: role.permissionPolicies?.length },
            { key: "builder", label: "🔐 Access Control Builder" },
            { key: "members", label: "👥 Members & Spreadsheet Access" },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key as any)}
              className={`px-5 py-3.5 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === t.key
                  ? "border-[#0052cc] text-[#0052cc] bg-white"
                  : "border-transparent text-[#505f76] hover:text-[#131b2e] hover:bg-slate-50/70"
              }`}
            >
              {t.label}
              {t.count !== undefined && (
                <span className="ml-1 px-1.5 py-0.5 rounded-full bg-[#e8eeff] text-[#0052cc] text-[10px] font-bold">
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* CONFIGURED PERMISSION POLICIES LIST WITH DELETE & EDIT CAPABILITY */}
      {/* ========================================================================= */}
      {activeTab === "policies" && <div className="bg-white border border-[#e2e7ff] rounded-2xl overflow-hidden shadow-sm">
        <div className="p-6 bg-[#f8f9ff] border-b border-[#e2e7ff] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#131b2e] flex items-center gap-2">
              <span>📋</span> Configured Permission Policies ({role.permissionPolicies?.length || 0})
            </h2>
            <p className="text-xs text-[#5c647a] mt-0.5">
              Active permission rules applied to this role in PostgreSQL across workspaces, workbooks, and worksheets
            </p>
          </div>
        </div>

        {role.permissionPolicies && role.permissionPolicies.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#f8f9ff] border-b border-[#e2e7ff] text-[#5c647a] font-bold uppercase tracking-wider">
                  <th className="px-6 py-3.5">Target Scope</th>
                  <th className="px-6 py-3.5">Default Access</th>
                  <th className="px-6 py-3.5">Custom Rules</th>
                  <th className="px-6 py-3.5">Created</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f3ff]">
                {role.permissionPolicies.map((pol: any) => {
                  const colRulesCount = pol.rules?.filter((r: any) => r.dimension === "COLUMN").length || 0;
                  const rowRulesCount = pol.rules?.filter((r: any) => r.dimension === "ROW").length || 0;
                  const cellRulesCount = pol.rules?.filter((r: any) => r.dimension === "CELL").length || 0;
                  const colors = ACCESS_COLORS[pol.defaultAccess as AccessLevel] || ACCESS_COLORS.HIDDEN;

                  return (
                    <tr key={pol.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-6 py-4">
                        <div className="font-bold text-[#131b2e] flex items-center gap-1.5">
                          <span>🗂️</span> {pol.workspaceName || "Workspace"}
                        </div>
                        <div className="text-[#5c647a] text-[11px] mt-0.5 flex items-center gap-1">
                          <span>📄 {pol.workbookName}</span>
                          <span>›</span>
                          <span className="font-semibold text-[#0052cc]">📋 {pol.worksheetName}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border ${colors.badge}`}>
                          {pol.defaultAccess}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-[#5c647a]">
                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          {colRulesCount > 0 && <span className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded-md border border-blue-200">{colRulesCount} Col rules</span>}
                          {rowRulesCount > 0 && <span className="bg-purple-50 text-purple-700 px-2 py-0.5 rounded-md border border-purple-200">{rowRulesCount} Row rules</span>}
                          {cellRulesCount > 0 && <span className="bg-amber-50 text-amber-700 px-2 py-0.5 rounded-md border border-amber-200">{cellRulesCount} Cell rules</span>}
                          {colRulesCount === 0 && rowRulesCount === 0 && cellRulesCount === 0 && (
                            <span className="text-[#757b90] italic">Default only</span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-[#757b90] text-[11px]">
                        {new Date(pol.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => loadPolicyIntoBuilder(pol)}
                            className="bg-[#004ac6] hover:bg-[#003da8] text-white px-3 py-1.5 rounded-lg text-xs font-semibold shadow-sm transition-colors flex items-center gap-1.5"
                          >
                            <span>🔐</span>
                            <span>Edit in Builder</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePolicy(pol.id)}
                            disabled={saving}
                            className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 disabled:opacity-50"
                          >
                            <span>🗑️</span> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-8 text-center text-[#757b90] text-sm">
            No permission policies configured yet for this role. Use the Access Control Builder below to create one.
          </div>
        )}
      </div>}

      {/* ========================================================================= */}
      {/* VISUAL ACCESS CONTROL BUILDER (WORKSPACE → WORKBOOK → WORKSHEET → COLUMN) */}
      {/* ========================================================================= */}
      {activeTab === "builder" && (<div className="bg-white border border-[#e2e7ff] rounded-2xl overflow-hidden shadow-sm">
        {/* Section Header */}
        <div className="p-6 bg-[#f8f9ff] border-b border-[#e2e7ff] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#131b2e] flex items-center gap-2">
              <span>🔐</span> Spreadsheet Access Control Builder
            </h2>
            <p className="text-xs text-[#5c647a] mt-0.5">
              Select Workspace → Workbook → Worksheet to configure real column-level VIEW, EDIT, and HIDDEN rules
            </p>
          </div>

          <div className="flex items-center gap-3">
            {role?.permissionPolicies?.find(
              (p: any) =>
                p.workspaceId === selWorkspace &&
                (p.workbookId === selWorkbook || (!p.workbookId && !selWorkbook)) &&
                (p.worksheetId === selWorksheet || (!p.worksheetId && !selWorksheet))
            ) && (
              <button
                type="button"
                onClick={() => {
                  const p = role?.permissionPolicies?.find(
                    (p: any) =>
                      p.workspaceId === selWorkspace &&
                      (p.workbookId === selWorkbook || (!p.workbookId && !selWorkbook)) &&
                      (p.worksheetId === selWorksheet || (!p.worksheetId && !selWorksheet))
                  );
                  if (p) handleDeletePolicy(p.id);
                }}
                disabled={saving}
                className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-4 py-2.5 rounded-xl text-sm font-bold transition-all disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                title="Delete this policy from PostgreSQL"
              >
                <span>🗑️</span>
                <span>Delete Policy</span>
              </button>
            )}
            <button
              onClick={handleSavePermissions}
              disabled={saving || !selWorkspace}
              className="bg-[#0052cc] hover:bg-[#0043a8] text-white px-6 py-2.5 rounded-xl text-sm font-bold shadow-md shadow-blue-500/20 transition-all disabled:opacity-50 flex items-center gap-2"
            >
              <span>💾</span>
              <span>{saving ? "Saving Policy..." : "Save Permission Policy"}</span>
            </button>
          </div>
        </div>

        {/* Step 1: Hierarchy Selectors */}
        <div className="p-6 border-b border-[#e2e7ff] bg-white">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Workspace Select */}
            <div>
              <label className="block text-xs font-bold text-[#5c647a] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <span>1.</span> Workspace
              </label>
              <select
                data-testid="workspace-select"
                value={selWorkspace}
                onChange={e => setSelWorkspace(e.target.value)}
                className="w-full bg-[#f8f9ff] border border-[#e2e7ff] rounded-xl px-4 py-2.5 text-sm text-[#131b2e] focus:outline-none focus:ring-2 focus:ring-[#0052cc] font-medium"
              >
                <option value="">-- Choose Workspace --</option>
                {workspaces.map(ws => (
                  <option key={ws.id} value={ws.id}>🗂️ {ws.name}</option>
                ))}
              </select>
            </div>

            {/* Workbook Select */}
            <div>
              <label className="block text-xs font-bold text-[#5c647a] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <span>2.</span> Workbook (Spreadsheet)
              </label>
              <select
                data-testid="workbook-select"
                value={selWorkbook}
                onChange={e => setSelWorkbook(e.target.value)}
                disabled={!selWorkspace || workbooks.length === 0}
                className="w-full bg-[#f8f9ff] border border-[#e2e7ff] rounded-xl px-4 py-2.5 text-sm text-[#131b2e] focus:outline-none focus:ring-2 focus:ring-[#0052cc] font-medium disabled:opacity-50"
              >
                <option value="">-- Choose Workbook --</option>
                {workbooks.map(wb => (
                  <option key={wb.id} value={wb.id}>📄 {wb.name}</option>
                ))}
              </select>
            </div>

            {/* Worksheet Select */}
            <div>
              <label className="block text-xs font-bold text-[#5c647a] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <span>3.</span> Worksheet (Tab)
              </label>
              <select
                data-testid="worksheet-select"
                value={selWorksheet}
                onChange={e => setSelWorksheet(e.target.value)}
                disabled={!selWorkbook || worksheets.length === 0}
                className="w-full bg-[#f8f9ff] border border-[#e2e7ff] rounded-xl px-4 py-2.5 text-sm text-[#131b2e] focus:outline-none focus:ring-2 focus:ring-[#0052cc] font-medium disabled:opacity-50"
              >
                <option value="">-- All Worksheets (Workbook Level Access) --</option>
                {worksheets.map(sh => (
                  <option key={sh.id} value={sh.id}>📋 {sh.name}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Interactive Worksheet Tabs Navigator */}
        {selWorkbook && (
          <div className="px-6 py-3 bg-[#f8faff] border-b border-[#e2e7ff] flex items-center justify-between gap-4 overflow-x-auto">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-[#5c647a] uppercase tracking-wider mr-1 shrink-0">
                Active Scope:
              </span>
              <button
                type="button"
                onClick={() => setSelWorksheet("")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs ${
                  !selWorksheet
                    ? "bg-[#0052cc] text-white shadow-md ring-2 ring-[#0052cc]/30"
                    : "bg-white hover:bg-[#f0f4ff] border border-[#e2e7ff] text-[#5c647a]"
                }`}
              >
                <span>🌐</span>
                <span>Entire Workbook</span>
                {role?.permissionPolicies?.some((p: any) =>
                  p.workspaceId === selWorkspace &&
                  p.workbookId === selWorkbook &&
                  !p.worksheetId
                ) && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" title="Custom workbook-level policy configured" />
                )}
              </button>

              {worksheets.map((sh) => {
                const isSelected = selWorksheet === sh.id || selWorksheet === sh.sheetId;
                const sheetPol = role?.permissionPolicies?.find((p: any) =>
                  p.workspaceId === selWorkspace &&
                  p.workbookId === selWorkbook &&
                  (p.worksheetId === sh.id || p.worksheetId === sh.sheetId)
                );
                const colRuleCount = sheetPol?.rules?.filter((r: any) => r.dimension === "COLUMN")?.length || 0;

                return (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => setSelWorksheet(sh.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs ${
                      isSelected
                        ? "bg-[#0052cc] text-white shadow-md ring-2 ring-[#0052cc]/30"
                        : "bg-white hover:bg-[#f0f4ff] border border-[#e2e7ff] text-[#131b2e]"
                    }`}
                  >
                    <span>📋</span>
                    <span>{sh.name}</span>
                    {sheetPol ? (
                      <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                        isSelected ? "bg-white/25 text-white" : "bg-blue-100 text-[#0052cc]"
                      }`}>
                        {sheetPol.defaultAccess || "CUSTOM"}
                        {colRuleCount > 0 ? ` (${colRuleCount} cols)` : ""}
                      </span>
                    ) : (
                      <span className={`text-[10px] ${isSelected ? "text-white/70" : "text-[#757b90]"}`}>
                        (Inherited)
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="text-[11px] text-[#5c647a] shrink-0 hidden sm:block">
              {selWorksheet ? (
                <span>Editing: <strong className="text-[#0052cc]">{worksheets.find(s => s.id === selWorksheet || s.sheetId === selWorksheet)?.name || "Worksheet"}</strong></span>
              ) : (
                <span>Configuring workbook-wide default baseline</span>
              )}
            </div>
          </div>
        )}

        {/* Step 2A: Workbook-Wide Access Policy Panel (When All Worksheets is selected) */}
        {selWorkbook && !selWorksheet && (
          <div className="p-6 space-y-6 bg-[#fbfcff]">
            <div className="bg-white border border-[#e2e7ff] rounded-2xl p-6 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#e2e7ff]">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#757b90] mb-1">
                    <span>Workbook Level Permission Scope</span>
                  </div>
                  <h3 className="text-base font-bold text-[#131b2e] flex items-center gap-2">
                    <span>📄</span> {workbooks.find(w => w.id === selWorkbook)?.name || "Selected Workbook"}
                  </h3>
                  <p className="text-xs text-[#5c647a] mt-0.5">
                    Configure whether this entire workbook is visible, editable, or hidden for this role in this workspace
                  </p>
                </div>

                <div className="flex items-center gap-1.5 bg-[#f8f9ff] border border-[#e2e7ff] p-1.5 rounded-xl">
                  {ACCESS_LEVELS.map(lvl => {
                    const isSel = defaultAccess === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setDefaultAccess(lvl)}
                        className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                          isSel
                            ? lvl === "EDIT"
                              ? "bg-emerald-600 text-white shadow-sm"
                              : lvl === "VIEW"
                              ? "bg-blue-600 text-white shadow-sm"
                              : "bg-rose-600 text-white shadow-sm"
                            : "text-[#5c647a] hover:text-[#131b2e]"
                        }`}
                      >
                        <span>{lvl === "EDIT" ? "✎" : lvl === "VIEW" ? "🔒" : "🚫"}</span>
                        <span>{lvl}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Visual Explanation Card */}
              <div className={`p-4 rounded-xl text-xs font-medium border flex items-start gap-3 ${
                defaultAccess === "HIDDEN"
                  ? "bg-rose-50/70 border-rose-200 text-rose-800"
                  : defaultAccess === "VIEW"
                  ? "bg-blue-50/70 border-blue-200 text-blue-800"
                  : "bg-emerald-50/70 border-emerald-200 text-emerald-800"
              }`}>
                <span className="text-lg">
                  {defaultAccess === "HIDDEN" ? "🚫" : defaultAccess === "VIEW" ? "🔒" : "✅"}
                </span>
                <div>
                  <div className="font-bold text-sm">
                    {defaultAccess === "HIDDEN"
                      ? "Workbook Completely Hidden / Denied"
                      : defaultAccess === "VIEW"
                      ? "Workbook Visible (Read-Only)"
                      : "Workbook Visible (Editable)"}
                  </div>
                  <p className="mt-1 leading-relaxed">
                    {defaultAccess === "HIDDEN"
                      ? "Employees with this role will NOT see this workbook in the workspace, and cannot access it via direct URL or API."
                      : defaultAccess === "VIEW"
                      ? "Employees with this role will see this workbook in the workspace and can view all its sheets in read-only mode (unless individual worksheet overrides are configured)."
                      : "Employees with this role will see this workbook in the workspace and can edit sheets in this workbook."}
                  </p>
                </div>
              </div>

              {/* Worksheets overview */}
              {worksheets.length > 0 && (
                <div className="pt-2">
                  <div className="text-xs font-bold text-[#5c647a] uppercase tracking-wider mb-2">
                    Worksheets in this Workbook ({worksheets.length}):
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {worksheets.map(sh => (
                      <button
                        key={sh.id}
                        type="button"
                        onClick={() => setSelWorksheet(sh.id)}
                        className="bg-[#f8f9ff] hover:bg-[#edf2ff] border border-[#e2e7ff] text-[#131b2e] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
                      >
                        <span>📋 {sh.name}</span>
                        <span className="text-[10px] text-[#0052cc] underline">Configure Sheet Rules →</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Step 2: Visual Column Access Control Table */}
        {selWorksheet && (
          <div className="p-6 space-y-8 bg-[#fbfcff]">
            {/* Top Toolbar: Default Access & Legend */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 bg-white border border-[#e2e7ff] rounded-2xl shadow-sm">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs font-bold text-[#131b2e] uppercase tracking-wider">Default Sheet Access:</span>
                <div className="flex items-center gap-1.5 bg-[#f8f9ff] border border-[#e2e7ff] p-1 rounded-xl">
                  {ACCESS_LEVELS.map(lvl => {
                    const isSel = defaultAccess === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setDefaultAccess(lvl)}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                          isSel
                            ? lvl === "EDIT"
                              ? "bg-emerald-600 text-white shadow-sm"
                              : lvl === "VIEW"
                              ? "bg-blue-600 text-white shadow-sm"
                              : "bg-rose-600 text-white shadow-sm"
                            : "text-[#5c647a] hover:text-[#131b2e]"
                        }`}
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
                <span className="text-xs text-[#757b90] italic">
                  (Unconfigured columns inherit this default)
                </span>
              </div>

              {/* Bulk Actions */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAllColumns("VIEW")}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
                >
                  Set All VIEW
                </button>
                <button
                  type="button"
                  onClick={() => setAllColumns("EDIT")}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors"
                >
                  Set All EDIT
                </button>
                <button
                  type="button"
                  onClick={() => setAllColumns("HIDDEN")}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 transition-colors"
                >
                  Set All HIDDEN
                </button>
              </div>
            </div>

            {/* REAL COLUMN HEADERS ACCESS LIST */}
            {loadingSheetPreview ? (
              <div className="p-12 text-center text-[#757b90] text-sm">Inspecting live worksheet structure...</div>
            ) : sheetPreview && sheetPreview.columns.length > 0 ? (
              <div className="space-y-6">
                {/* Part 2: Simplified Visual Column Access Matrix */}
                <div className="bg-white border border-[#e2e7ff] rounded-2xl overflow-hidden shadow-sm">
                  <div className="p-4 bg-[#f8f9ff] border-b border-[#e2e7ff] flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#131b2e] uppercase tracking-wider flex items-center gap-2">
                      <span>📋</span> Column Access Configuration (Real Headers)
                    </h3>
                    <span className="text-xs text-[#5c647a]">
                      {sheetPreview.columns.length} columns detected from PostgreSQL
                    </span>
                  </div>

                  <div className="divide-y divide-[#f0f3ff]">
                    {sheetPreview.columns.map(col => {
                      const effAccess = columnAccessMap[col.index] || defaultAccess;
                      const colors = ACCESS_COLORS[effAccess];
                      const icon = effAccess === "EDIT" ? "✎" : effAccess === "VIEW" ? "🔒" : "🚫";

                      return (
                        <div
                          key={col.index}
                          className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#f8f9ff] transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <span className="w-10 h-10 rounded-xl bg-[#eef2ff] text-[#0052cc] font-mono font-bold text-sm flex items-center justify-center border border-[#e2e7ff]">
                              {col.letter}
                            </span>
                            <div>
                              <div className="text-sm font-extrabold text-[#131b2e] flex items-center gap-2">
                                <span>{col.header}</span>
                                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${colors.badge}`}>
                                  {icon} {effAccess}
                                </span>
                              </div>
                              <p className="text-xs text-[#757b90] mt-0.5 font-mono">
                                Column Index {col.index} • {effAccess === "VIEW" ? "Visible to employee (read-only)" : effAccess === "EDIT" ? "Visible and editable by employee" : "Completely hidden from employee (not sent)"}
                              </p>
                            </div>
                          </div>

                          {/* 3-Button Segmented Selector */}
                          <div className="flex items-center gap-1.5 bg-[#f8f9ff] border border-[#e2e7ff] p-1 rounded-xl">
                            <button
                              type="button"
                              onClick={() => setColAccess(col.index, "VIEW")}
                              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                                effAccess === "VIEW"
                                  ? "bg-blue-600 text-white shadow-sm"
                                  : "text-[#5c647a] hover:text-[#131b2e]"
                              }`}
                            >
                              <span>🔒</span> VIEW
                            </button>

                            <button
                              type="button"
                              onClick={() => setColAccess(col.index, "EDIT")}
                              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                                effAccess === "EDIT"
                                  ? "bg-emerald-600 text-white shadow-sm"
                                  : "text-[#5c647a] hover:text-[#131b2e]"
                              }`}
                            >
                              <span>✎</span> EDIT
                            </button>

                            <button
                              type="button"
                              onClick={() => setColAccess(col.index, "HIDDEN")}
                              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                                effAccess === "HIDDEN"
                                  ? "bg-rose-600 text-white shadow-sm"
                                  : "text-[#5c647a] hover:text-[#131b2e]"
                              }`}
                            >
                              <span>🚫</span> HIDDEN
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Live Data Matrix Preview */}
                <div className="bg-white border border-[#e2e7ff] rounded-2xl overflow-hidden shadow-sm">
                  <div className="p-4 bg-[#f8f9ff] border-b border-[#e2e7ff]">
                    <h3 className="text-sm font-bold text-[#131b2e] uppercase tracking-wider flex items-center gap-2">
                      <span>🔍</span> Live Spreadsheet Matrix Preview
                    </h3>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse min-w-[700px]">
                      <thead>
                        <tr className="bg-[#f8f9ff] border-b border-[#e2e7ff]">
                          <th className="px-4 py-3 font-bold text-[#5c647a] w-16 text-center border-r border-[#e2e7ff]">
                            #
                          </th>
                          {sheetPreview.columns.map(col => {
                            const effAccess = columnAccessMap[col.index] || defaultAccess;
                            const colors = ACCESS_COLORS[effAccess];
                            return (
                              <th
                                key={col.index}
                                className={`px-4 py-3 font-bold border-r border-[#e2e7ff] min-w-[160px] ${colors.bg}`}
                              >
                                <div className="text-[10px] text-[#757b90] font-mono">Col {col.letter}</div>
                                <div className="text-xs font-extrabold text-[#131b2e] truncate">{col.header}</div>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f0f3ff] font-mono text-xs">
                        {sheetPreview.sampleRows.map(sRow => (
                          <tr key={sRow.rowIndex} className="hover:bg-slate-50 transition-colors">
                            <td className="px-4 py-2.5 text-center text-[#757b90] font-semibold border-r border-[#e2e7ff] bg-[#f8f9ff]">
                              Row {sRow.rowIndex}
                            </td>
                            {sheetPreview.columns.map(col => {
                              const effAccess = columnAccessMap[col.index] || defaultAccess;
                              const cellData = sRow.cells[col.index];
                              const isHidden = effAccess === "HIDDEN";

                              return (
                                <td
                                  key={col.index}
                                  className={`px-4 py-2.5 border-r border-[#e2e7ff] ${
                                    isHidden
                                      ? "bg-rose-50/40 text-rose-500 italic line-through"
                                      : effAccess === "EDIT"
                                      ? "bg-emerald-50/30 text-emerald-800 font-medium"
                                      : "text-[#131b2e]"
                                  }`}
                                >
                                  {isHidden ? (
                                    <span className="text-[11px] text-rose-600 font-semibold">🚫 [Hidden]</span>
                                  ) : effAccess === "VIEW" ? (
                                    <span>🔒 {cellData?.displayValue || "—"}</span>
                                  ) : (
                                    <span>✎ {cellData?.displayValue || "—"}</span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Advanced Permission Rules: Row & Cell Exceptions */}
                <div className="bg-white border border-[#e2e7ff] rounded-2xl overflow-hidden shadow-sm">
                  <button
                    type="button"
                    onClick={() => setShowAdvanced(prev => !prev)}
                    className="w-full p-4 bg-[#f8f9ff] border-b border-[#e2e7ff] flex items-center justify-between hover:bg-[#f0f3ff] transition-colors text-left"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#131b2e] uppercase tracking-wider">
                        ⚙️ Advanced Rules: Row Ranges & Cell Overrides
                      </span>
                      {(rowRules.length > 0 || cellExceptions.length > 0) && (
                        <span className="px-2 py-0.5 rounded-full bg-[#0052cc] text-white text-[10px] font-bold">
                          {rowRules.length + cellExceptions.length} active
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-[#0052cc] font-bold">
                      {showAdvanced ? "Hide Advanced Rules ▲" : "Show Advanced Rules ▼"}
                    </span>
                  </button>

                  {showAdvanced && (
                    <div className="p-6 space-y-6">
                      {/* Row Rules Section */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <h4 className="text-xs font-bold text-[#131b2e] uppercase tracking-wider">
                              Row Range Rules ({rowRules.length})
                            </h4>
                            <p className="text-[11px] text-[#5c647a]">
                              Apply permission rules to specific row spans (e.g. protect header rows or manager summary rows)
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={addRowRule}
                            className="px-3 py-1.5 rounded-lg bg-[#eef2ff] hover:bg-[#dfe7ff] text-[#0052cc] text-xs font-bold transition-colors flex items-center gap-1"
                          >
                            <span>+</span> Add Row Rule
                          </button>
                        </div>

                        {rowRules.length === 0 ? (
                          <div className="p-4 rounded-xl bg-[#f8f9ff] border border-dashed border-[#c3c6d7] text-center text-xs text-[#757b90]">
                            No row range rules configured. All rows inherit their column access level.
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {rowRules.map((rRule, idx) => (
                              <div
                                key={idx}
                                className="flex flex-wrap items-center gap-3 p-3 bg-[#f8f9ff] rounded-xl border border-[#e2e7ff] text-xs"
                              >
                                <span className="font-bold text-[#131b2e]">Rows</span>
                                <div className="flex items-center gap-1.5 font-mono">
                                  <span>From:</span>
                                  <input
                                    type="number"
                                    min={1}
                                    value={rRule.start}
                                    onChange={e => {
                                      const val = parseInt(e.target.value, 10) || 1;
                                      setRowRules(prev => prev.map((r, i) => i === idx ? { ...r, start: val } : r));
                                    }}
                                    className="w-16 px-2 py-1 bg-white border border-[#c3c6d7] rounded-lg text-center"
                                  />
                                  <span>To:</span>
                                  <input
                                    type="number"
                                    min={rRule.start}
                                    value={rRule.end}
                                    onChange={e => {
                                      const val = parseInt(e.target.value, 10) || rRule.start;
                                      setRowRules(prev => prev.map((r, i) => i === idx ? { ...r, end: val } : r));
                                    }}
                                    className="w-16 px-2 py-1 bg-white border border-[#c3c6d7] rounded-lg text-center"
                                  />
                                </div>
                                <span className="text-[#5c647a]">Access:</span>
                                <div className="flex items-center gap-1">
                                  {ACCESS_LEVELS.map(lvl => (
                                    <button
                                      key={lvl}
                                      type="button"
                                      onClick={() => {
                                        setRowRules(prev => prev.map((r, i) => i === idx ? { ...r, access: lvl } : r));
                                      }}
                                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
                                        rRule.access === lvl
                                          ? lvl === "EDIT"
                                            ? "bg-emerald-600 text-white shadow-sm"
                                            : lvl === "VIEW"
                                            ? "bg-blue-600 text-white shadow-sm"
                                            : "bg-rose-600 text-white shadow-sm"
                                          : "bg-white text-[#5c647a] border border-[#e2e7ff]"
                                      }`}
                                    >
                                      {lvl}
                                    </button>
                                  ))}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setRowRules(prev => prev.filter((_, i) => i !== idx))}
                                  className="ml-auto text-rose-500 hover:text-rose-700 text-xs font-bold"
                                >
                                  Remove
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Cell Exceptions Section */}
                      <div className="space-y-3 pt-4 border-t border-[#e2e7ff]">
                        <div>
                          <h4 className="text-xs font-bold text-[#131b2e] uppercase tracking-wider">
                            Individual Cell Overrides ({cellExceptions.length})
                          </h4>
                          <p className="text-[11px] text-[#5c647a]">
                            Pinpoint exact cells to override both column and row access (highest precedence)
                          </p>
                        </div>

                        {/* Add Cell Exception Form */}
                        <div className="flex flex-wrap items-center gap-2.5">
                          <input
                            type="text"
                            placeholder="Cell (e.g. A1, D10)"
                            value={newCellCoord}
                            onChange={e => setNewCellCoord(e.target.value)}
                            className="w-32 px-3 py-1.5 text-xs font-mono bg-white border border-[#c3c6d7] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0052cc]"
                          />
                          <div className="flex items-center gap-1">
                            {ACCESS_LEVELS.map(lvl => (
                              <button
                                key={lvl}
                                type="button"
                                onClick={() => setNewCellAccess(lvl)}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
                                  newCellAccess === lvl
                                    ? lvl === "EDIT"
                                      ? "bg-emerald-600 text-white shadow-sm"
                                      : lvl === "VIEW"
                                      ? "bg-blue-600 text-white shadow-sm"
                                      : "bg-rose-600 text-white shadow-sm"
                                    : "bg-white text-[#5c647a] border border-[#e2e7ff]"
                                }`}
                              >
                                {lvl}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={addCellException}
                            className="px-3 py-1.5 bg-[#0052cc] hover:bg-[#0043a8] text-white rounded-lg text-xs font-bold transition-colors"
                          >
                            + Add Exception
                          </button>
                        </div>

                        {/* List Active Cell Exceptions */}
                        {cellExceptions.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-2">
                            {cellExceptions.map((cEx, idx) => {
                              // Convert 0-indexed row/col to letter/number
                              let colLetter = "";
                              let n = cEx.col + 1;
                              while (n > 0) {
                                const rem = (n - 1) % 26;
                                colLetter = String.fromCharCode(65 + rem) + colLetter;
                                n = Math.floor((n - 1) / 26);
                              }
                              const cellLabel = `${colLetter}${cEx.row + 1}`;
                              const colors = ACCESS_COLORS[cEx.access];

                              return (
                                <div
                                  key={idx}
                                  className={`flex items-center gap-2 px-2.5 py-1 rounded-lg border text-xs font-mono font-bold ${colors.badge}`}
                                >
                                  <span>{cellLabel} → {cEx.access}</span>
                                  <button
                                    type="button"
                                    onClick={() => setCellExceptions(prev => prev.filter((_, i) => i !== idx))}
                                    className="text-rose-500 hover:text-rose-700 ml-1 font-sans"
                                  >
                                    ×
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-[#757b90] text-sm">
                No column headers or data found in this worksheet.
              </div>
            )}
          </div>
        )}
      </div>)}

      {/* ========================================================================= */}
      {/* MEMBERS & SPREADSHEET ACCESS TAB */}
      {/* ========================================================================= */}
      {activeTab === "members" && (
        <div className="space-y-5">
          {/* Header */}
          <div className="bg-white border border-[#e2e7ff] rounded-2xl p-6 shadow-sm">
            <h2 className="text-base font-bold text-[#131b2e] flex items-center gap-2">
              <span>👥</span>
              <span>Members & Spreadsheet Access — Who Can See What</span>
            </h2>
            <p className="text-xs text-[#5c647a] mt-1">
              For each employee with this role, see exactly which workspaces and spreadsheets they can access. Direct spreadsheet restrictions (if configured per-employee) are shown with amber badges.
            </p>
          </div>

          {/* Workspace Filter */}
          {roleWorkspaces.length > 1 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-[#5c647a] uppercase tracking-wider">Filter by Workspace:</span>
              <button
                onClick={() => setMembersFilterWs("ALL")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border ${membersFilterWs === "ALL" ? "bg-[#0052cc] text-white border-[#0052cc]" : "bg-white text-[#505f76] border-[#e2e7ff] hover:bg-slate-50"}`}
              >
                All Workspaces
              </button>
              {roleWorkspaces.map((ws: any) => (
                <button
                  key={ws.id}
                  onClick={() => setMembersFilterWs(ws.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border ${membersFilterWs === ws.id ? "bg-[#0052cc] text-white border-[#0052cc]" : "bg-white text-[#505f76] border-[#e2e7ff] hover:bg-slate-50"}`}
                >
                  🗂️ {ws.name}
                </button>
              ))}
            </div>
          )}

          {/* Members Table */}
          {loadingMembers ? (
            <div className="p-12 text-center text-xs font-mono text-[#757b90] space-y-2">
              <div className="animate-spin h-6 w-6 border-2 border-[#0052cc] border-t-transparent rounded-full mx-auto" />
              <span>Loading member access data...</span>
            </div>
          ) : members.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-dashed border-[#c3c6d7] space-y-2">
              <span className="text-3xl">👥</span>
              <p className="text-sm font-bold text-[#131b2e]">No Members Assigned</p>
              <p className="text-xs text-[#757b90] max-w-sm mx-auto">
                No employees have been assigned this role yet. Go to Employees to assign this role.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-[#e2e7ff] rounded-2xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f8f9ff] border-b border-[#e2e7ff] text-[#5c647a] font-bold uppercase tracking-wider">
                      <th className="px-6 py-3.5">Employee</th>
                      <th className="px-6 py-3.5">Workspace</th>
                      <th className="px-6 py-3.5">Spreadsheet Access</th>
                      <th className="px-6 py-3.5">Access Mode</th>
                      <th className="px-6 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0f3ff]">
                    {members.map((member: any) =>
                      member.workspaceAccess
                        .filter((wa: any) => membersFilterWs === "ALL" || wa.workspaceId === membersFilterWs)
                        .map((wa: any) => (
                          <tr key={`${member.id}-${wa.workspaceId}`} className="hover:bg-slate-50/60 transition-colors">
                            {/* Employee */}
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-[#0052cc] to-[#4b8eff] text-white text-sm font-bold flex items-center justify-center flex-shrink-0 shadow-sm">
                                  {member.name.charAt(0).toUpperCase()}
                                </div>
                                <div>
                                  <div className="font-bold text-[#131b2e]">{member.name}</div>
                                  <div className="text-[11px] text-[#757b90] font-mono">@{member.username}</div>
                                </div>
                              </div>
                            </td>

                            {/* Workspace */}
                            <td className="px-6 py-4">
                              <div className="font-bold text-[#131b2e] flex items-center gap-1">
                                <span>🗂️</span> {wa.workspaceName}
                              </div>
                              <div className="text-[11px] text-[#757b90] mt-0.5">{wa.totalWorkbooks} spreadsheet{wa.totalWorkbooks !== 1 ? "s" : ""} in workspace</div>
                            </td>

                            {/* Spreadsheets */}
                            <td className="px-6 py-4">
                              <div className="flex flex-wrap gap-1.5 max-w-xs">
                                {wa.accessibleWorkbooks.length === 0 ? (
                                  <span className="text-[#757b90] italic text-[11px]">No spreadsheets assigned</span>
                                ) : wa.accessibleWorkbooks.map((wb: any) => (
                                  <span
                                    key={wb.id}
                                    className="px-2.5 py-1 rounded-lg bg-[#eef2ff] text-[#0052cc] border border-[#c7d5ff] text-[11px] font-bold flex items-center gap-1"
                                  >
                                    <span>📄</span> {wb.name}
                                  </span>
                                ))}
                              </div>
                            </td>

                            {/* Access Mode */}
                            <td className="px-6 py-4">
                              {wa.isRestricted ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                  🔒 Restricted Access
                                  <span className="font-normal text-amber-700">({wa.accessibleWorkbooks.length} of {wa.totalWorkbooks})</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                  ✅ Full Workspace Access
                                </span>
                              )}
                            </td>

                            {/* Actions */}
                            <td className="px-6 py-4 text-right">
                              <a
                                href={`/admin/employees/${member.id}?tab=spreadsheets`}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#e2e7ff] hover:bg-[#f2f3ff] text-[#0052cc] text-xs font-bold transition-colors shadow-sm"
                              >
                                ✏️ Edit Access
                              </a>
                            </td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
