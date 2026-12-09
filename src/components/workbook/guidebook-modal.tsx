"use client";

import React, { useState } from "react";
import {
  BookOpen,
  Download,
  Copy,
  Check,
  X,
  ShieldCheck,
  Users,
  Layers,
  Zap,
  HelpCircle,
  FileText,
  Keyboard,
  ExternalLink,
} from "lucide-react";

interface GuidebookModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function GuidebookModal({ isOpen, onClose }: GuidebookModalProps) {
  const [activeTab, setActiveTab] = useState<
    "arch" | "admin" | "employee" | "troubleshoot" | "shortcuts"
  >("employee");
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleDownload = () => {
    const link = document.createElement("a");
    link.href = "/business-os-enterprise-guidebook.md";
    link.download = "business-os-enterprise-guidebook.md";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopyMarkdown = async () => {
    try {
      const res = await fetch("/business-os-enterprise-guidebook.md");
      const text = await res.text();
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy markdown", err);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl border border-[#c3c6d7] w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e2e7ff] bg-[#f8f9ff]">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#004ac6] text-white flex items-center justify-center shadow-md">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-[#131b2e]">
                  Enterprise System Guidebook
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#e0e7ff] text-[#004ac6]">
                  v2.4
                </span>
              </div>
              <p className="text-xs text-[#737686]">
                Operational manual & interactive guides for Admins & Employees
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyMarkdown}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#eef2ff] border border-[#c3c6d7] text-xs font-semibold text-[#131b2e] flex items-center gap-1.5 transition-colors shadow-xs"
              title="Copy entire Guidebook markdown to clipboard"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#545f71]" />
                  <span>Copy Markdown</span>
                </>
              )}
            </button>

