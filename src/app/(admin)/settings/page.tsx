"use client";

import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import type { SystemSettings } from "@/lib/types";

export default function SettingsPage() {
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/v1/settings")
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message ?? "Failed to load settings");
        setSettings(json.data);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Error"));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaved(false);
    setError(null);
    const res = await fetch("/api/v1/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        business_name: settings.business_name,
        contact_email: settings.contact_email || null,
        contact_phone: settings.contact_phone || null,
        default_hold_hours: Number(settings.default_hold_hours),
        booking_ref_prefix: settings.booking_ref_prefix,
        default_cancellation_policy: settings.default_cancellation_policy || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to update settings");
      return;
    }
    setSettings(json.data);
    setSaved(true);
  }

  if (error) {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
        {error}
      </div>
    );
  }
  if (!settings) return <div className="text-sm text-slate-500">Loading settings...</div>;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">System Settings</h1>
        <p className="text-sm text-slate-500">
          Business identity, pending-hold window, booking reference prefix, and cancellation policy.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6"
      >
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Business Name</label>
          <input
            required
            value={settings.business_name}
            onChange={(e) => setSettings({ ...settings, business_name: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Contact Email</label>
            <input
              type="email"
              value={settings.contact_email ?? ""}
              onChange={(e) => setSettings({ ...settings, contact_email: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Contact Phone</label>
            <input
              value={settings.contact_phone ?? ""}
              onChange={(e) => setSettings({ ...settings, contact_phone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Pending Hold Window (Hours)
            </label>
            <input
              type="number"
              min={1}
              max={168}
              value={settings.default_hold_hours}
              onChange={(e) =>
                setSettings({ ...settings, default_hold_hours: Number(e.target.value) })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Booking Reference Prefix
            </label>
            <input
              value={settings.booking_ref_prefix}
              onChange={(e) =>
                setSettings({ ...settings, booking_ref_prefix: e.target.value.toUpperCase() })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Default Cancellation Policy
          </label>
          <textarea
            rows={3}
            value={settings.default_cancellation_policy ?? ""}
            onChange={(e) =>
              setSettings({ ...settings, default_cancellation_policy: e.target.value })
            }
            className="w-full rounded-lg border border-slate-300 p-3 text-sm"
          />
        </div>
        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <Save className="h-4 w-4" /> Save Settings
          </button>
          {saved && <span className="text-xs font-medium text-emerald-700">Settings saved!</span>}
        </div>
      </form>
    </div>
  );
}
