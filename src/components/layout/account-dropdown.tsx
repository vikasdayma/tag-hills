"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  User as UserIcon,
  LogOut,
  KeyRound,
  Shield,
  Layers,
  FileSpreadsheet,
  ChevronDown,
  ExternalLink,
  Sparkles,
} from "lucide-react";

export function AccountDropdown() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then(r => r.json())
      .then(d => {
        if (d.user) setUser(d.user);
      })
      .catch(() => {});
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (e) {
      console.error("Logout failed:", e);
    } finally {
      window.location.href = "/login";
    }
  }

  if (!user) return null;

  const isAdmin = user.systemRole === "ADMIN";

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-[#e2e7ff] text-xs font-semibold text-[#131b2e] transition-all shadow-sm group"
      >
        <div className={`w-7 h-7 rounded-full bg-gradient-to-tr ${isAdmin ? "from-[#004ac6] to-[#2563eb]" : "from-emerald-600 to-teal-500"} text-white flex items-center justify-center font-bold text-xs uppercase shadow-sm`}>
          {user.name?.[0] || "U"}
        </div>
        <div className="text-left hidden sm:block">
          <div className="text-xs font-bold text-[#131b2e] leading-tight truncate max-w-[120px]">
            {user.name}
          </div>
          <div className="text-[10px] text-[#505f76] font-mono leading-none flex items-center gap-1">
            <span className={`w-1.5 h-1.5 rounded-full ${isAdmin ? "bg-blue-600" : "bg-emerald-600"}`} />
            <span>{user.systemRole}</span>
          </div>
        </div>
        <ChevronDown className={`h-3.5 w-3.5 text-[#737686] transition-transform ${isOpen ? "rotate-180 text-[#131b2e]" : ""}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white border border-[#e2e7ff] shadow-xl p-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
          {/* User Info Header */}
          <div className="p-3 border-b border-[#e2e7ff] mb-1.5 bg-[#faf8ff] rounded-xl">
            <div className="text-xs font-bold text-[#131b2e] truncate">{user.name}</div>
            <div className="text-[11px] text-[#505f76] font-mono truncate">@{user.username}</div>
            <div className="mt-2 flex items-center justify-between">
              <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold font-mono ${
                isAdmin 
                  ? "bg-blue-50 text-blue-700 border border-blue-200" 
                  : "bg-emerald-50 text-emerald-700 border border-emerald-200"
              }`}>
                <Shield className="h-3 w-3" />
                <span>{user.systemRole}</span>
              </span>
              {user.employeeId && (
                <span className="text-[10px] font-mono text-[#505f76]">
                  #{user.employeeId}
                </span>
              )}
            </div>
          </div>

          {/* Navigation Links */}
          <div className="space-y-0.5">
            <Link
              href="/account"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#131b2e] hover:bg-[#f2f3ff] transition-colors"
            >
              <KeyRound className="h-4 w-4 text-[#505f76]" />
              <span>Account Profile</span>
            </Link>

            {isAdmin ? (
              <>
                <Link
                  href="/admin/workbooks"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#131b2e] hover:bg-[#f2f3ff] transition-colors"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                  <span>Spreadsheets</span>
                </Link>

                <Link
                  href="/admin/workspaces"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#131b2e] hover:bg-[#f2f3ff] transition-colors"
                >
                  <Layers className="h-4 w-4 text-[#505f76]" />
                  <span>Workspaces</span>
                </Link>

                <Link
                  href="/admin/dashboard"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-blue-700 hover:bg-blue-50 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <Shield className="h-4 w-4 text-blue-600" />
                    <span>Admin Console</span>
                  </div>
                  <ExternalLink className="h-3 w-3 text-blue-500" />
                </Link>
              </>
            ) : (
              <Link
                href="/workspaces"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#131b2e] hover:bg-[#f2f3ff] transition-colors"
              >
                <Layers className="h-4 w-4 text-[#004ac6]" />
                <span>My Workspaces & Spreadsheets</span>
              </Link>
            )}
          </div>

          {/* Logout Action */}
          <div className="pt-1.5 mt-1.5 border-t border-[#e2e7ff]">
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors text-left"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
