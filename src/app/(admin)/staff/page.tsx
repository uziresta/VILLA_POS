"use client";

import { useCallback, useEffect, useState } from "react";
import type { StaffProfile, UserRole } from "@/lib/types";

const ROLES: UserRole[] = [
  "owner",
  "property_manager",
  "booking_staff",
  "finance_staff",
  "cleaner",
  "maintenance_staff",
];

export default function StaffPage() {
  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const res = await fetch("/api/v1/staff");
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to load staff accounts");
      return;
    }
    setStaff(json.data ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function updateMember(id: string, patch: { role?: UserRole; is_active?: boolean }) {
    const res = await fetch(`/api/v1/staff/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Staff & Roles</h1>
        <p className="text-sm text-slate-500">
          Manage role-based permissions and active status for admin accounts.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3">Name</th>
              <th className="px-5 py-3">Email</th>
              <th className="px-5 py-3">Role</th>
              <th className="px-5 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {staff.map((m) => (
              <tr key={m.id} className="hover:bg-slate-50">
                <td className="px-5 py-3 font-medium text-slate-900">{m.full_name}</td>
                <td className="px-5 py-3 text-xs text-slate-600">{m.email}</td>
                <td className="px-5 py-3">
                  <select
                    value={m.role}
                    onChange={(e) => updateMember(m.id, { role: e.target.value as UserRole })}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs capitalize"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r.replace("_", " ")}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-5 py-3">
                  <button
                    onClick={() => updateMember(m.id, { is_active: !m.is_active })}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      m.is_active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {m.is_active ? "Active" : "Deactivated"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
