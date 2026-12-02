"use client";

import { useCallback, useEffect, useState } from "react";
import { BedDouble, Building2, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { formatPhp, pesosToCentavos } from "@/lib/money";
import type { Property, RentableUnit } from "@/lib/types";

interface TierDraft {
  label: string;
  min_guests: string;
  max_guests: string;
  weekday_php: string;
  weekend_php: string;
}

export default function PropertiesPage() {
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showPropForm, setShowPropForm] = useState(false);
  const [unitForPropId, setUnitForPropId] = useState<string | null>(null);
  const [editingUnit, setEditingUnit] = useState<RentableUnit | null>(null);

  const [propForm, setPropForm] = useState({
    code: "",
    name: "",
    property_type: "villa",
    address: "",
    description: "",
  });

  const [unitForm, setUnitForm] = useState({
    code: "",
    name: "",
    unit_type: "whole_property",
    max_guests: "20",
    bedrooms: "6",
    bathrooms: "4",
    bed_config: "",
    base_rate_php: "12000",
    weekend_rate_php: "15000",
    cleaning_fee_php: "0",
    security_deposit_php: "3000",
    extra_guest_fee_php: "500",
  });

  const [editForm, setEditForm] = useState({
    name: "",
    bedrooms: "6",
    bathrooms: "4",
    max_guests: "20",
    base_rate_php: "12000",
    weekend_rate_php: "",
    cleaning_fee_php: "0",
    security_deposit_php: "3000",
    extra_guest_fee_php: "500",
  });
  const [editTiers, setEditTiers] = useState<TierDraft[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/properties?include_units=true");
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to load properties");
      setProperties(json.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading properties");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openEditUnit(u: RentableUnit) {
    setNotice(null);
    setError(null);
    setEditingUnit(u);
    setEditForm({
      name: u.name,
      bedrooms: String(u.bedrooms),
      bathrooms: String(u.bathrooms),
      max_guests: String(u.max_guests),
      base_rate_php: String(u.base_nightly_rate_centavos / 100),
      weekend_rate_php:
        u.weekend_nightly_rate_centavos != null
          ? String(u.weekend_nightly_rate_centavos / 100)
          : "",
      cleaning_fee_php: String(u.cleaning_fee_centavos / 100),
      security_deposit_php: String(u.security_deposit_centavos / 100),
      extra_guest_fee_php: String(u.extra_guest_fee_centavos / 100),
    });
    setEditTiers(
      (u.pricing_tiers ?? []).map((t) => ({
        label: t.label,
        min_guests: String(t.min_guests),
        max_guests: String(t.max_guests),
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
        weekday_php: editForm.base_rate_php || "12000",
        weekend_php: editForm.weekend_rate_php || "",
      },
    ]);
  }

  async function handleSaveUnitEdits(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUnit) return;
    setError(null);
    setNotice(null);
    try {
      const tiersPayload = editTiers.map((t) => ({
        label: t.label.trim() || `${t.min_guests}-${t.max_guests} pax`,
        min_guests: Number(t.min_guests),
        max_guests: Number(t.max_guests),
        weekday_rate_centavos: pesosToCentavos(t.weekday_php),
        weekend_rate_centavos: t.weekend_php ? pesosToCentavos(t.weekend_php) : null,
      }));

      const res = await fetch(`/api/v1/units/${editingUnit.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editForm.name,
          bedrooms: Number(editForm.bedrooms),
          bathrooms: Number(editForm.bathrooms),
          max_guests: Number(editForm.max_guests),
          base_nightly_rate_centavos: pesosToCentavos(editForm.base_rate_php),
          weekend_nightly_rate_centavos: editForm.weekend_rate_php
            ? pesosToCentavos(editForm.weekend_rate_php)
            : null,
          cleaning_fee_centavos: pesosToCentavos(editForm.cleaning_fee_php || "0"),
          security_deposit_centavos: pesosToCentavos(editForm.security_deposit_php || "0"),
          extra_guest_fee_centavos: pesosToCentavos(editForm.extra_guest_fee_php || "0"),
          pricing_tiers: tiersPayload,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to update villa");
      setNotice(`Updated "${editForm.name}" rooms & pax pricing tiers!`);
      setEditingUnit(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid input");
    }
  }

  async function handleCreateProperty(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/v1/properties", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...propForm,
        description: propForm.description || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Failed to create property");
      return;
    }
    setPropForm({ code: "", name: "", property_type: "villa", address: "", description: "" });
    setShowPropForm(false);
    load();
  }

  async function handleCreateUnit(e: React.FormEvent) {
    e.preventDefault();
    if (!unitForPropId) return;
    setError(null);
    try {
      const res = await fetch(`/api/v1/properties/${unitForPropId}/units`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: unitForm.code,
          name: unitForm.name,
          unit_type: unitForm.unit_type,
          max_guests: Number(unitForm.max_guests),
          bedrooms: Number(unitForm.bedrooms),
          bathrooms: Number(unitForm.bathrooms),
          bed_config: unitForm.bed_config || null,
          base_nightly_rate_centavos: pesosToCentavos(unitForm.base_rate_php),
          weekend_nightly_rate_centavos: unitForm.weekend_rate_php
            ? pesosToCentavos(unitForm.weekend_rate_php)
            : null,
          cleaning_fee_centavos: pesosToCentavos(unitForm.cleaning_fee_php || "0"),
          security_deposit_centavos: pesosToCentavos(unitForm.security_deposit_php || "0"),
          extra_guest_fee_centavos: pesosToCentavos(unitForm.extra_guest_fee_php || "0"),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Failed to add rentable unit");
        return;
      }
      setUnitForPropId(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid numeric input");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Properties & Villas</h1>
          <p className="text-sm text-slate-500">
            Customize room counts, max pax, and pax-tiered pricing (e.g., 10 pax vs. 20 pax) for each villa.
          </p>
        </div>
        <button
          onClick={() => setShowPropForm((v) => !v)}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> Add Property
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {notice}
        </div>
      )}

      {/* Edit Villa Rooms & Pax Pricing Tiers Modal */}
      {editingUnit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <form
            onSubmit={handleSaveUnitEdits}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Customize Villa: {editingUnit.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Set room count, capacity, excess pax fee, and custom pax pricing tiers (PHP).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUnit(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-medium text-slate-600">Villa / Unit Name</label>
                <input
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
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
                <label className="mb-1 block text-xs font-medium text-slate-600">Base Weekday (PHP)</label>
                <input
                  required
                  value={editForm.base_rate_php}
                  onChange={(e) => setEditForm({ ...editForm, base_rate_php: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Base Weekend (PHP)</label>
                <input
                  value={editForm.weekend_rate_php}
                  onChange={(e) => setEditForm({ ...editForm, weekend_rate_php: e.target.value })}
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
                    Set different prices by headcount (e.g., 1–10 pax, 11–15 pax, 16–20 pax).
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
                        className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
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
                        className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                      <input
                        placeholder="Wkday ₱"
                        value={tier.weekday_php}
                        onChange={(e) => {
                          const next = [...editTiers];
                          next[idx] = { ...tier, weekday_php: e.target.value };
                          setEditTiers(next);
                        }}
                        className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                      <input
                        placeholder="Wknd ₱"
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
                onClick={() => setEditingUnit(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <Save className="h-4 w-4" /> Save Villa & Prices
              </button>
            </div>
          </form>
        </div>
      )}

      {showPropForm && (
        <form
          onSubmit={handleCreateProperty}
          className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2"
        >
          <div className="sm:col-span-2 text-sm font-semibold text-slate-900">
            New Property
          </div>
          <input
            required
            placeholder="Code (e.g. VILLA-3)"
            value={propForm.code}
            onChange={(e) => setPropForm({ ...propForm, code: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            placeholder="Property Name"
            value={propForm.name}
            onChange={(e) => setPropForm({ ...propForm, name: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={propForm.property_type}
            onChange={(e) => setPropForm({ ...propForm, property_type: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="villa">Villa</option>
            <option value="resort">Resort</option>
            <option value="condo">Condo</option>
            <option value="house">House</option>
          </select>
          <input
            required
            placeholder="Full Address"
            value={propForm.address}
            onChange={(e) => setPropForm({ ...propForm, address: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex gap-2 sm:col-span-2">
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Save Property
            </button>
            <button
              type="button"
              onClick={() => setShowPropForm(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="text-sm text-slate-500">Loading properties...</div>
      ) : (
        <div className="space-y-4">
          {properties.map((prop) => (
            <div
              key={prop.id}
              className="rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 rounded-lg bg-emerald-50 p-2 text-emerald-700">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900">
                        {prop.name}
                      </h2>
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
                        {prop.code}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {prop.address} • Check-in 2:00 PM / Check-out 11:00 AM (22h)
                    </p>
                  </div>
                </div>

                <button
                  onClick={() =>
                    setUnitForPropId(unitForPropId === prop.id ? null : prop.id)
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Villa / Unit
                </button>
              </div>

              {unitForPropId === prop.id && (
                <form
                  onSubmit={handleCreateUnit}
                  className="mt-4 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3"
                >
                  <input
                    required
                    placeholder="Unit Code (e.g. VILLA-3)"
                    value={unitForm.code}
                    onChange={(e) => setUnitForm({ ...unitForm, code: e.target.value })}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                  <input
                    required
                    placeholder="Villa Name (e.g. Villa 3)"
                    value={unitForm.name}
                    onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                  <input
                    required
                    type="number"
                    min={0}
                    placeholder="Rooms (Bedrooms)"
                    value={unitForm.bedrooms}
                    onChange={(e) => setUnitForm({ ...unitForm, bedrooms: e.target.value })}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                  <input
                    required
                    type="number"
                    min={1}
                    placeholder="Max Guests"
                    value={unitForm.max_guests}
                    onChange={(e) => setUnitForm({ ...unitForm, max_guests: e.target.value })}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                  <input
                    required
                    placeholder="Base Nightly Rate (PHP)"
                    value={unitForm.base_rate_php}
                    onChange={(e) => setUnitForm({ ...unitForm, base_rate_php: e.target.value })}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Save Unit
                    </button>
                    <button
                      type="button"
                      onClick={() => setUnitForPropId(null)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-600"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {(prop.rentable_units ?? []).map((u) => (
                  <div
                    key={u.id}
                    className="rounded-xl border border-slate-200 p-4 text-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 font-bold text-slate-900">
                          <BedDouble className="h-4 w-4 text-emerald-600" />
                          {u.name}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {u.bedrooms} Rooms • {u.bathrooms} Baths • Max {u.max_guests} pax
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openEditUnit(u)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit Rooms & Prices
                      </button>
                    </div>

                    {(u.pricing_tiers ?? []).length > 0 ? (
                      <div className="mt-3 space-y-1 rounded-lg bg-slate-50 p-2.5 text-xs">
                        <div className="font-semibold text-slate-500">Pax Pricing Tiers:</div>
                        {(u.pricing_tiers ?? []).map((t, i) => (
                          <div key={i} className="flex items-center justify-between text-slate-700">
                            <span>
                              {t.label} ({t.min_guests}–{t.max_guests} pax)
                            </span>
                            <span className="font-semibold text-emerald-700">
                              {formatPhp(t.weekday_rate_centavos)}
                              {t.weekend_rate_centavos != null
                                ? ` / Wknd ${formatPhp(t.weekend_rate_centavos)}`
                                : ""}
                            </span>
                          </div>
                        ))}
                        {u.extra_guest_fee_centavos > 0 && (
                          <div className="pt-1 text-[11px] text-slate-500">
                            Excess pax: +{formatPhp(u.extra_guest_fee_centavos)}/head/night
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="mt-2 text-xs font-semibold text-emerald-700">
                        {formatPhp(u.base_nightly_rate_centavos)}/night
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
