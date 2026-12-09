"use client";
import React, { useEffect, useState } from "react";
import {
  ScrollText,
  Search,
  Download,
  Filter,
  ChevronLeft,
  ChevronRight,
  Shield,
  User,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";

export default function AuditPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [timeRange, setTimeRange] = useState("Last 24 Hours");
  const [eventType, setEventType] = useState("All Event Types");

  async function load() {
    try {
      const params = search ? `?action=${encodeURIComponent(search)}` : "";
      const r = await fetch(`/api/admin/audit${params}`);
      const d = await r.json();
      setLogs(d.logs || []);
      setTotal(d.total || 0);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [search]);

  function getBadgeStyle(action: string) {
    if (action.includes("LOGIN") || action.includes("SUCCESS") || action.includes("SAVED")) {
      return { label: "Success", bg: "bg-emerald-50 text-emerald-700 border-emerald-200" };
    }
    if (action.includes("DELETE") || action.includes("REVOKE") || action.includes("ERROR") || action.includes("BLOCKED")) {
      return { label: "Alert", bg: "bg-rose-50 text-rose-700 border-rose-200" };
    }
    return { label: "Update", bg: "bg-blue-50 text-blue-700 border-blue-200" };
  }

  function formatIST(dateStr: string | Date | null | undefined): string {
    if (!dateStr) return "—";
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return String(dateStr);
      return (
        d.toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        }) + " IST"
      );
    } catch {
      return String(dateStr);
    }
  }

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto animate-in fade-in duration-200">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2">
        <div>
          <h1 className="text-2xl font-bold text-[#131b2e] tracking-tight mb-1">
            Compliance Audit Log
          </h1>
          <p className="text-xs text-[#505f76]">
            Immutable record of all security events and administrative actions.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => window.open("/api/admin/audit", "_blank")}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[#c3c6d7] text-[#131b2e] text-xs font-semibold hover:bg-[#f2f3ff] transition-colors bg-white shadow-sm"
          >
            <Download className="h-4 w-4 text-[#505f76]" />
            <span>Export CSV</span>
          </button>
          <button className="flex items-center justify-center w-9 h-9 rounded-lg border border-[#c3c6d7] text-[#131b2e] hover:bg-[#f2f3ff] transition-colors bg-white shadow-sm">
            <Filter className="h-4 w-4 text-[#505f76]" />
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center gap-3 p-3.5 bg-white border border-[#e2e7ff] rounded-xl shadow-sm">
        {/* Search */}
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#737686]" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search events, actors, or IDs..."
            className="w-full pl-9 pr-4 py-2 rounded-lg border border-[#c3c6d7] bg-white text-xs text-[#131b2e] placeholder-[#737686] focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 outline-none transition-all"
          />
        </div>

        {/* Time Filter */}
        <div className="w-44">
          <select
            value={timeRange}
            onChange={e => setTimeRange(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#c3c6d7] bg-white text-xs text-[#131b2e] focus:border-[#004ac6] outline-none cursor-pointer"
          >
            <option>Last 24 Hours</option>
            <option>Last 7 Days</option>
            <option>Last 30 Days</option>
            <option>All History</option>
          </select>
        </div>

        {/* Event Type Filter */}
        <div className="w-44">
          <select
            value={eventType}
            onChange={e => setEventType(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#c3c6d7] bg-white text-xs text-[#131b2e] focus:border-[#004ac6] outline-none cursor-pointer"
          >
            <option>All Event Types</option>
            <option>Authentication</option>
            <option>Data Access</option>
            <option>System Config</option>
          </select>
        </div>
      </div>

      {/* Data Table Container */}
      <div className="bg-white border border-[#e2e7ff] rounded-xl shadow-sm overflow-hidden flex flex-col">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f2f3ff] border-b border-[#e2e7ff] text-[#505f76] font-semibold">
                <th className="px-6 py-3.5 whitespace-nowrap w-[20%]">Timestamp (IST)</th>
                <th className="px-6 py-3.5 whitespace-nowrap w-[25%]">Security Actor</th>
                <th className="px-6 py-3.5 whitespace-nowrap w-[20%]">Action Event</th>
                <th className="px-6 py-3.5 w-[35%]">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e7ff] text-[#131b2e]">
              {loading && (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center text-[#737686] font-mono">
                    Loading compliance audit stream...
                  </td>
                </tr>
              )}
              {!loading && logs.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center text-[#737686]">
                    No audit events found matching query.
                  </td>
                </tr>
              )}
              {logs.map((log, idx) => {
                const badge = getBadgeStyle(log.action);
                return (
                  <tr key={log.id || idx} className="hover:bg-[#faf8ff] transition-colors group">
                    <td className="px-6 py-3.5 align-top">
                      <div className="flex flex-col">
                        <span className="font-mono text-[11px] text-[#131b2e] font-semibold">
                          {formatIST(log.createdAt)}
                        </span>
                        <span className="text-[10px] text-[#737686] font-mono mt-0.5">
                          ID: evt_{log.id?.slice(-8) || "8f92k1"}
                        </span>
                      </div>
                    </td>

                    <td className="px-6 py-3.5 align-top">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-[#d0e1fb] flex items-center justify-center shrink-0 text-[#004ac6] font-bold text-[10px] uppercase">
                          {log.actorName?.[0] || "U"}
                        </div>
                        <div className="flex flex-col">
                          <span className="font-semibold text-[#131b2e]">{log.actorName}</span>
                          <span className="text-[10px] text-[#737686] font-mono">@{log.actorName?.toLowerCase()}</span>
                        </div>
                      </div>
                    </td>

                    <td className="px-6 py-3.5 align-top">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider border ${badge.bg}`}>
                          {badge.label}
                        </span>
                        <span className="font-semibold">{log.action}</span>
                      </div>
                    </td>

                    <td className="px-6 py-3.5 align-top text-[#505f76] leading-relaxed">
                      {log.targetDescription || `System action performed by ${log.actorName}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex items-center justify-between px-6 py-3 bg-[#f2f3ff] border-t border-[#e2e7ff]">
          <span className="text-xs text-[#505f76]">
            Showing 1-{logs.length} of {total} events
          </span>
          <div className="flex items-center gap-1">
            <button className="w-8 h-8 flex items-center justify-center rounded hover:bg-[#e2e7ff] text-[#131b2e] disabled:opacity-50 transition-colors">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button className="w-8 h-8 flex items-center justify-center rounded hover:bg-[#e2e7ff] text-[#131b2e] transition-colors">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
