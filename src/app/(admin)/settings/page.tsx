"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Plus, Save, Trash2 } from "lucide-react";
import { getManilaTodayIso } from "@/lib/money";
import type { PeakDateRange, SystemSettings } from "@/lib/types";

export default function SettingsPage() {
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [peakDates, setPeakDates] = useState<PeakDateRange[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/v1/settings")
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message ?? "Failed to load settings");
        setSettings(json.data);
        setPeakDates(Array.isArray(json.data?.peak_dates) ? json.data.peak_dates : []);
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : "Error"));
  }, []);

  function addPeakRange() {
    const today = getManilaTodayIso();
    setPeakDates([
      ...peakDates,
      { label: "Holiday / Peak", start_date: today, end_date: today },
    ]);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!settings || saving) return;
    setSaving(true);
    setSaved(false);
    setSaveError(null);
    const cleanedPeaks = peakDates
      .filter((p) => p.start_date && p.end_date)
      .map((p) => ({
        label: p.label.trim() || "Peak Date",
        start_date: p.start_date,
        end_date: p.end_date < p.start_date ? p.start_date : p.end_date,
      }));
    try {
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
          peak_dates: cleanedPeaks,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSaveError(json?.error?.message ?? "Failed to update settings");
        return;
      }
      setSettings(json.data);
      setPeakDates(Array.isArray(json.data?.peak_dates) ? json.data.peak_dates : cleanedPeaks);
      setSaved(true);
    } catch {
      setSaveError("Network error while saving settings. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (loadError) {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
        {loadError}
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

        {/* Peak / Holiday Date Ranges */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <CalendarDays className="h-4 w-4 text-amber-700" />
                Holiday / Peak Dates
              </div>
              <p className="text-xs text-slate-500">
                Dates in these ranges automatically use each villa&apos;s Holiday / Peak Rate (if set).
              </p>
            </div>
            <button
              type="button"
              onClick={addPeakRange}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" /> Add Peak Dates
            </button>
          </div>

          {peakDates.length === 0 ? (
            <p className="text-xs text-slate-400">
              No peak dates configured yet (e.g., Christmas Week, New Year, Holy Week).
            </p>
          ) : (
            <div className="space-y-2">
              {peakDates.map((range, idx) => (
                <div key={idx} className="grid grid-cols-12 items-center gap-2">
                  <input
                    placeholder="Label (e.g. Christmas)"
                    value={range.label}
                    onChange={(e) => {
                      const next = [...peakDates];
                      next[idx] = { ...range, label: e.target.value };
                      setPeakDates(next);
                    }}
                    className="col-span-4 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="date"
                    value={range.start_date}
                    onChange={(e) => {
                      const next = [...peakDates];
                      next[idx] = { ...range, start_date: e.target.value };
                      setPeakDates(next);
                    }}
                    className="col-span-3 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  />
                  <span className="col-span-1 text-center text-xs text-slate-400">to</span>
                  <input
                    type="date"
                    value={range.end_date}
                    onChange={(e) => {
                      const next = [...peakDates];
                      next[idx] = { ...range, end_date: e.target.value };
                      setPeakDates(next);
                    }}
                    className="col-span-3 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setPeakDates(peakDates.filter((_, i) => i !== idx))}
                    className="col-span-1 flex justify-center rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label="Remove peak date range"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {saveError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
            {saveError}
          </div>
        )}

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save Settings"}
          </button>
          {saved && <span className="text-xs font-medium text-emerald-700">Settings saved!</span>}
        </div>
      </form>
    </div>
  );
}
