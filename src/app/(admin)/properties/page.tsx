"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BedDouble,
  Building2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { formatPhp, pesosToCentavos } from "@/lib/money";
import {
  AlertBanner,
  BTN_PRIMARY,
  LoadingState,
  PageHeader,
} from "@/components/ui";
import type { Property, RentableUnit } from "@/lib/types";

interface TierDraft {
  label: string;
  min_guests: string;
  max_guests: string;
  rooms_included: string;
  weekday_php: string;
  weekend_php: string;
}

export default function PropertiesPage() {
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  // Unified 1-to-1 Villa Editor (edits both Property metadata + its RentableUnit pricing)
  const [editingProp, setEditingProp] = useState<Property | null>(null);
  const [editingUnit, setEditingUnit] = useState<RentableUnit | null>(null);

  const [newVillaForm, setNewVillaForm] = useState({
    code: "",
    name: "",
    address: "",
    bedrooms: "5",
    bathrooms: "4",
    max_guests: "20",
    base_rate_php: "10000",
    weekend_rate_php: "13000",
    holiday_rate_php: "",
    extra_guest_fee_php: "500",
  });

  const [editForm, setEditForm] = useState({
    name: "",
    address: "",
    bedrooms: "6",
    bathrooms: "4",
    max_guests: "20",
    base_rate_php: "12000",
    weekend_rate_php: "",
    holiday_rate_php: "",
    cleaning_fee_php: "0",
    extra_guest_fee_php: "500",
  });
  const [editTiers, setEditTiers] = useState<TierDraft[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/properties?include_units=true");
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to load villas");
      setProperties(json.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading villas");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openEditVilla(prop: Property, unit?: RentableUnit) {
    setNotice(null);
    setError(null);
    setEditingProp(prop);
    setEditingUnit(unit ?? null);
    setEditForm({
      name: unit ? unit.name : prop.name,
      address: prop.address,
      bedrooms: String(unit?.bedrooms ?? 5),
      bathrooms: String(unit?.bathrooms ?? 4),
      max_guests: String(unit?.max_guests ?? 20),
      base_rate_php: String((unit?.base_nightly_rate_centavos ?? 1000000) / 100),
      weekend_rate_php:
        unit?.weekend_nightly_rate_centavos != null
          ? String(unit.weekend_nightly_rate_centavos / 100)
          : "",
      holiday_rate_php:
        unit?.holiday_nightly_rate_centavos != null
          ? String(unit.holiday_nightly_rate_centavos / 100)
          : "",
      cleaning_fee_php: String((unit?.cleaning_fee_centavos ?? 0) / 100),
      extra_guest_fee_php: String((unit?.extra_guest_fee_centavos ?? 50000) / 100),
    });
    setEditTiers(
      (unit?.pricing_tiers ?? []).map((t) => ({
        label: t.label,
        min_guests: String(t.min_guests),
        max_guests: String(t.max_guests),
        rooms_included:
          t.rooms_included != null ? String(t.rooms_included) : "",
        weekday_php: String(t.weekday_rate_centavos / 100),
        weekend_php:
          t.weekend_rate_centavos != null
            ? String(t.weekend_rate_centavos / 100)
            : "",
      }))
    );
  }

  function addTierRow() {
    const lastMax =
      editTiers.length > 0 ? Number(editTiers[editTiers.length - 1].max_guests) || 10 : 0;
    const nextMin = lastMax + 1;
    const nextMax = lastMax + 5;
    setEditTiers([
      ...editTiers,
      {
        label: `${nextMin}–${nextMax} pax`,
        min_guests: String(nextMin),
        max_guests: String(nextMax),
        rooms_included: editForm.bedrooms || "",
        weekday_php: editForm.base_rate_php || "12000",
        weekend_php: editForm.weekend_rate_php || "",
      },
    ]);
  }

  async function handleSaveVillaEdits(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProp) return;
    setError(null);
    setNotice(null);
    try {
      const tiersPayload = editTiers.map((t) => ({
        label: t.label.trim() || `${t.min_guests}-${t.max_guests} pax`,
        min_guests: Number(t.min_guests),
        max_guests: Number(t.max_guests),
        rooms_included: t.rooms_included.trim() ? Number(t.rooms_included) : null,
        weekday_rate_centavos: pesosToCentavos(t.weekday_php),
        weekend_rate_centavos: t.weekend_php ? pesosToCentavos(t.weekend_php) : null,
      }));

      // 1. Update parent Property name/address
      const propRes = await fetch(`/api/v1/properties/${editingProp.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editForm.name.split(" (")[0].trim() || editForm.name.trim(),
          address: editForm.address.trim(),
        }),
      });
      if (!propRes.ok) {
        const pj = await propRes.json().catch(() => null);
        throw new Error(pj?.error?.message ?? "Failed to update villa info");
      }

      const unitPayload = {
        name: editForm.name.trim(),
        bedrooms: Number(editForm.bedrooms),
        bathrooms: Number(editForm.bathrooms),
        max_guests: Number(editForm.max_guests),
        base_nightly_rate_centavos: pesosToCentavos(editForm.base_rate_php),
        weekend_nightly_rate_centavos: editForm.weekend_rate_php.trim()
          ? pesosToCentavos(editForm.weekend_rate_php)
          : null,
        holiday_nightly_rate_centavos: editForm.holiday_rate_php.trim()
          ? pesosToCentavos(editForm.holiday_rate_php)
          : null,
        cleaning_fee_centavos: pesosToCentavos(editForm.cleaning_fee_php || "0"),
        security_deposit_centavos: 0,
        extra_guest_fee_centavos: pesosToCentavos(editForm.extra_guest_fee_php || "0"),
        pricing_tiers: tiersPayload,
      };

      // 2. Update existing unit OR create the unit if this property had none yet
      if (editingUnit) {
        const res = await fetch(`/api/v1/units/${editingUnit.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(unitPayload),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message ?? "Failed to update villa pricing");
      } else {
        const res = await fetch(`/api/v1/properties/${editingProp.id}/units`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...unitPayload,
            code: editingProp.code,
            unit_type: "whole_property",
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message ?? "Failed to save villa pricing");
      }

      setNotice(`Saved "${editForm.name.trim()}" — updated on Calendar & FB Poster!`);
      setEditingProp(null);
      setEditingUnit(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid input");
    }
  }

  async function handleCreateVilla(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const baseRateCentavos = pesosToCentavos(newVillaForm.base_rate_php);
      const weekendRateCentavos = newVillaForm.weekend_rate_php.trim()
        ? pesosToCentavos(newVillaForm.weekend_rate_php)
        : null;
      const holidayRateCentavos = newVillaForm.holiday_rate_php.trim()
        ? pesosToCentavos(newVillaForm.holiday_rate_php)
        : null;
      const extraGuestFeeCentavos = pesosToCentavos(newVillaForm.extra_guest_fee_php || "0");

      const res = await fetch("/api/v1/properties", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: newVillaForm.code,
          name: newVillaForm.name,
          property_type: "villa",
          address: newVillaForm.address,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Failed to create villa");
        return;
      }

      const createdProp: Property | undefined = json.data;
      if (createdProp?.id) {
        const bedrooms = Number(newVillaForm.bedrooms) || 1;
        const unitRes = await fetch(`/api/v1/properties/${createdProp.id}/units`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: newVillaForm.code,
            name: `${newVillaForm.name.trim()} (${bedrooms} Rooms)`,
            unit_type: "whole_property",
            max_guests: Number(newVillaForm.max_guests) || 15,
            bedrooms,
            bathrooms: Number(newVillaForm.bathrooms) || 1,
            bed_config: `${bedrooms} Bedrooms`,
            base_nightly_rate_centavos: baseRateCentavos,
            weekend_nightly_rate_centavos: weekendRateCentavos,
            holiday_nightly_rate_centavos: holidayRateCentavos,
            cleaning_fee_centavos: 0,
            security_deposit_centavos: 0,
            extra_guest_fee_centavos: extraGuestFeeCentavos,
          }),
        });
        const unitJson = await unitRes.json();
        if (!unitRes.ok) {
          setError(unitJson?.error?.message ?? "Villa created, but failed to save pricing.");
        } else {
          setNotice(
            `Added "${newVillaForm.name.trim()}" — it is now live on the Calendar & FB Poster!`
          );
        }
      }

      setNewVillaForm({
        code: "",
        name: "",
        address: "",
        bedrooms: "5",
        bathrooms: "4",
        max_guests: "20",
        base_rate_php: "10000",
        weekend_rate_php: "13000",
        holiday_rate_php: "",
        extra_guest_fee_php: "500",
      });
      setShowAddForm(false);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid numeric input");
    }
  }

  async function handleToggleArchive(prop: Property) {
    setError(null);
    setNotice(null);
    const nextActive = !prop.is_active;
    const res = await fetch(`/api/v1/properties/${prop.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: nextActive }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to update villa status");
      return;
    }
    setNotice(
      nextActive
        ? `Restored "${prop.name}" — now visible on Calendar & FB Poster.`
        : `Archived "${prop.name}" — hidden from Calendar & FB Poster.`
    );
    load();
  }

  async function handleRemoveVilla(prop: Property) {
    if (
      !window.confirm(
        `Remove "${prop.name}" from your villas, Calendar, and FB Poster?`
      )
    ) {
      return;
    }
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/v1/properties/${prop.id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to remove villa");
      return;
    }
    setNotice(
      json.data?.archived
        ? `Removed "${prop.name}" from Calendar & FB Poster (past bookings kept safely in Reports).`
        : `Removed "${prop.name}".`
    );
    load();
  }

  const activeProperties = properties.filter((p) => p.is_active);
  const archivedProperties = properties.filter((p) => !p.is_active);
  const visibleProperties = showArchived ? properties : activeProperties;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gold & Green Villas"
        description="Manage your villas, room counts, max pax, holiday rates, and pax-tiered pricing."
        actions={
          <div className="flex items-center gap-2">
            {archivedProperties.length > 0 && (
              <button
                type="button"
                onClick={() => setShowArchived((v) => !v)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                {showArchived
                  ? "Hide Archived"
                  : `Show Archived (${archivedProperties.length})`}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className={BTN_PRIMARY}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add Villa
            </button>
          </div>
        }
      />

      {error && <AlertBanner variant="error" message={error} />}
      {notice && <AlertBanner variant="success" message={notice} />}

      {/* Unified Edit Villa & Pricing Modal */}
      {editingProp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <form
            onSubmit={handleSaveVillaEdits}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Edit Villa: {editingUnit?.name ?? editingProp.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Update villa details, room count, capacity, holiday/peak rate, and pax pricing tiers (PHP).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingProp(null);
                  setEditingUnit(null);
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">Villa Name</label>
                <input
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Address</label>
                <input
                  required
                  value={editForm.address}
                  onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Rooms (Bedrooms)</label>
                <input
                  required
                  type="number"
                  min={0}
                  value={editForm.bedrooms}
                  onChange={(e) => setEditForm({ ...editForm, bedrooms: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Bathrooms</label>
                <input
                  required
                  type="number"
                  step="0.5"
                  min={0}
                  value={editForm.bathrooms}
                  onChange={(e) => setEditForm({ ...editForm, bathrooms: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Max Guests (Pax)</label>
                <input
                  required
                  type="number"
                  min={1}
                  value={editForm.max_guests}
                  onChange={(e) => setEditForm({ ...editForm, max_guests: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Base Mon–Thu (PHP)</label>
                <input
                  required
                  value={editForm.base_rate_php}
                  onChange={(e) => setEditForm({ ...editForm, base_rate_php: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Base Fri–Sun (PHP)</label>
                <input
                  value={editForm.weekend_rate_php}
                  onChange={(e) => setEditForm({ ...editForm, weekend_rate_php: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Holiday / Peak Rate (PHP)</label>
                <input
                  placeholder="Optional (e.g. 25000)"
                  value={editForm.holiday_rate_php}
                  onChange={(e) => setEditForm({ ...editForm, holiday_rate_php: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Excess Pax Fee / Night (PHP)</label>
                <input
                  value={editForm.extra_guest_fee_php}
                  onChange={(e) => setEditForm({ ...editForm, extra_guest_fee_php: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Pax Pricing Tiers */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-900">Pax Pricing Tiers</div>
                  <div className="text-xs text-slate-500">
                    Set different prices by headcount for Mon–Thu vs. Fri–Sun (e.g., 1–10 pax, 11–15 pax, 16–20 pax).
                  </div>
                </div>
                <button
                  type="button"
                  onClick={addTierRow}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Tier
                </button>
              </div>

              {editTiers.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No pax tiers set — using Base Weekday/Weekend rates. Click &ldquo;Add Tier&rdquo; to set 10 pax vs 20 pax rates.
                </p>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-12 gap-2 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    <span className="col-span-3">Package Label</span>
                    <span className="col-span-1">Min</span>
                    <span className="col-span-1">Max</span>
                    <span className="col-span-2">Rooms Open</span>
                    <span className="col-span-2">Mon–Thu ₱</span>
                    <span className="col-span-2">Fri–Sun ₱</span>
                    <span className="col-span-1" />
                  </div>
                  {editTiers.map((tier, idx) => (
                    <div key={idx} className="grid grid-cols-12 items-center gap-2">
                      <input
                        placeholder="Label (e.g. Up to 10 pax)"
                        value={tier.label}
                        onChange={(e) => {
                          const next = [...editTiers];
                          next[idx] = { ...tier, label: e.target.value };
                          setEditTiers(next);
                        }}
                        className="col-span-3 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        min={1}
                        placeholder="Min"
                        value={tier.min_guests}
                        onChange={(e) => {
                          const next = [...editTiers];
                          next[idx] = { ...tier, min_guests: e.target.value };
                          setEditTiers(next);
                        }}
                        className="col-span-1 rounded-lg border border-slate-300 bg-white px-1.5 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        min={1}
                        placeholder="Max"
                        value={tier.max_guests}
                        onChange={(e) => {
                          const next = [...editTiers];
                          next[idx] = { ...tier, max_guests: e.target.value };
                          setEditTiers(next);
                        }}
                        className="col-span-1 rounded-lg border border-slate-300 bg-white px-1.5 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        min={1}
                        max={50}
                        placeholder="e.g. 3"
                        value={tier.rooms_included}
                        onChange={(e) => {
                          const next = [...editTiers];
                          next[idx] = { ...tier, rooms_included: e.target.value };
                          setEditTiers(next);
                        }}
                        className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                      <input
                        placeholder="Mon–Thu ₱"
                        value={tier.weekday_php}
                        onChange={(e) => {
                          const next = [...editTiers];
                          next[idx] = { ...tier, weekday_php: e.target.value };
                          setEditTiers(next);
                        }}
                        className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                      <input
                        placeholder="Fri–Sun ₱"
                        value={tier.weekend_php}
                        onChange={(e) => {
                          const next = [...editTiers];
                          next[idx] = { ...tier, weekend_php: e.target.value };
                          setEditTiers(next);
                        }}
                        className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setEditTiers(editTiers.filter((_, i) => i !== idx))}
                        className="col-span-1 flex justify-center rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingProp(null);
                  setEditingUnit(null);
                }}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <Save className="h-4 w-4" /> Save Villa &amp; Prices
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Unified Add Villa Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateVilla}
          className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-3"
        >
          <div className="sm:col-span-3">
            <div className="text-sm font-semibold text-slate-900">New Villa</div>
            <p className="text-xs text-slate-500">
              Adds a ready-to-book villa that immediately appears on the Calendar &amp; FB Poster.
            </p>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Code</label>
            <input
              required
              placeholder="e.g. VILLA-3"
              value={newVillaForm.code}
              onChange={(e) => setNewVillaForm({ ...newVillaForm, code: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Villa Name</label>
            <input
              required
              placeholder="e.g. Sunset Villa"
              value={newVillaForm.name}
              onChange={(e) => setNewVillaForm({ ...newVillaForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Address</label>
            <input
              required
              placeholder="Full Address"
              value={newVillaForm.address}
              onChange={(e) => setNewVillaForm({ ...newVillaForm, address: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Rooms (Bedrooms)</label>
            <input
              required
              type="number"
              min={0}
              value={newVillaForm.bedrooms}
              onChange={(e) => setNewVillaForm({ ...newVillaForm, bedrooms: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Bathrooms</label>
            <input
              required
              type="number"
              step="0.5"
              min={0}
              value={newVillaForm.bathrooms}
              onChange={(e) => setNewVillaForm({ ...newVillaForm, bathrooms: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Max Guests (Pax)</label>
            <input
              required
              type="number"
              min={1}
              value={newVillaForm.max_guests}
              onChange={(e) => setNewVillaForm({ ...newVillaForm, max_guests: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Base Mon–Thu (PHP)</label>
            <input
              required
              value={newVillaForm.base_rate_php}
              onChange={(e) => setNewVillaForm({ ...newVillaForm, base_rate_php: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Base Fri–Sun (PHP)</label>
            <input
              value={newVillaForm.weekend_rate_php}
              onChange={(e) => setNewVillaForm({ ...newVillaForm, weekend_rate_php: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Holiday / Peak Rate (PHP)</label>
            <input
              placeholder="Optional"
              value={newVillaForm.holiday_rate_php}
              onChange={(e) => setNewVillaForm({ ...newVillaForm, holiday_rate_php: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex gap-2 sm:col-span-3">
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Save Villa
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <LoadingState label="Loading villas..." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visibleProperties.map((prop) => {
            const primaryUnit = (prop.rentable_units ?? [])[0];
            const isArchived = !prop.is_active;

            return (
              <div
                key={prop.id}
                className={`rounded-xl border p-5 transition ${
                  isArchived
                    ? "border-slate-200 bg-slate-50/80 opacity-75"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 rounded-lg bg-emerald-50 p-2 text-emerald-700">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900">
                          {primaryUnit?.name ?? prop.name}
                        </h2>
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
                          {prop.code}
                        </span>
                        {isArchived && (
                          <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            Archived
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {prop.address} • 2:00 PM In / 11:00 AM Out (22h)
                      </p>
                      {primaryUnit && (
                        <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                          <BedDouble className="h-3.5 w-3.5 text-emerald-600" />
                          {primaryUnit.bedrooms} Rooms • {primaryUnit.bathrooms} Baths • Max{" "}
                          {primaryUnit.max_guests} pax
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Pricing Display */}
                <div className="mt-4">
                  {!primaryUnit ? (
                    <div className="rounded-lg border border-dashed border-amber-300 bg-amber-50/70 p-3 text-xs text-amber-900">
                      Pricing not configured yet — click <strong>Edit Villa &amp; Prices</strong> below to make it live on the Calendar &amp; FB Poster.
                    </div>
                  ) : (primaryUnit.pricing_tiers ?? []).length > 0 ? (
                    <div className="space-y-1 rounded-lg bg-slate-50 p-3 text-xs">
                      <div className="font-semibold text-slate-500">Pax Pricing Tiers:</div>
                      {(primaryUnit.pricing_tiers ?? []).map((t, i) => (
                        <div key={i} className="flex items-center justify-between text-slate-700">
                          <span>
                            {t.label}
                            {t.rooms_included ? ` · ${t.rooms_included} Rooms` : ""}
                            {` (${t.min_guests}–${t.max_guests} pax)`}
                          </span>
                          <span className="font-semibold text-emerald-700">
                            Mon–Thu {formatPhp(t.weekday_rate_centavos)}
                            {t.weekend_rate_centavos != null
                              ? ` · Fri–Sun ${formatPhp(t.weekend_rate_centavos)}`
                              : ""}
                          </span>
                        </div>
                      ))}
                      {primaryUnit.holiday_nightly_rate_centavos != null && (
                        <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 text-amber-800">
                          <span className="font-medium">Holiday / Peak Dates</span>
                          <span className="font-semibold">
                            {formatPhp(primaryUnit.holiday_nightly_rate_centavos)}/night
                          </span>
                        </div>
                      )}
                      {primaryUnit.extra_guest_fee_centavos > 0 && (
                        <div className="pt-1 text-[11px] text-slate-500">
                          Excess pax: +{formatPhp(primaryUnit.extra_guest_fee_centavos)}/head/night
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1 rounded-lg bg-slate-50 p-3 text-xs">
                      <div className="font-semibold text-emerald-700">
                        Mon–Thu {formatPhp(primaryUnit.base_nightly_rate_centavos)}/night
                        {primaryUnit.weekend_nightly_rate_centavos != null
                          ? ` · Fri–Sun ${formatPhp(primaryUnit.weekend_nightly_rate_centavos)}/night`
                          : ""}
                      </div>
                      {primaryUnit.holiday_nightly_rate_centavos != null && (
                        <div className="font-semibold text-amber-800">
                          Holiday / Peak: {formatPhp(primaryUnit.holiday_nightly_rate_centavos)}/night
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Actions Footer */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => openEditVilla(prop, primaryUnit)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit Villa &amp; Prices
                  </button>

                  <div className="flex items-center gap-1.5">
                    {isArchived ? (
                      <button
                        type="button"
                        onClick={() => handleToggleArchive(prop)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Restore
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRemoveVilla(prop)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    )}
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
