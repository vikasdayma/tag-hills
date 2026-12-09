"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Users,
  Plus,
  Search,
  Shield,
  CheckCircle2,
  XCircle,
  ExternalLink,
  ChevronRight,
  KeyRound,
  Trash2,
  Calendar,
  ArrowRight,
} from "lucide-react";

export default function EmployeesPage() {
  const router = useRouter();
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  async function load() {
    try {
      const r = await fetch("/api/admin/employees");
      const d = await r.json();
      setEmployees(d.employees || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const filtered = employees.filter(e =>
    e.name.toLowerCase().includes(search.toLowerCase()) ||
    e.username.toLowerCase().includes(search.toLowerCase()) ||
    (e.employeeId || "").toLowerCase().includes(search.toLowerCase())
  );

  async function deactivate(id: string) {
    if (!confirm("Deactivate this employee?")) return;
    await fetch(`/api/admin/employees/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "INACTIVE" }),
    });
    load();
  }

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <h1 className="text-2xl font-bold text-[#131b2e] tracking-tight">Employees</h1>
          <p className="text-xs text-[#505f76] mt-0.5">
            Manage organizational employee directory, role bindings, and real-time effective permissions.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-[#737686] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by name, login, or ID..."
              className="pl-9 pr-4 py-1.5 rounded-lg border border-[#c3c6d7] bg-white text-xs text-[#131b2e] placeholder-[#737686] focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 outline-none transition-all w-60"
            />
          </div>

          <Link
            href="/admin/employees/new"
            className="px-3.5 py-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm shadow-blue-600/20 transition-all"
          >
            <Plus className="h-4 w-4" />
            <span>New Employee</span>
          </Link>
        </div>
      </div>

      {/* Employees Directory Table */}
      <div className="bg-white border border-[#e2e7ff] rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-[#131b2e] border-collapse">
            <thead className="bg-[#f2f3ff] border-b border-[#e2e7ff] text-[#505f76] font-semibold">
              <tr>
                <th className="px-6 py-3.5">Employee Identity</th>
                <th className="px-6 py-3.5">Login ID</th>
                <th className="px-6 py-3.5">Assigned Roles</th>
                <th className="px-6 py-3.5">System Status</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e7ff]">
              {loading && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-[#737686] font-mono">
                    Loading IAM employee directory...
                  </td>
                </tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-[#737686]">
                    No employees found matching filter.
                  </td>
                </tr>
              )}
              {filtered.map(emp => (
                <tr key={emp.id} className="hover:bg-[#faf8ff] transition-colors">
                  <td className="px-6 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-[#d0e1fb] text-[#004ac6] flex items-center justify-center font-bold text-xs uppercase">
                        {emp.name?.[0] || "E"}
                      </div>
                      <div>
                        <div className="font-bold text-[#131b2e]">{emp.name}</div>
                        <div className="text-[10px] text-[#737686] font-mono">
                          ID: #{emp.employeeId || emp.id.slice(-6)}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="px-6 py-3.5 font-mono text-[11px] text-[#505f76]">
                    @{emp.username}
                  </td>

                  <td className="px-6 py-3.5">
                    <div className="flex flex-wrap gap-1">
                      {emp.userRoles?.length ? (
                        emp.userRoles.map((ur: any) => (
                          <span
                            key={ur.roleId}
                            className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-purple-50 text-purple-700 border border-purple-200"
                          >
                            {ur.role?.name}
                          </span>
                        ))
                      ) : (
                        <span className="text-[10px] text-[#737686] font-mono">No direct roles</span>
                      )}
                    </div>
                  </td>

                  <td className="px-6 py-3.5">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold ${
                        emp.status === "ACTIVE"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-rose-50 text-rose-700 border border-rose-200"
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${emp.status === "ACTIVE" ? "bg-emerald-600" : "bg-rose-600"}`} />
                      <span>{emp.status}</span>
                    </span>
                  </td>

                  <td className="px-6 py-3.5 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        href={`/admin/employees/${emp.id}`}
                        className="px-3 py-1.5 rounded-lg bg-[#eaedff] hover:bg-[#dbe1ff] text-[#004ac6] font-semibold text-xs transition-colors flex items-center gap-1"
                      >
                        <span>Inspect Access</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
