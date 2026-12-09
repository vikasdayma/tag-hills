"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Layers,
  FileSpreadsheet,
  RefreshCw,
  ArrowRight,
  Shield,
  FolderOpen,
  Calendar,
  Sparkles,
} from "lucide-react";
import { AccountDropdown } from "@/components/layout/account-dropdown";

export default function EmployeeWorkspacesPage() {
  const [workspaces, setWorkspaces] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/workspaces")
      .then(r => r.json())
      .then(d => {
        setWorkspaces(d.workspaces || []);
      })
      .catch(e => console.error("Failed to load workspaces:", e))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-[#faf8ff] text-[#131b2e] font-sans flex flex-col antialiased">
      {/* Top Header */}
      <header className="bg-white/90 border-b border-[#e2e7ff] px-6 py-3.5 sticky top-0 z-30 shadow-sm backdrop-blur-xl">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div>
              <h1 className="text-base font-bold text-[#131b2e] tracking-tight">
                My Workspaces
              </h1>
              <p className="text-xs text-[#505f76]">Authorized department workspaces and shared spreadsheets</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <AccountDropdown />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-6 md:p-8 space-y-6 animate-in fade-in duration-200">
        {loading ? (
          <div className="text-center py-20 text-[#737686] text-xs font-mono flex flex-col items-center gap-2">
            <RefreshCw className="h-6 w-6 animate-spin text-[#004ac6]" />
            <span>Verifying authorized workspace memberships...</span>
          </div>
        ) : workspaces.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-2xl border border-dashed border-[#c3c6d7] p-8 max-w-md mx-auto space-y-3 shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-[#f2f3ff] text-[#737686] flex items-center justify-center mx-auto">
              <FolderOpen className="h-6 w-6" />
            </div>
            <h2 className="text-base font-bold text-[#131b2e]">No Workspaces Assigned</h2>
            <p className="text-xs text-[#505f76] leading-relaxed">
              You currently do not have access to any shared department workspaces. You can still create and manage standalone spreadsheets on your Home page.
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-semibold text-white shadow-sm"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Go to Home Spreadsheets</span>
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="text-xs font-mono font-bold text-[#505f76] uppercase tracking-wider">
              Authorized Workspaces ({workspaces.length})
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {workspaces.map(ws => (
                <div
                  key={ws.workspaceId}
                  className="crystal-card rounded-xl p-6 transition-all space-y-4 shadow-sm group"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-[#f2f3ff] text-[#004ac6] flex items-center justify-center font-bold">
                        <FolderOpen className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-[#131b2e] tracking-tight group-hover:text-[#004ac6] transition-colors">
                          {ws.workspaceName}
                        </h3>
                        <span className="text-[10px] font-mono text-emerald-700 font-semibold">
                          {ws.worksheetAccess?.length || 0} Worksheets Authorized
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-[#faf8ff] border border-[#e2e7ff] rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span className="text-xs font-bold text-[#131b2e] truncate">
                          {ws.workbookName}
                        </span>
                      </div>
                      <Link
                        href={`/workbook/${ws.workbookId}`}
                        className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm"
                      >
                        <span>Open</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>

                    {ws.worksheetAccess && ws.worksheetAccess.length > 0 && (
                      <div className="pt-2 border-t border-[#e2e7ff] flex flex-wrap gap-1.5">
                        {ws.worksheetAccess.map((sh: any) => (
                          <span
                            key={sh.worksheetId || sh.sheetId}
                            className="px-2 py-0.5 rounded text-[10px] font-mono bg-white text-[#505f76] border border-[#c3c6d7]"
                          >
                            📑 {sh.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
