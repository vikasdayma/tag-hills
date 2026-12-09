"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function PermissionsPage() {
  return (
    <div>
      <div className="px-8 py-6 border-b border-gray-800">
        <h1 className="text-2xl font-bold">Permissions</h1>
        <p className="text-gray-400 text-sm">Configure permission policies for each role</p>
      </div>
      <div className="p-8">
        <div className="bg-blue-900/20 border border-blue-700/40 rounded-xl p-6 max-w-lg">
          <p className="text-blue-200 text-sm mb-4">
            Permissions are configured per-role. Select a role to build or edit its permission policies.
          </p>
          <Link href="/admin/roles" className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
            Go to Roles →
          </Link>
        </div>
      </div>
    </div>
  );
}