            <button
              onClick={handleDownload}
              className="px-3 py-1.5 rounded-lg bg-[#004ac6] hover:bg-[#003da6] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
              title="Download Master Guidebook as Markdown (.md)"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Guidebook (.md)</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#737686] hover:text-[#131b2e] hover:bg-[#eceefb] transition-colors ml-2"
              title="Close Guidebook (Esc)"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body with Left Nav & Content */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left Navigation Sidebar */}
          <div className="w-64 border-r border-[#e2e7ff] bg-[#fdfdff] p-4 flex flex-col gap-1.5 overflow-y-auto shrink-0">
            <div className="text-[10px] font-bold text-[#737686] uppercase tracking-wider px-3 mb-1">
              Guidebook Sections
            </div>

            <button
              onClick={() => setActiveTab("employee")}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-left transition-colors ${
                activeTab === "employee"
                  ? "bg-[#004ac6] text-white shadow-xs"
                  : "text-[#43474e] hover:bg-[#f2f3ff] hover:text-[#131b2e]"
              }`}
            >
              <Users className="h-4 w-4 shrink-0" />
              <span>Employee Handbook</span>
            </button>

            <button
              onClick={() => setActiveTab("admin")}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-left transition-colors ${
                activeTab === "admin"
                  ? "bg-[#004ac6] text-white shadow-xs"
                  : "text-[#43474e] hover:bg-[#f2f3ff] hover:text-[#131b2e]"
              }`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Administrator Guide</span>
            </button>

            <button
              onClick={() => setActiveTab("troubleshoot")}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-left transition-colors ${
                activeTab === "troubleshoot"
                  ? "bg-[#004ac6] text-white shadow-xs"
                  : "text-[#43474e] hover:bg-[#f2f3ff] hover:text-[#131b2e]"
              }`}
            >
              <HelpCircle className="h-4 w-4 shrink-0" />
              <span>Formulas & Troubleshooting</span>
            </button>

            <button
              onClick={() => setActiveTab("shortcuts")}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-left transition-colors ${
                activeTab === "shortcuts"
                  ? "bg-[#004ac6] text-white shadow-xs"
                  : "text-[#43474e] hover:bg-[#f2f3ff] hover:text-[#131b2e]"
              }`}
            >
              <Keyboard className="h-4 w-4 shrink-0" />
              <span>Keyboard Shortcuts</span>
            </button>

            <button
              onClick={() => setActiveTab("arch")}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-left transition-colors ${
                activeTab === "arch"
                  ? "bg-[#004ac6] text-white shadow-xs"
                  : "text-[#43474e] hover:bg-[#f2f3ff] hover:text-[#131b2e]"
              }`}
            >
              <Layers className="h-4 w-4 shrink-0" />
              <span>Architecture & Engine</span>
            </button>

            <div className="mt-auto pt-4 border-t border-[#e2e7ff] text-[11px] text-[#737686] px-2 leading-relaxed">
              💡 Need to share with external team? Click <strong>Download Guidebook</strong> above to get the full offline markdown file.
            </div>
          </div>

          {/* Main Content Pane */}
          <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6 text-[#131b2e] leading-relaxed">
            {/* EMPLOYEE TAB */}
            {activeTab === "employee" && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <div>
                  <h3 className="text-xl font-bold text-[#131b2e] flex items-center gap-2">
                    <Users className="h-5 w-5 text-[#004ac6]" />
                    Employee Handbook & Daily Operations
                  </h3>
                  <p className="text-xs text-[#737686] mt-1">
                    How to navigate spreadsheets, use Notes vs Comments, and work with multi-cell actions safely.
                  </p>
                </div>

                {/* Section: Notes vs Comments */}
                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">📝</span>
                    <h4 className="text-sm font-bold text-amber-950">
                      Notes 📝 vs Comments 💬 — Two Distinct Features
                    </h4>
                  </div>
                  <p className="text-xs text-amber-900 leading-relaxed">
                    Google Sheets separates <strong>Notes</strong> (static labels) from <strong>Comments</strong> (interactive discussion threads). Our platform follows this exact standard:
                  </p>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse bg-white rounded-lg shadow-xs overflow-hidden border border-amber-200">
                      <thead>
                        <tr className="bg-amber-100/70 text-amber-950 font-bold border-b border-amber-200">
                          <th className="p-2.5">Feature</th>
                          <th className="p-2.5">Notes 📝</th>
                          <th className="p-2.5">Comments 💬</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-amber-100 text-[#131b2e]">
                        <tr>
                          <td className="p-2.5 font-semibold text-[#43474e]">Primary Purpose</td>
                          <td className="p-2.5">Static reference, field definition, data explanation</td>
                          <td className="p-2.5">Interactive team discussion, queries, task assignment</td>
                        </tr>
                        <tr>
                          <td className="p-2.5 font-semibold text-[#43474e]">Replies & Resolution</td>
                          <td className="p-2.5 text-rose-700">❌ Read-only; no replies or resolution</td>
                          <td className="p-2.5 text-emerald-700">✅ Threaded replies & mark as &quot;Resolved&quot;</td>
                        </tr>
                        <tr>
                          <td className="p-2.5 font-semibold text-[#43474e]">Keyboard Shortcut</td>
                          <td className="p-2.5 font-mono bg-amber-50">Shift + F2</td>
                          <td className="p-2.5 font-mono bg-blue-50">Ctrl + Alt + M</td>
                        </tr>
                        <tr>
                          <td className="p-2.5 font-semibold text-[#43474e]">Visual Display</td>
                          <td className="p-2.5">Floating yellow sticky card upon cell selection</td>
                          <td className="p-2.5">Sidebar drawer & discussion popover card</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Section: Multi-Cell Quick Bar */}
                <div className="rounded-xl border border-[#c3c6d7] bg-white p-5 space-y-3 shadow-xs">
                  <h4 className="text-sm font-bold text-[#131b2e] flex items-center gap-2">
                    <Zap className="h-4 w-4 text-amber-600" />
                    Multi-Cell Drag Selection & Power Tools
                  </h4>
                  <p className="text-xs text-[#545f71]">
                    When you click and drag over a range of cells, an interactive action bar automatically slides into view at the top of the canvas:
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
                    <div className="p-3 rounded-lg bg-[#f8f9ff] border border-[#dce1ff]">
                      <div className="font-bold text-xs text-[#004ac6]">⚡ Fill Down (Ctrl+D)</div>
                      <div className="text-[11px] text-[#545f71] mt-1">
                        Takes the value or formula from the top cell and repeats/shifts it downwards through all selected rows.
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#f8f9ff] border border-[#dce1ff]">
                      <div className="font-bold text-xs text-[#004ac6]">⚡ Fill Right (Ctrl+R)</div>
                      <div className="text-[11px] text-[#545f71] mt-1">
                        Takes the leftmost cell&apos;s formula or value and expands it horizontally across all selected columns.
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#f8f9ff] border border-[#dce1ff]">
                      <div className="font-bold text-xs text-[#004ac6]">🔤 Batch Input (Ctrl+Enter)</div>
                      <div className="text-[11px] text-[#545f71] mt-1">
                        Type a number (e.g. <code>100</code>) or formula (e.g. <code>=K8+L8</code>) to populate all selected cells at once.
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section: Permission Modes */}
                <div className="rounded-xl border border-[#e2e7ff] bg-[#f8f9ff] p-5 space-y-3">
                  <h4 className="text-sm font-bold text-[#131b2e] flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#004ac6]" />
                    Permission Modes (Editable vs View Only)
                  </h4>
                  <p className="text-xs text-[#545f71]">
                    Depending on your assigned role and worksheet policies:
                  </p>
                  <ul className="text-xs text-[#43474e] space-y-1.5 list-disc pl-5">
                    <li>
                      <strong>✎ Editable Columns:</strong> Normal cell entry and formula calculation.
                    </li>
                    <li>
                      <strong>🔒 View Only Columns:</strong> Locked against editing. Attempting to write will trigger a polite notification indicating the column is read-only.
                    </li>
                    <li>
                      <strong>🚫 Hidden Columns:</strong> Sensitive columns are completely stripped before reaching your browser.
                    </li>
                  </ul>
                </div>
              </div>
            )}

            {/* ADMIN TAB */}
            {activeTab === "admin" && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <div>
                  <h3 className="text-xl font-bold text-[#131b2e] flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-[#004ac6]" />
                    Administrator Handbook & Access Controls
                  </h3>
                  <p className="text-xs text-[#737686] mt-1">
                    Configuring granular worksheet-level permissions, role policies, and business automations.
                  </p>
                </div>

                {/* Sheet-level access control */}
                <div className="rounded-xl border border-[#c3c6d7] bg-white p-5 space-y-3 shadow-xs">
                  <h4 className="text-sm font-bold text-[#131b2e]">
                    1. Granular Worksheet-Level Access Control
                  </h4>
                  <p className="text-xs text-[#545f71] leading-relaxed">
                    Admins can specify which individual sheets inside a multi-sheet spreadsheet each employee can open:
                  </p>
                  <div className="p-3 bg-[#f8f9ff] rounded-lg border border-[#dce1ff] text-xs space-y-2">
                    <div className="font-semibold text-[#004ac6]">Setup Steps:</div>
                    <ol className="list-decimal pl-5 space-y-1 text-[#43474e]">
                      <li>Go to <strong>Admin Dashboard</strong> → <strong>Employees</strong> (<code>/admin/employees</code>).</li>
                      <li>Select the employee and switch to <strong>Tab 3: Spreadsheets</strong>.</li>
                      <li>Select the target workbook (e.g. <em>Copy of Product & PO Master Sheet</em>).</li>
                      <li>Individual worksheet checkboxes appear: Check <code>[✓] Purchase Orders</code> to grant, uncheck <code>[ ] Model No. Chart</code> to revoke.</li>
                      <li>Click <strong>Save Workbook Assignments</strong>. Restricted sheets are completely removed from employee sessions.</li>
                    </ol>
                  </div>
                </div>

                {/* Role Policy Builder */}
                <div className="rounded-xl border border-[#c3c6d7] bg-white p-5 space-y-3 shadow-xs">
                  <h4 className="text-sm font-bold text-[#131b2e]">
                    2. Visual Role & Permission Policy Builder
                  </h4>
                  <p className="text-xs text-[#545f71] leading-relaxed">
                    Under <strong>Admin Dashboard</strong> → <strong>Roles & Permissions</strong> (<code>/admin/roles/[id]</code>):
                  </p>
                  <ul className="text-xs text-[#43474e] space-y-2 list-disc pl-5">
                    <li>
                      <strong>Worksheet Tabs Navigator:</strong> Switch between <code>[ 🌐 Entire Workbook ]</code> (baseline defaults) and individual sheets (e.g. <code>[ 📋 Sheet 1 (2 cols) ]</code>) for precise column overrides.
                    </li>
                    <li>
                      <strong>Column Badges:</strong> Click any column badge to toggle between <strong>EDIT</strong> (green), <strong>VIEW ONLY</strong> (blue), and <strong>HIDDEN</strong> (red).
                    </li>
                    <li>
                      <strong>Bulk Range Setter:</strong> Apply permissions to multiple columns at once (e.g. Columns A through F).
                    </li>
                  </ul>
                </div>

                {/* Automations Engine */}
                <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-5 space-y-3">
                  <h4 className="text-sm font-bold text-amber-950 flex items-center gap-2">
                    <Zap className="h-4 w-4 text-amber-600" />
                    3. AppScripts & Automations Engine
                  </h4>
                  <p className="text-xs text-amber-900 leading-relaxed">
                    For spreadsheets with business workflows, the <strong>⚡ Automations</strong> drawer in the top toolbar provides:
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 bg-white rounded-lg border border-amber-200">
                      <strong>PriceList Update:</strong> Syncs unit prices and total values automatically.
                    </div>
                    <div className="p-2.5 bg-white rounded-lg border border-amber-200">
                      <strong>Model Count:</strong> Computes distinct model frequencies across orders.
                    </div>
                    <div className="p-2.5 bg-white rounded-lg border border-amber-200">
                      <strong>Duplicate Model Check:</strong> Audits order codes to detect duplicates.
                    </div>
                    <div className="p-2.5 bg-white rounded-lg border border-amber-200">
                      <strong>Formula Health Repair:</strong> Scans and restores broken <code>#REF!</code> formulas.
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TROUBLESHOOTING TAB */}
            {activeTab === "troubleshoot" && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <div>
                  <h3 className="text-xl font-bold text-[#131b2e] flex items-center gap-2">
                    <HelpCircle className="h-5 w-5 text-[#004ac6]" />
                    Formulas & Error Troubleshooting Guide
                  </h3>
                  <p className="text-xs text-[#737686] mt-1">
                    Understanding #REF! and #NAME? errors and how to write clean formulas.
                  </p>
                </div>

                {/* Resolving #REF! */}
                <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-5 space-y-3">
                  <h4 className="text-sm font-bold text-rose-950">
                    Understanding & Fixing #REF! (Invalid Cell Reference)
                  </h4>
                  <p className="text-xs text-rose-900 leading-relaxed">
                    <strong>Why it happens:</strong> A formula points to coordinates outside the sheet boundaries or contains empty range tokens like <code>=SUM(:)</code>.
                  </p>
                  <div className="p-3 bg-white rounded-lg border border-rose-200 text-xs space-y-1 text-[#131b2e]">
                    <div className="font-semibold text-rose-700">How to Resolve:</div>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>Select the cell and enter the proper formula (e.g. <code>=K8+L8</code> or <code>=SUM(K8:L8)</code>).</li>
                      <li>Or select the corrupted cells and click <strong>🧹 Clear Errors</strong> in the multi-cell bar.</li>
                      <li>Admins can open <strong>⚡ Automations</strong> → click <strong>Repair #REF!</strong> to heal the entire sheet in 1 click.</li>
                    </ul>
                  </div>
                </div>

                {/* Resolving #NAME? */}
                <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-5 space-y-3">
                  <h4 className="text-sm font-bold text-amber-950">
                    Understanding & Fixing #NAME? (Unrecognized Text or Name)
                  </h4>
                  <p className="text-xs text-amber-900 leading-relaxed">
                    <strong>Why it happens:</strong> Entering a text word in a formula without quotation marks (e.g. <code>=Approved</code>) causes the formula engine to search for a function or named range named &quot;Approved&quot;.
                  </p>
                  <div className="p-3 bg-white rounded-lg border border-amber-200 text-xs space-y-1 text-[#131b2e]">
                    <div className="font-semibold text-amber-800">How to Fix:</div>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>Always put text inside double quotes: <code>=&quot;Approved&quot;</code> or <code>=IF(A1&gt;0, &quot;Yes&quot;, &quot;No&quot;)</code>.</li>
                      <li>Ensure function names are valid: <code>=SUM(A1:A10)</code>, <code>=AVERAGE(B1:B5)</code>, <code>=COUNT(C1:C20)</code>.</li>
                    </ul>
                  </div>
                </div>

                {/* Formula Syntax Cheatsheet */}
                <div className="rounded-xl border border-[#c3c6d7] bg-white p-5 space-y-3 shadow-xs">
                  <h4 className="text-sm font-bold text-[#131b2e]">
                    Formula Syntax Best Practices
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 bg-emerald-50/60 rounded-lg border border-emerald-200 text-emerald-950">
                      <div className="font-bold text-emerald-800 mb-1">✅ Correct Formats:</div>
                      <code>=K8+L8</code> (Sum of two cells)<br />
                      <code>=SUM(K8:L8)</code> (Range addition)<br />
                      <code>=K8*1.18</code> (Multiplier calculation)<br />
                      <code>=IF(M8&gt;1000, &quot;High&quot;, &quot;Standard&quot;)</code>
                    </div>
                    <div className="p-3 bg-rose-50/60 rounded-lg border border-rose-200 text-rose-950">
                      <div className="font-bold text-rose-800 mb-1">❌ Broken Formats:</div>
                      <code>=K+L</code> (Missing row numbers causes #NAME?)<br />
                      <code>=SUM(:)</code> (Empty range token causes #REF!)<br />
                      <code>=High</code> (Unquoted text causes #NAME?)<br />
                      <code>==SUM(A1)</code> (Double equal signs)
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SHORTCUTS TAB */}
            {activeTab === "shortcuts" && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <div>
                  <h3 className="text-xl font-bold text-[#131b2e] flex items-center gap-2">
                    <Keyboard className="h-5 w-5 text-[#004ac6]" />
                    Productivity Keyboard Shortcuts
                  </h3>
                  <p className="text-xs text-[#737686] mt-1">
                    Master these keyboard shortcuts to navigate and edit spreadsheets at enterprise speed.
                  </p>
                </div>

                <div className="overflow-x-auto rounded-xl border border-[#c3c6d7] bg-white shadow-xs">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="bg-[#f2f3ff] text-[#131b2e] font-bold border-b border-[#c3c6d7]">
                        <th className="p-3">Action</th>
                        <th className="p-3">Windows / Linux</th>
                        <th className="p-3">macOS</th>
                        <th className="p-3">Description</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eceefb] text-[#43474e]">
                      <tr>
                        <td className="p-3 font-semibold text-[#131b2e]">Add / Edit Note</td>
                        <td className="p-3"><kbd className="px-2 py-1 bg-[#f2f3ff] rounded border font-mono">Shift + F2</kbd></td>
                        <td className="p-3"><kbd className="px-2 py-1 bg-[#f2f3ff] rounded border font-mono">Shift + F2</kbd></td>
                        <td className="p-3">Opens static sticky note modal for the selected cell</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-semibold text-[#131b2e]">Add Comment Thread</td>
                        <td className="p-3"><kbd className="px-2 py-1 bg-[#f2f3ff] rounded border font-mono">Ctrl + Alt + M</kbd></td>
                        <td className="p-3"><kbd className="px-2 py-1 bg-[#f2f3ff] rounded border font-mono">Cmd + Option + M</kbd></td>
                        <td className="p-3">Creates an interactive team discussion thread</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-semibold text-[#131b2e]">Find in Sheet</td>
                        <td className="p-3"><kbd className="px-2 py-1 bg-[#f2f3ff] rounded border font-mono">Ctrl + F</kbd></td>
                        <td className="p-3"><kbd className="px-2 py-1 bg-[#f2f3ff] rounded border font-mono">Cmd + F</kbd></td>
                        <td className="p-3">Opens the in-sheet search tool with match counter</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-semibold text-[#131b2e]">Fill Down</td>
                        <td className="p-3"><kbd className="px-2 py-1 bg-[#f2f3ff] rounded border font-mono">Ctrl + D</kbd></td>
                        <td className="p-3"><kbd className="px-2 py-1 bg-[#f2f3ff] rounded border font-mono">Cmd + D</kbd></td>
                        <td className="p-3">Copies top cell down across selected rows</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-semibold text-[#131b2e]">Fill Right</td>
                        <td className="p-3"><kbd className="px-2 py-1 bg-[#f2f3ff] rounded border font-mono">Ctrl + R</kbd></td>
                        <td className="p-3"><kbd className="px-2 py-1 bg-[#f2f3ff] rounded border font-mono">Cmd + R</kbd></td>
                        <td className="p-3">Copies left cell right across selected columns</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-semibold text-[#131b2e]">Batch Fill Selection</td>
                        <td className="p-3"><kbd className="px-2 py-1 bg-[#f2f3ff] rounded border font-mono">Ctrl + Enter</kbd></td>
                        <td className="p-3"><kbd className="px-2 py-1 bg-[#f2f3ff] rounded border font-mono">Cmd + Enter</kbd></td>
                        <td className="p-3">Applies the entered value/formula to all selected cells</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-semibold text-[#131b2e]">Save Checkpoint</td>
                        <td className="p-3"><kbd className="px-2 py-1 bg-[#f2f3ff] rounded border font-mono">Ctrl + S</kbd></td>
                        <td className="p-3"><kbd className="px-2 py-1 bg-[#f2f3ff] rounded border font-mono">Cmd + S</kbd></td>
                        <td className="p-3">Persists full checkpoint snapshot to PostgreSQL</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ARCHITECTURE TAB */}
            {activeTab === "arch" && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <div>
                  <h3 className="text-xl font-bold text-[#131b2e] flex items-center gap-2">
                    <Layers className="h-5 w-5 text-[#004ac6]" />
                    System Architecture & Engineering Design
                  </h3>
                  <p className="text-xs text-[#737686] mt-1">
                    Multi-tier persistence, mutation journal, and granular security layers.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#f8f9ff] border border-[#dce1ff] text-xs font-mono space-y-1">
                  <div className="font-bold text-[#004ac6] font-sans text-sm mb-2">
                    Collaborative Pipeline:
                  </div>
                  <div>User Input ──▶ Univer Canvas ──▶ Mutation Serializer</div>
                  <div className="pl-36">│</div>
                  <div className="pl-36">▼</div>
                  <div>IndexedDB Cache ◀── Debounced Flush (300ms) ──▶ Mutation Journal</div>
                  <div className="pl-36">│</div>
                  <div className="pl-36">▼</div>
                  <div>Audit Trail ◀── PostgreSQL (Checkpoints & Cell Notes)</div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-xl border border-[#c3c6d7] bg-white">
                    <div className="font-bold text-[#131b2e] mb-1">Instant Client Hydration</div>
                    <p className="text-[#545f71]">
                      Client-side IndexedDB caching serves workbooks in &lt;200ms while asynchronous background revalidation verifies consistency with the server journal.
                    </p>
                  </div>
                  <div className="p-4 rounded-xl border border-[#c3c6d7] bg-white">
                    <div className="font-bold text-[#131b2e] mb-1">Zero Data Leakage</div>
                    <p className="text-[#545f71]">
                      Restricted columns and worksheets are scrubbed on the server before network transmission, guaranteeing employees never receive unauthorized records.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
