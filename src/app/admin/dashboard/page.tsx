"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  Shield,
  FolderOpen,
  RefreshCw,
  TrendingUp,
  Minus,
  Network,
  ArrowRight,
  ChevronRight,
  Database,
  Server,
  Zap,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Download,
  Filter,
} from "lucide-react";

export default function AdminDashboard() {
  const [stats, setStats] = useState<any>({
    totalEmployees: "...",
    activeEmployees: "...",
    totalRoles: "...",
    totalWorkspaces: "...",
    totalWorkbooks: "...",
    totalConnections: "...",
  });
  const [audit, setAudit] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/dashboard/stats")
      .then(r => r.json())
      .then(d => {
        if (d.stats) setStats(d.stats);
        if (d.recentAudit) setAudit(d.recentAudit);
      })
      .catch(err => console.error("Failed to load dashboard stats:", err))
      .finally(() => setLoading(false));
  }, []);

  const kpis = [
    {
      label: "Total Employees",
      value: stats.totalEmployees ?? stats.activeEmployees ?? 0,
      badge: "Active",
      badgeType: "live",
      icon: Users,
      iconBg: "bg-[#e2e7ff] text-[#004ac6]",
    },
    {
      label: "Security Roles",
      value: stats.totalRoles ?? 0,
      badge: "RBAC",
      badgeType: "neutral",
      icon: Shield,
      iconBg: "bg-[#e2e7ff] text-[#004ac6]",
    },
    {
      label: "Active Workspaces",
      value: stats.totalWorkspaces ?? 0,
      badge: "Topology",
      badgeType: "live",
      icon: FolderOpen,
      iconBg: "bg-[#e2e7ff] text-[#004ac6]",
    },
    {
      label: "Spreadsheets Syncing",
      value: stats.totalWorkbooks ?? 0,
      badge: "Live",
      badgeType: "live",
      icon: RefreshCw,
      iconBg: "bg-[#e2e7ff] text-[#004ac6]",
    },
  ];

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto animate-in fade-in duration-200">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <h1 className="text-2xl font-bold text-[#131b2e] tracking-tight">
            Dashboard
          </h1>
          <p className="text-xs text-[#505f76] mt-0.5">
            Real-time organizational intelligence, topology map, and systemic audit stream.
          </p>
        </div>
      </div>

      {/* 4 Metric Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {kpis.map((kpi, idx) => (
          <div
            key={idx}
            className="crystal-card rounded-xl p-5 shadow-sm space-y-3 transition-all hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#505f76]">{kpi.label}</span>
                <span className="text-[10px] text-[#737686]">●</span>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold flex items-center gap-1 ${
                  kpi.badgeType === "trending_up"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : kpi.badgeType === "live"
                    ? "bg-blue-50 text-blue-700 border border-blue-200"
                    : "bg-[#f2f3ff] text-[#505f76] border border-[#c3c6d7]"
                }`}
              >
                {kpi.badgeType === "trending_up" && <TrendingUp className="h-3 w-3" />}
                {kpi.badgeType === "live" && <span className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-pulse" />}
                <span>{kpi.badge}</span>
              </span>
            </div>

            <div className="flex items-end justify-between">
              <div className="text-3xl font-extrabold text-[#131b2e] tracking-tight">
                {loading ? "..." : kpi.value}
              </div>
              <div className={`p-2.5 rounded-lg ${kpi.iconBg} shadow-xs`}>
                <kpi.icon className="h-5 w-5" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Main Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Platform Topology (Spans 2 columns) */}
        <div className="lg:col-span-2 crystal-card rounded-xl flex flex-col overflow-hidden relative min-h-[520px]">
          {/* Card Top Header */}
          <div className="p-5 border-b border-[#e2e7ff] flex justify-between items-center z-10 bg-white/90 backdrop-blur-md">
            <h3 className="text-base font-bold text-[#131b2e] flex items-center gap-2">
              <Network className="h-5 w-5 text-[#004ac6]" />
              <span>Platform Topology</span>
            </h3>
            <div className="flex gap-2">
              <button className="px-3 py-1.5 text-xs font-semibold bg-[#faf8ff] hover:bg-[#eaedff] border border-[#c3c6d7] text-[#131b2e] rounded-lg transition-colors flex items-center gap-1.5 shadow-sm">
                <Filter className="h-3 w-3" />
                <span>Filter</span>
              </button>
              <button className="px-3 py-1.5 text-xs font-semibold bg-[#faf8ff] hover:bg-[#eaedff] border border-[#c3c6d7] text-[#131b2e] rounded-lg transition-colors flex items-center gap-1.5 shadow-sm">
                <Download className="h-3 w-3" />
                <span>Export</span>
              </button>
            </div>
          </div>

          {/* Interactive Topology Visual Simulation */}
          <div className="flex-1 relative flex items-center justify-center p-8 bg-gradient-to-b from-[#f8faff] to-[#f0f4ff] overflow-hidden">
            {/* SVG Network Map */}
            <svg className="w-full h-80 max-w-xl" viewBox="0 0 600 300" fill="none">
              {/* Connection Beams */}
              <path d="M120 150 L 300 80" stroke="#93c5fd" strokeWidth="2" strokeDasharray="4 4" className="animate-pulse" />
              <path d="M120 150 L 300 220" stroke="#93c5fd" strokeWidth="2" strokeDasharray="4 4" className="animate-pulse" />
              <path d="M300 80 L 480 150" stroke="#60a5fa" strokeWidth="2.5" />
              <path d="M300 220 L 480 150" stroke="#60a5fa" strokeWidth="2.5" />
              <path d="M300 80 L 300 220" stroke="#cbd5e1" strokeWidth="1.5" strokeDasharray="2 2" />

              {/* Node 1: Client Gateway */}
              <circle cx="120" cy="150" r="28" fill="#ffffff" stroke="#2563eb" strokeWidth="3" filter="drop-shadow(0px 4px 10px rgba(37,99,235,0.15))" />
              <text x="120" y="154" textAnchor="middle" fill="#131b2e" fontSize="10" fontWeight="bold" fontFamily="Inter">CLIENT</text>

              {/* Node 2: Policy Controller */}
              <circle cx="300" cy="80" r="32" fill="#ffffff" stroke="#7c3aed" strokeWidth="3" filter="drop-shadow(0px 4px 10px rgba(124,58,237,0.15))" />
              <text x="300" y="84" textAnchor="middle" fill="#131b2e" fontSize="10" fontWeight="bold" fontFamily="Inter">RBAC ENGINE</text>

              {/* Node 3: DAG Engine */}
              <circle cx="300" cy="220" r="32" fill="#ffffff" stroke="#0284c7" strokeWidth="3" filter="drop-shadow(0px 4px 10px rgba(2,132,199,0.15))" />
              <text x="300" y="224" textAnchor="middle" fill="#131b2e" fontSize="10" fontWeight="bold" fontFamily="Inter">DAG SYNC</text>

              {/* Node 4: PostgreSQL Core */}
              <circle cx="480" cy="150" r="36" fill="#ffffff" stroke="#059669" strokeWidth="3" filter="drop-shadow(0px 4px 12px rgba(5,150,105,0.15))" />
              <text x="480" y="154" textAnchor="middle" fill="#131b2e" fontSize="11" fontWeight="bold" fontFamily="Inter">POSTGRES</text>
            </svg>

            {/* Overlay Glass Cards at Bottom */}
            <div className="absolute bottom-5 left-5 right-5 grid grid-cols-1 sm:grid-cols-3 gap-3 z-10">
              <div className="glass-panel border border-white/80 rounded-xl p-3.5 crystal-shadow-md">
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-xs font-bold text-[#131b2e] uppercase font-mono">Database</span>
                </div>
                <div className="text-xs font-mono text-[#505f76]">Connected · PostgreSQL Pooler</div>
              </div>

              <div className="glass-panel border border-white/80 rounded-xl p-3.5 crystal-shadow-md">
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse" />
                  <span className="text-xs font-bold text-[#131b2e] uppercase font-mono">App Engine</span>
                </div>
                <div className="text-xs font-mono text-[#505f76]">Active · Next.js Full Stack</div>
              </div>

              <div className="glass-panel border border-white/80 rounded-xl p-3.5 crystal-shadow-md">
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-xs font-bold text-[#131b2e] uppercase font-mono">Sync Bus</span>
                </div>
                <div className="text-xs font-mono text-[#505f76]">Real-time · SSE Event Bus</div>
              </div>
            </div>
          </div>
        </div>

        {/* Recent Compliance Activity Stream */}
        <div className="crystal-card rounded-xl flex flex-col h-full justify-between">
          <div>
            <div className="p-5 border-b border-[#e2e7ff] flex justify-between items-center">
              <h2 className="text-base font-bold text-[#131b2e]">Recent Activity</h2>
              <Link href="/admin/audit" className="text-[#004ac6] hover:text-[#2563eb] text-xs font-bold flex items-center gap-1">
                <span>View All</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {/* List Items */}
            <div className="p-2 space-y-1 overflow-y-auto max-h-[400px]">
              {audit.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto opacity-70" />
                  <p className="text-xs font-semibold text-[#131b2e]">All systems operational</p>
                  <p className="text-[11px] text-[#737686]">No security or policy exceptions recorded.</p>
                </div>
              ) : (
                audit.slice(0, 5).map(item => (
                  <div key={item.id} className="p-3 hover:bg-[#faf8ff] transition-colors border-b border-[#e2e7ff]/60 last:border-0 rounded-lg">
                    <div className="flex justify-between items-start mb-1">
                      <span className="text-xs font-bold text-[#131b2e]">{item.action}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                        PASSED
                      </span>
                    </div>
                    <p className="text-xs text-[#505f76] line-clamp-1">{item.targetDescription || item.actorName}</p>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#737686] font-mono">
                      <span>{new Date(item.createdAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true })} IST</span>
                      <Link href="/admin/audit" className="text-[#004ac6] font-sans font-semibold hover:underline">Details →</Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Bottom Action Button */}
          <div className="p-4 border-t border-[#e2e7ff] bg-[#faf8ff]/60">
            <Link
              href="/admin/audit"
              className="w-full py-2.5 bg-[#eaedff] hover:bg-[#dbe1ff] border border-[#c3c6d7]/50 rounded-lg text-[#004ac6] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-sm"
            >
              <span>Generate Audit Report</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

      </div>
    </div>
  );
}
