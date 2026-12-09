"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  User as UserIcon,
  Shield,
  KeyRound,
  Lock,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Clock,
  Calendar,
  Layers,
  FileSpreadsheet,
  LogOut,
} from "lucide-react";
import { AccountDropdown } from "@/components/layout/account-dropdown";

export default function EmployeeAccountPage() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [pwdMsg, setPwdMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then(r => r.json())
      .then(d => {
        if (d.user) setUser(d.user);
      })
      .catch(err => console.error("Failed to load user profile:", err))
      .finally(() => setLoading(false));
  }, []);

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwdMsg(null);

    if (newPassword !== confirmPassword) {
      setPwdMsg({ type: "error", text: "New password and confirmation do not match." });
      return;
    }

    if (newPassword.length < 8) {
      setPwdMsg({ type: "error", text: "New password must be at least 8 characters long." });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const data = await res.json();
      if (res.ok) {
        setPwdMsg({ type: "success", text: "Password changed successfully" });
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        setPwdMsg({ type: "error", text: data.error || "Failed to update password." });
      }
    } catch (err: any) {
      setPwdMsg({ type: "error", text: err.message || "Network error. Please try again." });
    } finally {
      setSavingPassword(false);
    }
  }

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-[#faf8ff] flex items-center justify-center text-[#737686] text-xs font-mono">
        Loading account profile...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf8ff] text-[#131b2e] font-sans flex flex-col antialiased">
      {/* Top Header */}
      <header className="bg-white/90 border-b border-[#e2e7ff] px-6 py-3.5 sticky top-0 z-30 shadow-sm backdrop-blur-xl">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="p-2 rounded-lg bg-white hover:bg-[#f2f3ff] text-[#505f76] hover:text-[#131b2e] border border-[#c3c6d7] transition-colors shadow-sm"
              title="Back to Home"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-bold text-[#131b2e] tracking-tight">
                Account & Security Profile
              </h1>
              <p className="text-xs text-[#505f76]">Manage your profile, security roles, and password credentials</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/workspaces"
              className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-[#f2f3ff] text-xs font-semibold text-[#505f76] border border-[#c3c6d7] transition-colors hidden sm:flex items-center gap-1.5 shadow-sm"
            >
              <Layers className="h-3.5 w-3.5 text-[#004ac6]" />
              <span>Workspaces</span>
            </Link>
            <AccountDropdown />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-6 md:p-8 space-y-6 animate-in fade-in duration-200">
        {/* Profile Card */}
        <section className="crystal-card rounded-xl p-6 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#e2e7ff]">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#004ac6] to-[#2563eb] text-white flex items-center justify-center text-xl font-bold uppercase shadow-sm">
                {user.name?.[0] || "U"}
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg font-bold text-[#131b2e] tracking-tight">{user.name}</h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200">
                    {user.systemRole}
                  </span>
                </div>
                <div className="text-xs font-mono text-[#505f76] mt-0.5">
                  Login ID: <span className="text-[#131b2e] font-semibold">@{user.username}</span>
                  {user.employeeId && (
                    <span> · Employee ID: <span className="text-[#131b2e] font-semibold">#{user.employeeId}</span></span>
                  )}
                </div>
              </div>
            </div>

            <div className="text-left sm:text-right text-xs text-[#505f76] space-y-1">
              <div className="flex items-center sm:justify-end gap-1.5 font-mono text-[11px]">
                <Clock className="h-3.5 w-3.5 text-[#737686]" />
                <span>Last login: {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : "Active session"}</span>
              </div>
              <div className="flex items-center sm:justify-end gap-1.5 text-[11px] font-mono text-[#737686]">
                <Calendar className="h-3.5 w-3.5" />
                <span>Member since: {new Date(user.createdAt).toLocaleDateString()}</span>
              </div>
            </div>
          </div>

          {/* Assigned Roles */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-[#505f76] uppercase tracking-wider flex items-center gap-1.5 font-mono">
              <Shield className="h-3.5 w-3.5 text-purple-600" />
              <span>Assigned Security Roles &amp; Permissions</span>
            </h3>
            {user.roles && user.roles.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {user.roles.map((role: any) => (
                  <div
                    key={role.id}
                    className="p-3.5 rounded-xl bg-[#faf8ff] border border-[#e2e7ff] flex items-start justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-[#131b2e]">{role.name}</div>
                      {role.description && (
                        <p className="text-[11px] text-[#505f76] mt-0.5">{role.description}</p>
                      )}
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-purple-50 text-purple-700 border border-purple-200">
                      Active
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 bg-[#faf8ff] rounded-xl border border-[#e2e7ff] text-xs text-[#737686] font-mono">
                No specific fine-grained roles assigned yet. You have standard workspace member access.
              </div>
            )}
          </div>
        </section>

        {/* Change Password Card */}
        <section id="password" className="crystal-card rounded-xl p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-2.5 pb-4 border-b border-[#e2e7ff]">
            <div className="p-2 rounded-xl bg-amber-50 text-amber-700 border border-amber-200">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#131b2e]">Change Account Password</h3>
              <p className="text-xs text-[#505f76]">
                Update your login credentials. All active sessions on other devices will be automatically revoked via tokenVersion increment.
              </p>
            </div>
          </div>

          {pwdMsg && (
            <div
              className={`p-3.5 rounded-xl text-xs flex items-center gap-2 font-mono ${
                pwdMsg.type === "success"
                  ? "bg-emerald-50 border border-emerald-200 text-emerald-700"
                  : "bg-rose-50 border border-rose-200 text-rose-700"
              }`}
            >
              {pwdMsg.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{pwdMsg.text}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
            <div>
              <label className="block text-xs font-semibold text-[#505f76] mb-1.5">
                Current Password *
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                required
                className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2 text-xs text-[#131b2e] placeholder-[#737686] focus:outline-none focus:border-[#004ac6] transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#505f76] mb-1.5">
                New Password * (minimum 8 characters)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                required
                minLength={8}
                className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2 text-xs text-[#131b2e] placeholder-[#737686] focus:outline-none focus:border-[#004ac6] transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#505f76] mb-1.5">
                Confirm New Password *
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                required
                minLength={8}
                className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2 text-xs text-[#131b2e] placeholder-[#737686] focus:outline-none focus:border-[#004ac6] transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="px-5 py-2.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-50 text-xs font-bold text-white transition-all shadow-sm flex items-center gap-2"
            >
              <Lock className="h-4 w-4" />
              <span>{savingPassword ? "Updating Password..." : "Update Password"}</span>
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
