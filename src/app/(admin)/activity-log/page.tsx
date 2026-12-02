"use client";

import { useCallback, useEffect, useState } from "react";
import type { AuditLogRow } from "@/lib/types";

export default function ActivityLogPage() {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [entityFilter, setEntityFilter] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const qs = entityFilter ? `?entity_type=${entityFilter}` : "";
    const res = await fetch(`/api/v1/activity-log${qs}`);
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to load activity log");
      return;
    }
    setLogs(json.data ?? []);
  }, [entityFilter]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Activity Log</h1>
          <p className="text-sm text-slate-500">
            Audit trail of booking, payment, property, expense, and operations changes.
          </p>
        </div>
        <select
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        >
          <option value="">All Entities</option>
          <option value="booking">Bookings</option>
          <option value="payment_transaction">Payments</option>
          <option value="expense">Expenses</option>
          <option value="cleaning_task">Cleaning</option>
          <option value="maintenance_request">Maintenance</option>
          <option value="property">Properties</option>
          <option value="guest">Guests</option>
        </select>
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
              <th className="px-5 py-3">Timestamp</th>
              <th className="px-5 py-3">Action</th>
              <th className="px-5 py-3">Entity</th>
              <th className="px-5 py-3">Entity ID</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-5 py-8 text-center text-slate-400">
                  No audit events recorded yet.
                </td>
              </tr>
            ) : (
              logs.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3 text-xs text-slate-500">
                    {new Date(row.created_at).toLocaleString("en-PH")}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs font-semibold text-slate-800">
                    {row.action}
                  </td>
                  <td className="px-5 py-3 text-xs capitalize text-slate-600">
                    {row.entity_type.replace("_", " ")}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-slate-400">
                    {row.entity_id}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
