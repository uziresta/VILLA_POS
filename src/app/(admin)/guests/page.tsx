"use client";

import { useCallback, useEffect, useState } from "react";
import { Flag, Plus, Search } from "lucide-react";
import { AlertBanner, BTN_PRIMARY, Card, PageHeader } from "@/components/ui";
import type { Guest } from "@/lib/types";

interface GuestRow extends Guest {
  stays_count?: number;
}

export default function GuestsPage() {
  const [guests, setGuests] = useState<GuestRow[]>([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    preferences: "",
    internal_notes: "",
  });

  const load = useCallback(async () => {
    setError(null);
    const qs = search ? `?search=${encodeURIComponent(search)}` : "";
    const res = await fetch(`/api/v1/guests${qs}`);
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to load guests");
      return;
    }
    setGuests(json.data ?? []);
  }, [search]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/v1/guests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: form.full_name,
        email: form.email || null,
        phone: form.phone || null,
        preferences: form.preferences || null,
        internal_notes: form.internal_notes || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to add guest");
      return;
    }
    setForm({ full_name: "", email: "", phone: "", preferences: "", internal_notes: "" });
    setShowForm(false);
    load();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Guests"
        description="Guest contact records, stay counts, preferences, and incident flags."
        actions={
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className={BTN_PRIMARY}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add Guest
          </button>
        }
      />

      {error && <AlertBanner variant="error" message={error} />}

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-3"
        >
          <input
            required
            placeholder="Full Name"
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="email"
            placeholder="Email (optional if phone set)"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            placeholder="Phone (e.g. +63917...)"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            placeholder="Preferences"
            value={form.preferences}
            onChange={(e) => setForm({ ...form, preferences: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Save Guest
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email, or phone..."
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm"
        />
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200/80 bg-[#F4F4F2] text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-5 py-2.5">Guest</th>
                <th className="px-5 py-2.5">Contact</th>
                <th className="px-5 py-2.5">Stays</th>
                <th className="px-5 py-2.5">Preferences</th>
                <th className="px-5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
            {guests.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-slate-400">
                  No guest records found.
                </td>
              </tr>
            ) : (
              guests.map((g) => (
                <tr key={g.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium text-slate-900">
                    {g.full_name}
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-600">
                    <div>{g.phone ?? "—"}</div>
                    <div className="text-slate-400">{g.email ?? ""}</div>
                  </td>
                  <td className="px-5 py-3">{g.stays_count ?? 0}</td>
                  <td className="px-5 py-3 text-xs text-slate-600">
                    {g.preferences ?? "—"}
                  </td>
                  <td className="px-5 py-3">
                    {g.is_flagged ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-700">
                        <Flag className="h-3 w-3" /> Flagged
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">OK</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>
      </Card>
    </div>
  );
}
