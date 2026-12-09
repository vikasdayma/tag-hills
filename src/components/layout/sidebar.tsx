"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Briefcase,
  FolderKanban,
  Receipt,
  Package,
  FileText,
  Table2,
  Zap,
  BarChart3,
  Bot,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navigation = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Employees & HR", href: "/employees", icon: Users },
  { name: "CRM & Sales", href: "/crm", icon: Briefcase },
  { name: "Projects & Tasks", href: "/projects", icon: FolderKanban },
  { name: "Finance & Accounts", href: "/finance", icon: Receipt },
  { name: "Inventory", href: "/inventory", icon: Package },
  { name: "Documents", href: "/documents", icon: FileText },
  { name: "Spreadsheets", href: "/workbooks", icon: Table2, badge: "Live" },
  { name: "Automation", href: "/automation", icon: Zap },
  { name: "AI Assistant", href: "/ai", icon: Bot },
  { name: "Reports", href: "/reports", icon: BarChart3 },
  { name: "Audit & Roles", href: "/settings/roles", icon: ShieldCheck },
  { name: "Settings", href: "/settings", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-64 bg-slate-900 text-slate-300 flex flex-col shrink-0 border-r border-slate-800">
      {/* Brand Header */}
      <div className="h-16 flex items-center gap-3 px-6 border-b border-slate-800">
        <div className="h-8 w-8 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-white shadow-md shadow-blue-500/20">
          B
        </div>
        <div className="flex flex-col">
          <span className="font-bold text-sm tracking-tight text-white">Business OS</span>
          <span className="text-[10px] text-blue-400 font-medium">Enterprise SaaS</span>
        </div>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
        {navigation.map((item) => {
          const isActive = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));
          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                "flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg transition-colors group",
                isActive
                  ? "bg-blue-600 text-white shadow-sm shadow-blue-600/30"
                  : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60"
              )}
            >
              <div className="flex items-center gap-3">
                <item.icon className={cn("h-4 w-4", isActive ? "text-white" : "text-slate-400 group-hover:text-slate-200")} />
                <span>{item.name}</span>
              </div>
              {item.badge && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-semibold border border-emerald-500/30">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </div>

      {/* Sidebar Footer */}
      <div className="p-4 border-t border-slate-800">
        <div className="p-3 rounded-lg bg-slate-800/70 border border-slate-700/50 flex items-center gap-3">
          <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <div className="flex flex-col">
            <span className="text-[11px] font-medium text-slate-200">System Healthy</span>
            <span className="text-[10px] text-slate-400">Postgres + Redis Live</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
