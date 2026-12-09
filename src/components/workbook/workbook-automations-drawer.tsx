"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Zap,
  Play,
  Search,
  CheckCircle2,
  AlertTriangle,
  Mail,
  Copy,
  Plus,
  Trash2,
  Check,
  RefreshCw,
  X,
  ExternalLink,
  Layers,
  FileSpreadsheet,
  Clock,
  Sparkles,
  ChevronRight,
  Code,
  ShieldAlert,
} from "lucide-react";
import { WorkbookAutomationRule } from "@/lib/persistence/automations/automations-storage.service";
import { NoteSearchResult, PackingListReminderReport } from "@/lib/persistence/automations/workbook-automations";

interface WorkbookAutomationsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  workbookId: string;
  activeSheetId?: string;
  isAdmin?: boolean;
  onSelectCell?: (sheetId: string, row: number, col: number) => void;
  onRunComplete?: () => void;
}

export function WorkbookAutomationsDrawer({
  isOpen,
  onClose,
  workbookId,
  activeSheetId,
  isAdmin = false,
  onSelectCell,
  onRunComplete,
}: WorkbookAutomationsDrawerProps) {
  const [activeTab, setActiveTab] = useState<"active" | "search-notes" | "packing-list" | "custom-scripts">("active");

  // State
  const [automations, setAutomations] = useState<WorkbookAutomationRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [runningAll, setRunningAll] = useState(false);
  const [runResultMsg, setRunResultMsg] = useState<string | null>(null);

  // Search in Notes State
  const [noteSearchQuery, setNoteSearchQuery] = useState("(by auto script)");
  const [searchingNotes, setSearchingNotes] = useState(false);
  const [noteSearchResults, setNoteSearchResults] = useState<NoteSearchResult[]>([]);
  const [hasSearchedNotes, setHasSearchedNotes] = useState(false);

  // Packing List Reminder State
  const [loadingPL, setLoadingPL] = useState(false);
  const [plReport, setPlReport] = useState<PackingListReminderReport | null>(null);
  const [copiedPL, setCopiedPL] = useState(false);
  const [sendingPL, setSendingPL] = useState(false);
  const [plSentMsg, setPlSentMsg] = useState<string | null>(null);

  // Duplicate Check Audit State
  const [auditingDuplicates, setAuditingDuplicates] = useState(false);
  const [duplicateAuditData, setDuplicateAuditData] = useState<any>(null);

  // Formula Repair State
  const [repairingFormulas, setRepairingFormulas] = useState(false);
  const [repairMsg, setRepairMsg] = useState<string | null>(null);

  // Custom Script Form State
  const [showAddForm, setShowAddForm] = useState(false);
  const [newRuleName, setNewRuleName] = useState("");
  const [newRuleDescription, setNewRuleDescription] = useState("");
  const [newRuleSheet, setNewRuleSheet] = useState("Purchase Orders");
  const [newRuleTriggerCol, setNewRuleTriggerCol] = useState("");
  const [newRuleActionType, setNewRuleActionType] = useState<string>("PRICE_LIST_UPDATE");
  const [newRuleScriptCode, setNewRuleScriptCode] = useState("");
  const [savingRule, setSavingRule] = useState(false);

  // Fetch automations list
  const fetchAutomations = useCallback(async () => {
    if (!workbookId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/persistence/workbooks/${workbookId}/automations`);
      const json = await res.json();
      if (json.success && json.data?.automations) {
        setAutomations(json.data.automations);
      }
    } catch (err) {
      console.warn("Failed to load automations:", err);
    } finally {
      setLoading(false);
    }
  }, [workbookId]);

  useEffect(() => {
    if (isOpen) {
      fetchAutomations();
    }
  }, [isOpen, fetchAutomations]);

  // Toggle automation enabled
  const handleToggle = async (ruleId: string, currentEnabled: boolean) => {
    try {
      const res = await fetch(`/api/persistence/workbooks/${workbookId}/automations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle", ruleId, enabled: !currentEnabled }),
      });
      const json = await res.json();
      if (json.success) {
        setAutomations((prev) =>
          prev.map((r) => (r.id === ruleId ? { ...r, enabled: !currentEnabled } : r))
        );
      }
    } catch (err) {
      console.error("Failed to toggle automation:", err);
    }
  };

  // Run all automations on demand
  const handleRunAll = async () => {
    setRunningAll(true);
    setRunResultMsg(null);
    try {
      const res = await fetch(`/api/persistence/workbooks/${workbookId}/automations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run-all" }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        const summary = json.data.summary || [];
        setRunResultMsg(
          summary.length > 0
            ? `Completed: ${summary.join(" • ")}`
            : "All automations evaluated. Spreadsheet is completely up to date!"
        );
        if (onRunComplete) onRunComplete();
      } else {
        setRunResultMsg(json.error || "Execution completed with no changes.");
      }
    } catch (err: any) {
      setRunResultMsg(`Error running automations: ${err.message}`);
    } finally {
      setRunningAll(false);
      setTimeout(() => setRunResultMsg(null), 5000);
    }
  };

  // Search Notes
  const handleSearchNotes = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSearchingNotes(true);
    setHasSearchedNotes(true);
    try {
      const q = encodeURIComponent(noteSearchQuery.trim());
      const res = await fetch(`/api/persistence/workbooks/${workbookId}/automations?action=search-notes&query=${q}`);
      const json = await res.json();
      if (json.success && json.data?.results) {
        setNoteSearchResults(json.data.results);
      } else {
        setNoteSearchResults([]);
      }
    } catch (err) {
      console.error("Failed to search notes:", err);
      setNoteSearchResults([]);
    } finally {
      setSearchingNotes(false);
    }
  };

  // Load Packing List Reminder Report
  const handleLoadPackingList = async () => {
    setLoadingPL(true);
    try {
      const res = await fetch(`/api/persistence/workbooks/${workbookId}/automations?action=packing-list`);
      const json = await res.json();
      if (json.success && json.data) {
        setPlReport(json.data);
      }
    } catch (err) {
      console.error("Failed to load PL reminder:", err);
    } finally {
      setLoadingPL(false);
    }
  };

  // Copy PL report text
  const handleCopyPL = () => {
    if (!plReport?.formattedEmailBody) return;
    navigator.clipboard.writeText(plReport.formattedEmailBody);
    setCopiedPL(true);
    setTimeout(() => setCopiedPL(false), 2500);
  };

  // Send PL reminder
  const handleSendPL = async () => {
    setSendingPL(true);
    setPlSentMsg(null);
    try {
      const res = await fetch(`/api/persistence/workbooks/${workbookId}/automations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send-pl-reminder" }),
      });
      const json = await res.json();
      if (json.success) {
        setPlSentMsg(json.message || "Reminder logged and dispatched successfully!");
      } else {
        setPlSentMsg(json.error || "Failed to dispatch reminder.");
      }
    } catch (err: any) {
      setPlSentMsg(`Error: ${err.message}`);
    } finally {
      setSendingPL(false);
      setTimeout(() => setPlSentMsg(null), 4000);
    }
  };

  // Audit Duplicates
  const handleAuditDuplicates = async () => {
    setAuditingDuplicates(true);
    try {
      const res = await fetch(`/api/persistence/workbooks/${workbookId}/automations?action=audit-duplicates`);
      const json = await res.json();
      if (json.success && json.data) {
        setDuplicateAuditData(json.data);
      }
    } catch (err) {
      console.error("Failed to audit duplicates:", err);
    } finally {
      setAuditingDuplicates(false);
    }
  };

  // 1-Click Repair Broken #REF! and #NAME? Formulas
  const handleRepairFormulas = async () => {
    setRepairingFormulas(true);
    setRepairMsg(null);
    try {
      const res = await fetch(`/api/persistence/workbooks/${workbookId}/automations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "repair-formulas" }),
      });
      const json = await res.json();
      if (json.success) {
        setRepairMsg(json.message || "Repaired broken cells successfully!");
        if (onRunComplete) onRunComplete();
      } else {
        setRepairMsg(json.error || "Failed to repair formulas.");
      }
    } catch (err: any) {
      setRepairMsg(`Error: ${err.message}`);
    } finally {
      setRepairingFormulas(false);
    }
  };

  // Save Custom Automation
  const handleSaveCustomRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRuleName.trim()) return;
    setSavingRule(true);
    try {
      const res = await fetch(`/api/persistence/workbooks/${workbookId}/automations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          name: newRuleName.trim(),
          description: newRuleDescription.trim(),
          targetSheet: newRuleSheet.trim() || "*",
          triggerType: "ON_EDIT",
          config: {
            triggerColumn: newRuleTriggerCol.trim(),
            actionType: newRuleActionType,
          },
          scriptCode: newRuleScriptCode,
          enabled: true,
        }),
      });
      const json = await res.json();
      if (json.success) {
        await fetchAutomations();
        setShowAddForm(false);
        setNewRuleName("");
        setNewRuleDescription("");
        setNewRuleTriggerCol("");
        setNewRuleScriptCode("");
      }
    } catch (err) {
      console.error("Failed to save custom rule:", err);
    } finally {
      setSavingRule(false);
    }
  };

  // Delete Custom Rule
  const handleDeleteRule = async (ruleId: string) => {
    if (!confirm("Are you sure you want to delete this custom automation?")) return;
    try {
      const res = await fetch(`/api/persistence/workbooks/${workbookId}/automations?automationId=${ruleId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (json.success) {
        setAutomations((prev) => prev.filter((r) => r.id !== ruleId));
      }
    } catch (err) {
      console.error("Failed to delete rule:", err);
    }
  };

  if (!isOpen) return null;

  return (
    <aside
      aria-label="Automations Sidebar"
      className="fixed top-14 right-0 bottom-0 w-[500px] max-w-full bg-white border-l border-[#e2e7ff] shadow-2xl z-40 flex flex-col animate-in slide-in-from-right duration-200"
    >
      {/* Drawer Header */}
      <div className="p-4 border-b border-[#e2e7ff] flex items-center justify-between bg-gradient-to-r from-[#f8f9ff] to-white">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center font-bold">
            <Zap className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#131b2e] flex items-center gap-1.5">
              <span>AppScripts & Automations</span>
              <span className="text-[10px] bg-amber-100 text-amber-800 font-mono px-1.5 py-0.2 rounded-full font-bold">
                Auto
              </span>
            </h3>
            <p className="text-[11px] text-[#505f76]">Google Sheets automated business triggers</p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-[#737686] hover:text-[#131b2e] hover:bg-[#f2f3ff] transition-colors"
          title="Close automations drawer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center border-b border-[#e2e7ff] bg-[#faf8ff] px-2 text-xs font-semibold">
        <button
          onClick={() => setActiveTab("active")}
          className={`flex items-center gap-1.5 py-2.5 px-3 border-b-2 transition-colors ${
            activeTab === "active"
              ? "border-[#004ac6] text-[#004ac6] font-bold"
              : "border-transparent text-[#505f76] hover:text-[#131b2e]"
          }`}
        >
          <Zap className="h-3.5 w-3.5" />
          <span>Active Triggers</span>
        </button>

        <button
          onClick={() => {
            setActiveTab("search-notes");
            if (!hasSearchedNotes) handleSearchNotes();
          }}
          className={`flex items-center gap-1.5 py-2.5 px-3 border-b-2 transition-colors ${
            activeTab === "search-notes"
              ? "border-[#004ac6] text-[#004ac6] font-bold"
              : "border-transparent text-[#505f76] hover:text-[#131b2e]"
          }`}
        >
          <Search className="h-3.5 w-3.5" />
          <span>Search in Notes</span>
        </button>

        <button
          onClick={() => {
            setActiveTab("packing-list");
            if (!plReport) handleLoadPackingList();
          }}
          className={`flex items-center gap-1.5 py-2.5 px-3 border-b-2 transition-colors ${
            activeTab === "packing-list"
              ? "border-[#004ac6] text-[#004ac6] font-bold"
              : "border-transparent text-[#505f76] hover:text-[#131b2e]"
          }`}
        >
          <Mail className="h-3.5 w-3.5" />
          <span>PL Reminder</span>
        </button>

        <button
          onClick={() => setActiveTab("custom-scripts")}
          className={`flex items-center gap-1.5 py-2.5 px-3 border-b-2 transition-colors ${
            activeTab === "custom-scripts"
              ? "border-[#004ac6] text-[#004ac6] font-bold"
              : "border-transparent text-[#505f76] hover:text-[#131b2e]"
          }`}
        >
          <Code className="h-3.5 w-3.5" />
          <span>Custom Scripts</span>
        </button>
      </div>

      {/* Drawer Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* ========================================================================= */}
        {/* TAB 1: ACTIVE AUTOMATIONS                                                 */}
        {/* ========================================================================= */}
        {activeTab === "active" && (
          <div className="space-y-4">
            {/* Formula Health & 1-Click Error Repair */}
            <div className="bg-[#fff9fa] border border-rose-200/80 rounded-xl p-3.5 space-y-2 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-[#131b2e] flex items-center gap-1.5">
                    <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                    <span>Formula Health & Error Repair</span>
                  </p>
                  <p className="text-[11px] text-[#505f76]">Scan sheet for broken #REF! or #NAME? errors and auto-repair</p>
                </div>

                <button
                  type="button"
                  onClick={handleRepairFormulas}
                  disabled={repairingFormulas}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
                  title="Scan and auto-repair broken cell formulas across the sheet"
                >
                  <RefreshCw className={`h-3 w-3 ${repairingFormulas ? "animate-spin" : ""}`} />
                  <span>{repairingFormulas ? "Repairing..." : "Repair #REF!"}</span>
                </button>
              </div>

              {repairMsg && (
                <div className="p-2.5 rounded-lg text-xs bg-white border border-rose-200 text-rose-800 font-medium animate-in fade-in flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{repairMsg}</span>
                </div>
              )}
            </div>

            {/* Run All Bar */}
            <div className="bg-gradient-to-r from-amber-50 to-blue-50 border border-amber-200/70 rounded-xl p-3.5 flex items-center justify-between shadow-sm">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-[#131b2e] flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                  <span>Execute All Rules</span>
                </p>
                <p className="text-[11px] text-[#505f76]">Run full audit & sync across all rows</p>
              </div>

              <button
                onClick={handleRunAll}
                disabled={runningAll}
                className="px-3.5 py-1.5 rounded-lg bg-[#004ac6] hover:bg-[#003da8] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
              >
                <Play className={`h-3 w-3 ${runningAll ? "animate-spin" : ""}`} />
                <span>{runningAll ? "Running..." : "Run Now"}</span>
              </button>
            </div>

            {runResultMsg && (
              <div className="p-3 rounded-lg text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium animate-in fade-in flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{runResultMsg}</span>
              </div>
            )}

            {/* Automations List */}
            <div className="space-y-3">
              <h4 className="text-[11px] font-bold text-[#737686] uppercase tracking-wider px-1">
                Configured onEdit Triggers
              </h4>

              {loading ? (
                <div className="p-6 text-center text-xs text-[#737686]">
                  <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-[#004ac6]" />
                  Loading automations...
                </div>
              ) : (
                automations.map((rule) => (
                  <div
                    key={rule.id}
                    className={`p-3.5 rounded-xl border transition-all ${
                      rule.enabled
                        ? "bg-white border-[#e2e7ff] shadow-sm hover:border-[#004ac6]/40"
                        : "bg-slate-50 border-slate-200 opacity-60"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-[#131b2e]">{rule.name}</span>
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold ${
                              rule.enabled
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {rule.enabled ? "Active" : "Disabled"}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#505f76] leading-relaxed">{rule.description}</p>
                        <div className="flex items-center gap-2 text-[10px] text-[#737686] pt-1">
                          <span className="bg-[#f2f3ff] px-2 py-0.5 rounded text-[#004ac6] font-mono font-medium">
                            Sheet: {rule.targetSheet}
                          </span>
                          {rule.config?.triggerColumn && (
                            <span className="bg-[#f2f3ff] px-2 py-0.5 rounded text-[#505f76] font-mono">
                              Trigger: {rule.config.triggerColumn}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {rule.name.includes("Duplicate") && (
                          <button
                            onClick={handleAuditDuplicates}
                            disabled={auditingDuplicates}
                            className="p-1.5 rounded-lg text-xs bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition-colors font-bold"
                            title="Audit duplicates now"
                          >
                            {auditingDuplicates ? "..." : "Audit"}
                          </button>
                        )}

                        <button
                          onClick={() => handleToggle(rule.id, rule.enabled)}
                          className={`w-10 h-5 rounded-full transition-colors relative flex items-center px-0.5 ${
                            rule.enabled ? "bg-[#004ac6]" : "bg-slate-300"
                          }`}
                          title={rule.enabled ? "Disable this automation" : "Enable this automation"}
                        >
                          <div
                            className={`w-4 h-4 rounded-full bg-white transition-transform ${
                              rule.enabled ? "translate-x-5" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Duplicate Audit Results if triggered */}
            {duplicateAuditData && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs space-y-2 animate-in fade-in">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-rose-900 flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4 text-rose-600" />
                    Duplicate Range Audit
                  </span>
                  <button
                    onClick={() => setDuplicateAuditData(null)}
                    className="text-rose-600 hover:text-rose-900 text-[10px] font-bold"
                  >
                    Close
                  </button>
                </div>
                {duplicateAuditData.duplicateRows.length > 0 ? (
                  <div>
                    <p className="text-rose-800">
                      Found {duplicateAuditData.duplicateRows.length} rows with overlapping model ranges (flagged with
                      red background):
                    </p>
                    <p className="font-mono text-rose-900 font-bold mt-1">
                      Rows: {duplicateAuditData.duplicateRows.map((r: number) => r + 1).join(", ")}
                    </p>
                  </div>
                ) : (
                  <p className="text-emerald-700 font-medium">✅ No duplicate model ranges detected.</p>
                )}
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: SEARCH IN NOTES                                                    */}
        {/* ========================================================================= */}
        {activeTab === "search-notes" && (
          <div className="space-y-4">
            <div className="bg-[#f8f9ff] border border-[#e2e7ff] rounded-xl p-3.5 space-y-2">
              <p className="text-xs font-bold text-[#131b2e]">Search across all cell notes</p>
              <p className="text-[11px] text-[#505f76]">
                Searches cell notes across &quot;Purchase Orders&quot;, &quot;Model No. Chart&quot;, and other sheets.
              </p>

              <form onSubmit={handleSearchNotes} className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={noteSearchQuery}
                  onChange={(e) => setNoteSearchQuery(e.target.value)}
                  placeholder="e.g. (by auto script) or sub brand"
                  className="flex-1 px-3 py-1.5 rounded-lg border border-[#c3c6d7] text-xs focus:outline-none focus:ring-2 focus:ring-[#004ac6] bg-white text-[#131b2e]"
                />
                <button
                  type="submit"
                  disabled={searchingNotes}
                  className="px-3.5 py-1.5 rounded-lg bg-[#004ac6] hover:bg-[#003da8] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
                >
                  <Search className="h-3 w-3" />
                  <span>{searchingNotes ? "..." : "Search"}</span>
                </button>
              </form>
            </div>

            {/* Results List */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h4 className="text-[11px] font-bold text-[#737686] uppercase tracking-wider">
                  Notes Found ({noteSearchResults.length})
                </h4>
              </div>

              {noteSearchResults.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#737686] bg-slate-50 border border-slate-200 rounded-xl">
                  {hasSearchedNotes ? "No notes matching this keyword found." : "Search to display cell notes."}
                </div>
              ) : (
                noteSearchResults.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-white border border-[#e2e7ff] rounded-xl shadow-sm space-y-1.5 hover:border-[#004ac6]/40 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold bg-[#f2f3ff] text-[#004ac6] border border-[#c3c6d7]/50 px-2 py-0.5 rounded font-mono">
                          {item.sheetName}
                        </span>
                        <span className="text-xs font-bold text-[#131b2e] font-mono">Cell {item.cellRef}</span>
                      </div>

                      {onSelectCell && (
                        <button
                          onClick={() => onSelectCell(item.sheetId, item.row, item.col)}
                          className="text-[11px] font-bold text-[#004ac6] hover:underline flex items-center gap-1"
                        >
                          <span>Jump to cell</span>
                          <ChevronRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    <pre className="text-[11px] text-[#505f76] bg-[#faf8ff] p-2 rounded-lg font-mono whitespace-pre-wrap leading-relaxed border border-[#e2e7ff]/60">
                      {item.note}
                    </pre>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 3: PACKING LIST REMINDER                                              */}
        {/* ========================================================================= */}
        {activeTab === "packing-list" && (
          <div className="space-y-4">
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-[#131b2e]">Packing List (PL) Reminder Audit</h4>
                  <p className="text-[11px] text-[#505f76]">
                    Orders in Ready/Partially/Fully Dispatched with missing Packing List link
                  </p>
                </div>
                <button
                  onClick={handleLoadPackingList}
                  disabled={loadingPL}
                  className="px-2.5 py-1 rounded-lg bg-white border border-[#c3c6d7] text-xs font-bold text-[#131b2e] hover:bg-[#f2f3ff] transition-colors"
                >
                  <RefreshCw className={`h-3 w-3 ${loadingPL ? "animate-spin" : ""}`} />
                </button>
              </div>

              {plReport && (
                <div className="flex items-center gap-2 pt-1">
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-xs font-bold">
                    {plReport.totalPending} Orders Pending
                  </span>
                  <span className="text-[11px] text-[#737686]">{plReport.date}</span>
                </div>
              )}
            </div>

            {plSentMsg && (
              <div className="p-3 rounded-lg text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium animate-in fade-in flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{plSentMsg}</span>
              </div>
            )}

            {/* Actions: Copy & Send */}
            {plReport && plReport.totalPending > 0 && (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyPL}
                  className="flex-1 py-1.5 px-3 rounded-lg border border-[#c3c6d7] bg-white hover:bg-[#f2f3ff] text-xs font-bold text-[#131b2e] flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                >
                  {copiedPL ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedPL ? "Copied to Clipboard!" : "Copy Report"}</span>
                </button>

                <button
                  onClick={handleSendPL}
                  disabled={sendingPL}
                  className="flex-1 py-1.5 px-3 rounded-lg bg-[#004ac6] hover:bg-[#003da8] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
                >
                  <Mail className={`h-3.5 w-3.5 ${sendingPL ? "animate-spin" : ""}`} />
                  <span>{sendingPL ? "Dispatching..." : "Dispatch Reminder"}</span>
                </button>
              </div>
            )}

            {/* Grouped Status Cards */}
            {loadingPL ? (
              <div className="p-6 text-center text-xs text-[#737686]">Auditing orders for Packing List...</div>
            ) : plReport ? (
              <div className="space-y-3">
                {Object.entries(plReport.grouped).map(([statusName, items]) => {
                  if (items.length === 0) return null;
                  return (
                    <div key={statusName} className="bg-white border border-[#e2e7ff] rounded-xl overflow-hidden shadow-sm">
                      <div className="bg-[#f8f9ff] px-3.5 py-2 border-b border-[#e2e7ff] flex items-center justify-between">
                        <span className="text-xs font-bold text-[#131b2e] uppercase tracking-wide">
                          {statusName} ({items.length})
                        </span>
                      </div>
                      <div className="divide-y divide-[#e2e7ff]/60">
                        {items.map((item, idx) => (
                          <div key={idx} className="p-3 text-xs flex items-center justify-between hover:bg-[#faf8ff]">
                            <div className="space-y-0.5">
                              <p className="font-bold text-[#131b2e]">
                                {idx + 1}. Sub Brand: <span className="text-[#004ac6]">{item.subBrand}</span>
                              </p>
                              <p className="text-[11px] text-[#505f76] font-mono">Model: {item.model}</p>
                            </div>
                            <span className="text-[11px] font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                              Row {item.row}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}

                {plReport.totalPending === 0 && (
                  <div className="p-6 text-center text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl font-medium">
                    ✅ All dispatched orders have packing list links! No reminders required.
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 4: CUSTOM SCRIPTS & CONFIGURATOR (FOR ADMIN)                           */}
        {/* ========================================================================= */}
        {activeTab === "custom-scripts" && (
          <div className="space-y-4">
            <div className="bg-[#f8f9ff] border border-[#e2e7ff] rounded-xl p-3.5 flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-[#131b2e]">Workbook Script Configurator</h4>
                <p className="text-[11px] text-[#505f76]">Define custom triggers and JavaScript logic for any sheet</p>
              </div>

              {isAdmin && (
                <button
                  onClick={() => setShowAddForm((prev) => !prev)}
                  className="px-3 py-1.5 rounded-lg bg-[#004ac6] hover:bg-[#003da8] text-white text-xs font-bold flex items-center gap-1 shadow-sm transition-colors"
                >
                  <Plus className="h-3 w-3" />
                  <span>{showAddForm ? "Cancel" : "Add Rule"}</span>
                </button>
              )}
            </div>

            {/* Add Custom Form */}
            {showAddForm && (
              <form onSubmit={handleSaveCustomRule} className="p-4 bg-white border border-[#004ac6] rounded-xl shadow-md space-y-3">
                <h4 className="text-xs font-bold text-[#131b2e]">Add Custom Automation Rule</h4>

                <div>
                  <label className="block text-[10px] font-bold text-[#737686] uppercase">Rule Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Auto Status Formatter"
                    value={newRuleName}
                    onChange={(e) => setNewRuleName(e.target.value)}
                    className="w-full mt-1 px-2.5 py-1.5 text-xs border border-[#c3c6d7] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#004ac6]"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-[#737686] uppercase">Description</label>
                  <input
                    type="text"
                    placeholder="Short summary of what this automation does"
                    value={newRuleDescription}
                    onChange={(e) => setNewRuleDescription(e.target.value)}
                    className="w-full mt-1 px-2.5 py-1.5 text-xs border border-[#c3c6d7] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#004ac6]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-[#737686] uppercase">Target Sheet</label>
                    <input
                      type="text"
                      placeholder="e.g. Purchase Orders"
                      value={newRuleSheet}
                      onChange={(e) => setNewRuleSheet(e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 text-xs border border-[#c3c6d7] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#004ac6]"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-[#737686] uppercase">Trigger Column</label>
                    <input
                      type="text"
                      placeholder="e.g. Order Status"
                      value={newRuleTriggerCol}
                      onChange={(e) => setNewRuleTriggerCol(e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 text-xs border border-[#c3c6d7] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#004ac6]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-[#737686] uppercase">Action Template</label>
                  <select
                    value={newRuleActionType}
                    onChange={(e) => setNewRuleActionType(e.target.value)}
                    className="w-full mt-1 px-2.5 py-1.5 text-xs border border-[#c3c6d7] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#004ac6] bg-white"
                  >
                    <option value="PRICE_LIST_UPDATE">Update Dependent Column Value</option>
                    <option value="MODEL_COUNT">Calculate Range / Count</option>
                    <option value="DUPLICATE_CHECK">Duplicate Overlap Highlight</option>
                    <option value="CUSTOM_JS">Custom JavaScript / AppScript</option>
                  </select>
                </div>

                {newRuleActionType === "CUSTOM_JS" && (
                  <div>
                    <label className="block text-[10px] font-bold text-[#737686] uppercase">Script Body</label>
                    <textarea
                      rows={4}
                      placeholder="// onEdit(cell, sheet, row, col) { ... }"
                      value={newRuleScriptCode}
                      onChange={(e) => setNewRuleScriptCode(e.target.value)}
                      className="w-full mt-1 p-2 text-xs font-mono border border-[#c3c6d7] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#004ac6]"
                    />
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="flex-1 py-1.5 text-xs font-semibold text-[#505f76] bg-[#f2f3ff] rounded-lg hover:bg-[#e2e7ff]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingRule}
                    className="flex-1 py-1.5 text-xs font-bold text-white bg-[#004ac6] rounded-lg hover:bg-[#003da8] disabled:opacity-50"
                  >
                    {savingRule ? "Saving..." : "Save Rule"}
                  </button>
                </div>
              </form>
            )}

            {/* Custom Rules List */}
            <div className="space-y-2.5">
              {automations
                .filter((r) => !r.id.startsWith("builtin-"))
                .map((rule) => (
                  <div key={rule.id} className="p-3 bg-white border border-[#e2e7ff] rounded-xl shadow-sm flex items-start justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#131b2e]">{rule.name}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-purple-50 text-purple-700 border border-purple-200">
                          Custom
                        </span>
                      </div>
                      <p className="text-[11px] text-[#505f76]">{rule.description || "No description"}</p>
                      <p className="text-[10px] text-[#737686] font-mono">
                        Target: {rule.targetSheet} • Event: {rule.triggerType}
                      </p>
                    </div>

                    {isAdmin && (
                      <button
                        onClick={() => handleDeleteRule(rule.id)}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                        title="Delete automation"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}

              {automations.filter((r) => !r.id.startsWith("builtin-")).length === 0 && !showAddForm && (
                <div className="p-6 text-center text-xs text-[#737686] bg-slate-50 border border-slate-200 rounded-xl">
                  No custom rules configured yet. Admins can click &quot;Add Rule&quot; to configure additional AppScripts
                  for other sheets.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
