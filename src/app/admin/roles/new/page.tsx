"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function NewRolePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setLoading(true);
    const r = await fetch("/api/admin/roles", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, description }),
    });
    const d = await r.json();
    if (!r.ok) { setError(d.error || "Failed"); setLoading(false); return; }
    router.push(`/admin/roles/${d.role.id}`);
  }

  return (
    <div>
      <div className="px-8 py-6 border-b border-gray-800">
        <h1 className="text-2xl font-bold">New Role</h1>
        <p className="text-gray-400 text-sm">Create a new permission role</p>
      </div>
      <div className="p-8 max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Role Name</label>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Sales Operator" required
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Description (optional)</label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3}
              placeholder="What can employees with this role do?"
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
          </div>
          {error && <div className="bg-red-900/30 border border-red-700 rounded-lg px-4 py-3 text-red-300 text-sm">{error}</div>}
          <div className="flex gap-3">
            <button type="submit" disabled={loading} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-6 py-2.5 rounded-lg text-sm font-medium">
              {loading ? "Creating..." : "Create Role"}
            </button>
            <Link href="/admin/roles" className="border border-gray-600 text-gray-300 px-6 py-2.5 rounded-lg text-sm">Cancel</Link>
          </div>
        </form>
      </div>
    </div>
  );
}
