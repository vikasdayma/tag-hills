"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Shield,
  Plus,
  Search,
  Users,
  Lock,
  MoreVertical,
  ChevronRight,
  ShieldCheck,
  Building,
  BarChart2,
  Trash2,
  Edit2,
  ArrowRight,
} from "lucide-react";

export default function RolesPage() {
  const router = useRouter();
  const [roles, setRoles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  async function load() {
    try {
      const r = await fetch("/api/admin/roles");
      const d = await r.json();
      setRoles(d.roles || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function deleteRole(id: string, name: string) {
    if (!confirm(`Delete role "${name}"? This will revoke all spreadsheet permissions associated with it.`)) return;
    await fetch(`/api/admin/roles/${id}`, { method: "DELETE" });
    load();
  }

  const filtered = roles.filter(r =>
    r.name.toLowerCase().includes(search.toLowerCase()) ||
    (r.description && r.description.toLowerCase().includes(search.toLowerCase()))
  );

  function getRoleIcon(name: string) {
    const n = name.toUpperCase();
    if (n.includes("ADMIN")) return ShieldCheck;
    if (n.includes("FINANCE")) return Building;
    if (n.includes("HR")) return Users;
    return BarChart2;
  }

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto animate-in fade-in duration-200">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2">
        <div>
          <h1 className="text-2xl font-bold text-[#131b2e] tracking-tight">
            Roles & Permissions
          </h1>
          <p className="text-xs text-[#505f76] mt-0.5">
            Manage organizational access, fine-grained column permissions, and policy controls.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative w-full md:w-64">
            <Search className="h-4 w-4 text-[#737686] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search roles..."
              className="w-full pl-9 pr-4 py-2 rounded-lg border border-[#c3c6d7] bg-white text-xs text-[#131b2e] placeholder-[#737686] focus:border-[#004ac6] focus:ring-2 focus:ring-[#004ac6]/15 outline-none transition-all"
            />
          </div>

          <Link
            href="/admin/roles/new"
            className="shrink-0 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold py-2 px-4 rounded-lg flex items-center gap-1.5 shadow-sm shadow-blue-600/20 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>New Role</span>
          </Link>
        </div>
      </div>

      {/* Roles Bento Grid */}
      {loading ? (
        <div className="p-16 text-center text-[#737686] text-xs font-mono">
          Loading organizational security roles...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#e2e7ff] rounded-xl p-16 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-[#f2f3ff] text-[#2563eb] flex items-center justify-center mx-auto">
            <Shield className="h-6 w-6" />
          </div>
          <div className="text-sm font-bold text-[#131b2e]">No roles found</div>
          <p className="text-xs text-[#505f76] max-w-sm mx-auto">
            Create roles such as HR Manager or Financial Auditor to enforce column-level access controls.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map(role => {
            const Icon = getRoleIcon(role.name);
            return (
              <div
                key={role.id}
                className="crystal-card p-5 rounded-xl flex flex-col justify-between group"
              >
                <div>
                  {/* Top Icon & Status Badge */}
                  <div className="flex justify-between items-start mb-3">
                    <div className="w-11 h-11 rounded-lg bg-[#f2f3ff] text-[#004ac6] flex items-center justify-center font-bold">
                      <Icon className="h-5 w-5" />
                    </div>

                    <span className="bg-[#2563eb]/10 text-[#004ac6] border border-[#2563eb]/20 text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#004ac6] animate-pulse" />
                      <span>{role.status || "Active"}</span>
                    </span>
                  </div>

                  {/* Role Name & Description */}
                  <h3 className="font-mono text-sm font-bold text-[#131b2e] mb-1.5 tracking-tight">
                    {role.name}
                  </h3>
                  <p className="text-xs text-[#505f76] line-clamp-2 min-h-[36px] leading-relaxed">
                    {role.description || "Fine-grained policy controls and spreadsheet dimension permissions."}
                  </p>
                </div>

                {/* Footer Counters & Actions */}
                <div className="flex items-center justify-between border-t border-[#e2e7ff] pt-3.5 mt-4 text-xs">
                  <div className="flex gap-4">
                    <div className="flex flex-col">
                      <span className="text-sm font-bold text-[#131b2e]">
                        {role._count?.userRoles ?? 0}
                      </span>
                      <span className="text-[10px] font-medium text-[#737686] uppercase">Users</span>
                    </div>

                    <div className="flex flex-col">
                      <span className="text-sm font-bold text-[#131b2e]">
                        {role._count?.permissionPolicies ?? 0}
                      </span>
                      <span className="text-[10px] font-medium text-[#737686] uppercase">Policies</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => deleteRole(role.id, role.name)}
                      className="text-xs text-rose-500 hover:text-rose-700 px-2 py-1 transition-colors"
                      title="Delete Role"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>

                    <Link
                      href={`/admin/roles/${role.id}`}
                      className="px-3 py-1.5 rounded-lg bg-[#eaedff] hover:bg-[#dbe1ff] text-[#004ac6] text-xs font-semibold flex items-center gap-1 transition-colors"
                    >
                      <span>Configure</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
