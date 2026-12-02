"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Building2, BedDouble } from "lucide-react";
import { formatPhp, pesosToCentavos } from "@/lib/money";
import type { Property } from "@/lib/types";

export default function PropertiesPage() {
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showPropForm, setShowPropForm] = useState(false);
  const [unitForPropId, setUnitForPropId] = useState<string | null>(null);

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
    unit_type: "room",
    max_guests: "4",
    bedrooms: "1",
    bathrooms: "1",
    bed_config: "",
    base_rate_php: "5000",
    weekend_rate_php: "",
    cleaning_fee_php: "500",
    security_deposit_php: "2000",
  });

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
          <h1 className="text-2xl font-bold text-slate-900">Properties & Units</h1>
          <p className="text-sm text-slate-500">
            Manage properties and their individual rentable rooms/villas.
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
            placeholder="Code (e.g. VLA-TAG)"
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
      ) : properties.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No properties yet. Click &ldquo;Add Property&rdquo; to create your first villa or rental property.
        </div>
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
                    <p className="text-xs text-slate-500">{prop.address}</p>
                  </div>
                </div>

                <button
                  onClick={() =>
                    setUnitForPropId(unitForPropId === prop.id ? null : prop.id)
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Unit / Room
                </button>
              </div>

              {unitForPropId === prop.id && (
                <form
                  onSubmit={handleCreateUnit}
                  className="mt-4 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3"
                >
                  <input
                    required
                    placeholder="Unit Code (e.g. RM-101)"
                    value={unitForm.code}
                    onChange={(e) => setUnitForm({ ...unitForm, code: e.target.value })}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                  <input
                    required
                    placeholder="Unit Name (e.g. Garden Casita)"
                    value={unitForm.name}
                    onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                  <select
                    value={unitForm.unit_type}
                    onChange={(e) => setUnitForm({ ...unitForm, unit_type: e.target.value })}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="whole_property">Whole Property</option>
                    <option value="room">Room</option>
                    <option value="suite">Suite</option>
                    <option value="cabin">Cabin</option>
                  </select>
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
                  <input
                    placeholder="Weekend Rate (PHP, optional)"
                    value={unitForm.weekend_rate_php}
                    onChange={(e) => setUnitForm({ ...unitForm, weekend_rate_php: e.target.value })}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                  <input
                    placeholder="Cleaning Fee (PHP)"
                    value={unitForm.cleaning_fee_php}
                    onChange={(e) => setUnitForm({ ...unitForm, cleaning_fee_php: e.target.value })}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                  <input
                    placeholder="Security Deposit (PHP)"
                    value={unitForm.security_deposit_php}
                    onChange={(e) => setUnitForm({ ...unitForm, security_deposit_php: e.target.value })}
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

              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(prop.rentable_units ?? []).length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No rentable units added yet.
                  </p>
                ) : (
                  (prop.rentable_units ?? []).map((u) => (
                    <div
                      key={u.id}
                      className="rounded-lg border border-slate-200 p-3.5 text-sm"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 font-semibold text-slate-900">
                          <BedDouble className="h-4 w-4 text-slate-400" />
                          {u.name}
                        </div>
                        <span className="font-mono text-[11px] text-slate-500">
                          {u.code}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        Max {u.max_guests} guests • {u.bedrooms} BR • {u.bathrooms} BA
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                        <span className="font-semibold text-emerald-700">
                          {formatPhp(u.base_nightly_rate_centavos)}/night
                        </span>
                        {u.weekend_nightly_rate_centavos != null && (
                          <span className="text-slate-600">
                            Wknd: {formatPhp(u.weekend_nightly_rate_centavos)}
                          </span>
                        )}
                        <span className="text-slate-500">
                          Cleaning: {formatPhp(u.cleaning_fee_centavos)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
