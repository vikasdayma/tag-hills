"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  UserPlus,
  Shield,
  Key,
  Copy,
  Check,
  ArrowRight,
  ChevronLeft,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

export default function NewEmployeePage() {
  const router = useRouter();
  const [roles, setRoles] = useState<any[]>([]);
  const [form, setForm] = useState({
    name: "",
    username: "",
    employeeId: "",
    roleIds: [] as string[],
  });
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/admin/roles")
      .then(r => r.json())
      .then(d => setRoles(d.roles || []));
  }, []);

  function toggleRole(id: string) {
    setForm(f => ({
      ...f,
      roleIds: f.roleIds.includes(id)
        ? f.roleIds.filter(r => r !== id)
        : [...f.roleIds, id],
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const r = await fetch("/api/admin/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const d = await r.json();
      if (!r.ok) {
        setError(d.error || "Failed to create employee");
        return;
      }
      setResult(d);
    } catch {
      setError("Network error connecting to employee service");
    } finally {
      setLoading(false);
    }
  }

  function copyCredentials() {
    if (!result) return;
    const text = `Username: ${result.employee?.username}\nTemporary Password: ${result.tempPassword}\nLogin Portal: ${window.location.origin}/login`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (result) {
    return (
      <div className="p-8 max-w-2xl mx-auto animate-in fade-in duration-200">
        <div className="crystal-card rounded-2xl p-8 border-2 border-emerald-400 bg-emerald-50/60 shadow-lg space-y-6">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-emerald-950">
                Employee Account Created
              </h2>
              <p className="text-xs text-emerald-800">
                The employee profile has been registered in the security directory.
              </p>
            </div>
          </div>

          {/* Credentials Display Card */}
          <div className="bg-white rounded-xl border border-emerald-300 p-5 space-y-4 shadow-sm">
            <div className="text-xs font-mono font-bold text-emerald-800 uppercase tracking-wider">
              Initial Login Credentials
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-[#505f76] block mb-1 font-medium">Full Name</span>
                <span className="text-sm font-bold text-[#131b2e]">{result.employee?.name}</span>
              </div>
              <div>
                <span className="text-[#505f76] block mb-1 font-medium">Login ID (Username)</span>
                <span className="font-mono text-sm font-bold text-[#004ac6] bg-[#eaedff] px-2 py-0.5 rounded">
                  {result.employee?.username}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-[#e2e7ff]">
              <span className="text-[#505f76] block mb-1 font-medium text-xs">
                Generated Temporary Password
              </span>
              <div className="flex items-center gap-3">
                <div className="flex-1 bg-[#faf8ff] border border-emerald-300 rounded-lg px-4 py-2.5 font-mono text-base font-bold text-[#131b2e] tracking-wide select-all">
                  {result.tempPassword}
                </div>
                <button
                  type="button"
                  onClick={copyCredentials}
                  className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  <span>{copied ? "Copied!" : "Copy Credentials"}</span>
                </button>
              </div>
            </div>

            <p className="text-[11px] text-[#505f76] pt-1">
              Please share these credentials securely with the employee. They will be prompted to reset their password on their first login.
            </p>
          </div>

          {/* Action Links */}
          <div className="flex items-center gap-3 pt-2">
            <Link
              href="/admin/employees"
              className="flex-1 py-2.5 bg-[#004ac6] hover:bg-[#003da6] text-white rounded-lg text-xs font-bold text-center transition-colors shadow-sm"
            >
              Back to Employee Directory
            </Link>
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setForm({ name: "", username: "", employeeId: "", roleIds: [] });
              }}
              className="px-4 py-2.5 rounded-lg border border-[#c3c6d7] text-xs font-bold text-[#131b2e] hover:bg-[#f2f3ff] transition-colors"
            >
              Create Another Employee
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto animate-in fade-in duration-200">
      
      {/* Header */}
      <div className="flex items-center justify-between pb-2 border-b border-[#e2e7ff]">
        <div>
          <div className="text-xs text-[#505f76] mb-1 flex items-center gap-1.5">
            <Link href="/admin/employees" className="hover:text-[#004ac6] font-medium transition-colors">
              Employees
            </Link>
            <span>/</span>
            <span className="text-[#131b2e] font-semibold">New Employee</span>
          </div>
          <h1 className="text-2xl font-bold text-[#131b2e] tracking-tight">
            New Employee
          </h1>
          <p className="text-xs text-[#505f76] mt-0.5">
            Instantiate an employee profile and grant initial role authorizations.
          </p>
        </div>

        <Link
          href="/admin/employees"
          className="px-3 py-1.5 rounded-lg border border-[#c3c6d7] text-xs font-semibold text-[#505f76] hover:bg-[#f2f3ff] flex items-center gap-1 transition-colors"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Cancel</span>
        </Link>
      </div>

      {/* Form Card */}
      <div className="crystal-card rounded-xl p-6 shadow-sm">
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2 font-medium">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#131b2e] mb-1.5">
              Full Name *
            </label>
            <input
              type="text"
              value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })}
              placeholder="Rahul Sharma"
              required
              className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2.5 text-xs text-[#131b2e] placeholder-[#737686] focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#131b2e] mb-1.5">
                Login ID (Username) *
              </label>
              <input
                type="text"
                value={form.username}
                onChange={e => setForm({ ...form, username: e.target.value })}
                placeholder="rahul"
                required
                className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2.5 text-xs text-[#131b2e] placeholder-[#737686] focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#131b2e] mb-1.5">
                Employee ID <span className="text-[#737686] font-normal">(Optional)</span>
              </label>
              <input
                type="text"
                value={form.employeeId}
                onChange={e => setForm({ ...form, employeeId: e.target.value })}
                placeholder="EMP-001"
                className="w-full bg-white border border-[#c3c6d7] rounded-lg px-3.5 py-2.5 text-xs text-[#131b2e] placeholder-[#737686] focus:outline-none focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 font-mono"
              />
            </div>
          </div>

          {/* Role Selection */}
          <div className="pt-2 border-t border-[#e2e7ff]">
            <label className="block text-xs font-bold text-[#131b2e] mb-2">
              Assign Initial Security Roles
            </label>
            
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {roles.map(role => (
                <label
                  key={role.id}
                  className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                    form.roleIds.includes(role.id)
                      ? "bg-[#eaedff]/60 border-[#004ac6] shadow-xs"
                      : "bg-[#faf8ff] border-[#e2e7ff] hover:bg-[#f2f3ff]"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={form.roleIds.includes(role.id)}
                    onChange={() => toggleRole(role.id)}
                    className="mt-0.5 accent-[#004ac6] rounded h-4 w-4"
                  />
                  <div>
                    <div className="text-xs font-bold text-[#131b2e]">{role.name}</div>
                    {role.description && (
                      <div className="text-[11px] text-[#505f76] mt-0.5">{role.description}</div>
                    )}
                  </div>
                </label>
              ))}

              {roles.length === 0 && (
                <div className="p-4 text-center text-xs text-[#505f76] bg-[#faf8ff] rounded-lg border border-[#e2e7ff]">
                  No roles found. <Link href="/admin/roles/new" className="text-[#004ac6] font-semibold hover:underline">Create a role</Link> first.
                </div>
              )}
            </div>
          </div>

          {/* Submit */}
          <div className="pt-4 border-t border-[#e2e7ff] flex items-center justify-end gap-3">
            <Link
              href="/admin/employees"
              className="px-4 py-2.5 rounded-lg border border-[#c3c6d7] text-xs font-semibold text-[#505f76] hover:bg-[#f2f3ff] transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-50 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
            >
              <UserPlus className="h-4 w-4" />
              <span>{loading ? "Creating..." : "Create Employee Account"}</span>
            </button>
          </div>
        </form>
      </div>

    </div>
  );
}
