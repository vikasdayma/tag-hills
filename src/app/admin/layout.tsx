"use client";
import React, { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  FolderOpen,
  FileSpreadsheet,
  Users,
  ShieldCheck,
  GitMerge,
  ScrollText,
  LogOut,
  Search,
  Plus,
  Bell,
  Settings,
  HelpCircle,
  ExternalLink,
  ChevronRight,
  Sparkles,
  LifeBuoy,
} from "lucide-react";
import { AccountDropdown } from "@/components/layout/account-dropdown";
import { ErrorBoundary } from "@/components/common/error-boundary";

interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/admin/dashboard", label: "Intelligence Dashboard", icon: LayoutDashboard },
  { href: "/admin/workspaces", label: "Workspaces", icon: FolderOpen },
  { href: "/admin/workbooks", label: "Spreadsheet Assets", icon: FileSpreadsheet },
  { href: "/admin/employees", label: "Employee Directory", icon: Users },
  { href: "/admin/roles", label: "Roles & Permissions", icon: ShieldCheck },
  { href: "/admin/connections", label: "Sheet Connections", icon: GitMerge },
  { href: "/admin/audit", label: "Compliance Audit Log", icon: ScrollText },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    fetch("/api/auth/me")
      .then(r => r.json())
      .then(d => {
        if (!d.user || d.user.systemRole !== "ADMIN") {
          window.location.href = "/";
        } else {
          setUser(d.user);
        }
      })
      .catch(() => {
        window.location.href = "/login";
      });
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  const currentNav = NAV_ITEMS.find(i => 
    pathname === i.href || (i.href !== "/admin/dashboard" && pathname.startsWith(i.href))
  );

  if (!user) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#faf8ff] text-slate-500 text-xs font-mono">
        <div className="flex items-center gap-2.5">
          <div className="w-2 h-2 rounded-full bg-blue-600 animate-ping" />
          <span>Verifying administrator control console...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-[#faf8ff] text-[#131b2e] overflow-hidden font-sans select-none antialiased">
      {/* Control AI SideNavBar (Light Mode) */}
      <aside className="w-64 bg-white border-r border-[#e2e7ff]/60 flex flex-col shrink-0 relative z-50 shadow-[0_0_15px_rgba(0,0,0,0.02)]">
        {/* Brand Header */}
        <div className="p-5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#2563eb] text-white flex items-center justify-center font-bold text-base shadow-sm shadow-blue-500/20">
            C
          </div>
          <div>
            <h1 className="text-base font-bold text-[#131b2e] leading-tight tracking-tight">Control AI</h1>
            <p className="text-[11px] font-semibold text-[#505f76] uppercase tracking-wider">Enterprise Console</p>
          </div>
        </div>

        {/* New Workspace CTA Button */}
        <div className="px-4 mb-3">
          <Link
            href="/admin/workspaces"
            className="w-full bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold py-2.5 px-4 rounded-lg flex items-center justify-center gap-2 shadow-sm shadow-blue-600/20 transition-all active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            <span>New Workspace</span>
          </Link>
        </div>

        {/* Navigation Tabs List */}
        <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(item => {
            const active = pathname === item.href || (item.href !== "/admin/dashboard" && pathname.startsWith(item.href));
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-all ${
                  active
                    ? "bg-[#eaedff] text-[#004ac6] font-semibold nav-active"
                    : "text-[#505f76] hover:bg-[#f2f3ff] hover:text-[#131b2e]"
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 transition-colors ${active ? "text-[#004ac6]" : "text-[#737686]"}`} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Footer Navigation */}
        <div className="p-3 border-t border-[#eaedff] space-y-1 bg-white">
          <Link
            href="/"
            className="flex items-center gap-3 px-3.5 py-2 rounded-lg text-[#505f76] hover:bg-[#f2f3ff] hover:text-[#131b2e] text-xs font-medium transition-colors"
          >
            <ExternalLink className="h-4 w-4 text-[#737686]" />
            <span>Switch to Employee View</span>
          </Link>

          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2 rounded-lg text-[#505f76] hover:bg-rose-50 hover:text-rose-600 text-xs font-medium transition-colors"
          >
            <LogOut className="h-4 w-4 text-[#737686]" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[#faf8ff]">
        {/* TopNavBar (Fixed Header for Main Content area) */}
        <header className="h-16 bg-white/80 border-b border-[#e2e7ff]/80 px-8 flex items-center justify-between shrink-0 z-40 backdrop-blur-xl shadow-sm">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold text-[#131b2e] tracking-tight">
              {currentNav?.label || "Intelligence Dashboard"}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            {/* Search Input */}
            <div className="relative hidden md:block">
              <Search className="h-4 w-4 text-[#737686] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search resources..."
                className="pl-9 pr-4 py-1.5 bg-white border border-[#c3c6d7] rounded-lg text-xs text-[#131b2e] placeholder-[#737686] focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 w-64 transition-all"
              />
            </div>

            {/* Quick Action Icons */}
            <button className="p-2 text-[#505f76] hover:bg-[#f2f3ff] rounded-lg transition-colors" title="Notifications">
              <Bell className="h-4 w-4" />
            </button>
            <button className="p-2 text-[#505f76] hover:bg-[#f2f3ff] rounded-lg transition-colors" title="Settings">
              <Settings className="h-4 w-4" />
            </button>
            <button className="p-2 text-[#505f76] hover:bg-[#f2f3ff] rounded-lg transition-colors" title="Help & Documentation">
              <HelpCircle className="h-4 w-4" />
            </button>

            {/* User Account Popover Dropdown */}
            <div className="ml-1 pl-2 border-l border-[#e2e7ff]">
              <AccountDropdown />
            </div>
          </div>
        </header>

        {/* Sub-page Content Canvas */}
        <main className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6">
          <ErrorBoundary fallbackTitle="An error occurred rendering this admin page">
            {children}
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
