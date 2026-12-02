"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Save } from "lucide-react";
import { formatPhp } from "@/lib/money";
import { renderMessageTemplate } from "@/lib/templates";
import type { Booking, MessageTemplate } from "@/lib/types";

export default function MessagesPage() {
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [bookingId, setBookingId] = useState<string>("");
  const [editSubject, setEditSubject] = useState("");
  const [editBody, setEditBody] = useState("");
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    const [tRes, bRes] = await Promise.all([
      fetch("/api/v1/message-templates"),
      fetch("/api/v1/bookings?page_size=50"),
    ]);
    const [tJson, bJson] = await Promise.all([tRes.json(), bRes.json()]);
    const list: MessageTemplate[] = tJson.data ?? [];
    setTemplates(list);
    setBookings(bJson.data ?? []);
    if (list.length > 0 && !selectedId) {
      setSelectedId(list[0].id);
      setEditSubject(list[0].subject ?? "");
      setEditBody(list[0].body);
    }
  }, [selectedId]);

  useEffect(() => {
    load();
  }, [load]);

  const selected = templates.find((t) => t.id === selectedId);
  const selectedBooking = bookings.find((b) => b.id === bookingId);

  function selectTemplate(tpl: MessageTemplate) {
    setSelectedId(tpl.id);
    setEditSubject(tpl.subject ?? "");
    setEditBody(tpl.body);
    setSaved(false);
  }

  async function saveTemplate() {
    if (!selected) return;
    const res = await fetch(`/api/v1/message-templates/${selected.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject: editSubject || null, body: editBody }),
    });
    if (res.ok) {
      setSaved(true);
      load();
    }
  }

  const vars = selectedBooking
    ? {
        guest_name: selectedBooking.guest?.full_name ?? "Guest",
        booking_ref: selectedBooking.booking_ref,
        property_name: selectedBooking.property?.name ?? "Property",
        unit_name: selectedBooking.rentable_unit?.name ?? "Unit",
        check_in_date: selectedBooking.check_in_date,
        check_out_date: selectedBooking.check_out_date,
        total_amount: formatPhp(selectedBooking.total_amount_centavos),
        balance_due: formatPhp(selectedBooking.total_amount_centavos),
      }
    : {
        guest_name: "Alex Sample Guest",
        booking_ref: "VPOS-202612-0001",
        property_name: "Villa Solis Tagaytay",
        unit_name: "Main Villa",
        check_in_date: "2026-12-15",
        check_out_date: "2026-12-17",
        total_amount: "₱32,000.00",
        balance_due: "₱22,000.00",
      };

  const previewText = renderMessageTemplate(editBody, vars);

  async function copyPreview() {
    await navigator.clipboard.writeText(previewText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Message Templates</h1>
        <p className="text-sm text-slate-500">
          Customize guest message templates, preview with live booking details, and copy to send.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3">
          {templates.map((t) => (
            <button
              key={t.id}
              onClick={() => selectTemplate(t)}
              className={`w-full rounded-lg px-3 py-2 text-left text-sm transition ${
                t.id === selectedId
                  ? "bg-emerald-50 font-semibold text-emerald-800"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <div>{t.name}</div>
              <div className="text-[11px] capitalize text-slate-400">{t.category}</div>
            </button>
          ))}
        </div>

        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              {selected?.name ?? "Select a template"}
            </h2>
            <select
              value={bookingId}
              onChange={(e) => setBookingId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              <option value="">Preview with sample guest...</option>
              {bookings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.booking_ref} — {b.guest?.full_name}
                </option>
              ))}
            </select>
          </div>

          <input
            value={editSubject}
            onChange={(e) => setEditSubject(e.target.value)}
            placeholder="Subject line"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <textarea
            rows={5}
            value={editBody}
            onChange={(e) => setEditBody(e.target.value)}
            className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs"
          />

          <div className="flex items-center gap-2">
            <button
              onClick={saveTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Save className="h-3.5 w-3.5" /> Save Template
            </button>
            {saved && <span className="text-xs text-emerald-700">Saved!</span>}
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-slate-500">
                Rendered Preview (Manual Copy — No Auto-Send)
              </span>
              <button
                onClick={copyPreview}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="whitespace-pre-wrap text-sm text-slate-800">{previewText}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
