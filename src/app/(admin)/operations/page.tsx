"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckSquare, Plus, Receipt, Sparkles, Wrench } from "lucide-react";
import { formatPhp, pesosToCentavos } from "@/lib/money";
import type {
  CleaningTask,
  CleaningTaskStatus,
  MaintenancePriority,
  MaintenanceRequest,
  MaintenanceStatus,
  Property,
} from "@/lib/types";

export default function OperationsPage() {
  const [tab, setTab] = useState<"cleaning" | "maintenance">("cleaning");
  const [cleaning, setCleaning] = useState<CleaningTask[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceRequest[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [cleanForm, setCleanForm] = useState({
    rentable_unit_id: "",
    scheduled_date: new Date().toISOString().slice(0, 10),
    assigned_name: "",
    notes: "",
  });

  const [maintForm, setMaintForm] = useState({
    property_id: "",
    rentable_unit_id: "",
    title: "",
    priority: "medium" as MaintenancePriority,
    assigned_contractor: "",
    cost_php: "0",
    description: "",
  });

  const load = useCallback(async () => {
    setError(null);
    const [cRes, mRes, pRes] = await Promise.all([
      fetch("/api/v1/cleaning"),
      fetch("/api/v1/maintenance"),
      fetch("/api/v1/properties?include_units=true"),
    ]);
    const [cJson, mJson, pJson] = await Promise.all([cRes.json(), mRes.json(), pRes.json()]);
    setCleaning(cJson.data ?? []);
    setMaintenance(mJson.data ?? []);
    setProperties(pJson.data ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const allUnits = properties.flatMap((p) =>
    (p.rentable_units ?? []).map((u) => ({ ...u, propertyName: p.name }))
  );

  async function handleCreateCleaning(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/v1/cleaning", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rentable_unit_id: cleanForm.rentable_unit_id,
        scheduled_date: cleanForm.scheduled_date,
        assigned_name: cleanForm.assigned_name || null,
        notes: cleanForm.notes || null,
      }),
    });
    if (!res.ok) {
      const json = await res.json();
      setError(json?.error?.message ?? "Failed to schedule cleaning");
      return;
    }
    setCleanForm({
      rentable_unit_id: "",
      scheduled_date: new Date().toISOString().slice(0, 10),
      assigned_name: "",
      notes: "",
    });
    load();
  }

  async function toggleChecklist(task: CleaningTask, idx: number) {
    const nextChecklist = task.checklist.map((item, i) =>
      i === idx ? { ...item, done: !item.done } : item
    );
    await fetch(`/api/v1/cleaning/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checklist: nextChecklist }),
    });
    load();
  }

  async function updateCleaningStatus(id: string, status: CleaningTaskStatus) {
    await fetch(`/api/v1/cleaning/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    load();
  }

  async function handleCreateMaintenance(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch("/api/v1/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          property_id: maintForm.property_id,
          rentable_unit_id: maintForm.rentable_unit_id || null,
          title: maintForm.title,
          priority: maintForm.priority,
          assigned_contractor: maintForm.assigned_contractor || null,
          cost_centavos: pesosToCentavos(maintForm.cost_php || "0"),
          description: maintForm.description || null,
        }),
      });
      if (!res.ok) {
        const json = await res.json();
        setError(json?.error?.message ?? "Failed to create maintenance request");
        return;
      }
      setMaintForm({
        property_id: "",
        rentable_unit_id: "",
        title: "",
        priority: "medium",
        assigned_contractor: "",
        cost_php: "0",
        description: "",
      });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid cost");
    }
  }

  async function updateMaintenanceStatus(id: string, status: MaintenanceStatus) {
    await fetch(`/api/v1/maintenance/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    load();
  }

  async function logAsExpense(id: string) {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/v1/maintenance/${id}/log-expense`, { method: "POST" });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to log as expense");
      return;
    }
    setNotice("Maintenance cost logged into Expenses (Repairs & Maintenance).");
    load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Cleaning & Maintenance</h1>
          <p className="text-sm text-slate-500">
            Schedule turnover cleaning checklists and track property repairs.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          <button
            onClick={() => setTab("cleaning")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === "cleaning" ? "bg-emerald-600 text-white" : "text-slate-600"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" /> Cleaning ({cleaning.length})
          </button>
          <button
            onClick={() => setTab("maintenance")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === "maintenance" ? "bg-emerald-600 text-white" : "text-slate-600"
            }`}
          >
            <Wrench className="h-3.5 w-3.5" /> Maintenance ({maintenance.length})
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {tab === "cleaning" ? (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateCleaning}
            className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-5"
          >
            <select
              required
              value={cleanForm.rentable_unit_id}
              onChange={(e) => setCleanForm({ ...cleanForm, rentable_unit_id: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
            >
              <option value="">Select Property / Unit...</option>
              {allUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.propertyName} — {u.name}
                </option>
              ))}
            </select>
            <input
              required
              type="date"
              value={cleanForm.scheduled_date}
              onChange={(e) => setCleanForm({ ...cleanForm, scheduled_date: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              placeholder="Assigned Cleaner"
              value={cleanForm.assigned_name}
              onChange={(e) => setCleanForm({ ...cleanForm, assigned_name: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" /> Schedule
            </button>
          </form>

          <div className="grid gap-4 lg:grid-cols-2">
            {cleaning.map((t) => (
              <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {t.property?.name} — {t.rentable_unit?.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      Scheduled: {t.scheduled_date} • Cleaner: {t.assigned_name ?? "Unassigned"}
                    </div>
                  </div>
                  <select
                    value={t.status}
                    onChange={(e) =>
                      updateCleaningStatus(t.id, e.target.value as CleaningTaskStatus)
                    }
                    className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-medium"
                  >
                    <option value="not_scheduled">Not scheduled</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="in_progress">In progress</option>
                    <option value="completed">Completed</option>
                    <option value="issue_reported">Issue reported</option>
                  </select>
                </div>

                <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <CheckSquare className="h-3.5 w-3.5" /> Turnover Checklist
                  </div>
                  {t.checklist.map((item, idx) => (
                    <label
                      key={idx}
                      className="flex cursor-pointer items-center gap-2 text-sm text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() => toggleChecklist(t, idx)}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      <span className={item.done ? "line-through text-slate-400" : ""}>
                        {item.label}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateMaintenance}
            className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-3"
          >
            <select
              required
              value={maintForm.property_id}
              onChange={(e) => setMaintForm({ ...maintForm, property_id: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select Property...</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Issue Title (e.g. Leaking faucet)"
              value={maintForm.title}
              onChange={(e) => setMaintForm({ ...maintForm, title: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
            />
            <select
              value={maintForm.priority}
              onChange={(e) =>
                setMaintForm({ ...maintForm, priority: e.target.value as MaintenancePriority })
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="low">Low Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="high">High Priority</option>
              <option value="urgent">Urgent</option>
            </select>
            <input
              placeholder="Assigned Staff / Contractor"
              value={maintForm.assigned_contractor}
              onChange={(e) => setMaintForm({ ...maintForm, assigned_contractor: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              placeholder="Estimated / Actual Cost (PHP)"
              value={maintForm.cost_php}
              onChange={(e) => setMaintForm({ ...maintForm, cost_php: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 sm:col-span-3 sm:w-fit"
            >
              Create Maintenance Request
            </button>
          </form>

          <div className="space-y-3">
            {maintenance.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{m.title}</span>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-amber-800">
                      {m.priority}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {m.property?.name} {m.rentable_unit ? `— ${m.rentable_unit.name}` : ""} •
                    Contractor: {m.assigned_contractor ?? "Unassigned"} • Cost:{" "}
                    <span className="font-semibold text-slate-800">
                      {formatPhp(m.cost_centavos)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={m.status}
                    onChange={(e) =>
                      updateMaintenanceStatus(m.id, e.target.value as MaintenanceStatus)
                    }
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                  {m.cost_centavos > 0 && !m.expense_logged && (
                    <button
                      onClick={() => logAsExpense(m.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      <Receipt className="h-3.5 w-3.5" /> Log as Expense
                    </button>
                  )}
                  {m.expense_logged && (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800">
                      Expense Logged
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
