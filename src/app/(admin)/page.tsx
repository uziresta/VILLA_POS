"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Plus,
  Receipt,
  RotateCcw,
} from "lucide-react";
import { formatPhp } from "@/lib/money";
import {
  AlertBanner,
  BTN_PRIMARY,
  BTN_SECONDARY,
  Card,
  EmptyState,
  PageHeader,
} from "@/components/ui";
import type { BookingStatus, PaymentStatus } from "@/lib/types";

interface VillaStayBrief {
  id: string;
  booking_ref: string;
  guest_name: string;
  check_in_date: string;
  check_out_date: string;
  total_amount_centavos: number;
  payment_status: string;
}

interface VillaBoardItem {
  property_id: string;
  unit_id: string;
  name: string;
  unit_label: string;
  bedrooms: number;
  is_gold: boolean;
  occupied_today: boolean;
  current_booking: VillaStayBrief | null;
  next_booking: VillaStayBrief | null;
  week: Array<{
    date: string;
    day_short: string;
    day_num: string;
    status: "available" | "booked" | "blocked";
    guest_name: string | null;
  }>;
}

interface UnpaidItem {
  id: string;
  booking_ref: string;
  guest_name: string;
  property_name: string;
  check_in_date: string;
  check_out_date: string;
  total_amount_centavos: number;
}

interface DashboardData {
  date: string;
  month: string;
  total_units: number;
  available_units_today: number;
  occupied_units_today: number;
  check_ins_today: number;
  check_outs_today: number;
  monthly_bookings_count: number;
  monthly_unpaid_count?: number;
  monthly_revenue_centavos: number;
  monthly_expenses_centavos: number;
  monthly_net_profit_centavos: number;
  occupancy_rate_percent: number;
  villas?: VillaBoardItem[];
  unpaid_bookings?: UnpaidItem[];
  upcoming_reservations: Array<{
    id: string;
    booking_ref: string;
    status: BookingStatus;
    payment_status?: PaymentStatus;
    check_in_date: string;
    check_out_date: string;
    total_amount_centavos: number;
    guest?: { full_name: string } | Array<{ full_name: string }> | null;
    rentable_unit?: { name: string } | Array<{ name: string }> | null;
    property?: { name: string } | Array<{ name: string }> | null;
  }>;
}

function pickName(
  val: { name?: string; full_name?: string } | Array<{ name?: string; full_name?: string }> | null | undefined,
  key: "name" | "full_name",
  fallback: string
): string {
  const obj = Array.isArray(val) ? val[0] : val;
  return obj?.[key] ?? fallback;
}

function formatReadableDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/dashboard/summary", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to load dashboard");
      setData(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading dashboard");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function togglePaid(bookingId: string, ref: string, markPaid: boolean) {
    setBusyId(bookingId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payment_status: markPaid ? "fully_paid" : "unpaid",
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to update payment status");
      setNotice(
        markPaid
          ? `${ref} verified as Paid — monthly revenue and net profit updated.`
          : `${ref} reverted to Unpaid — excluded from monthly totals.`
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment update failed");
    } finally {
      setBusyId(null);
    }
  }

  if (error && !data) return <AlertBanner variant="error" message={error} />;

  if (!data) {
    return (
      <div className="space-y-6" role="status" aria-label="Loading front-desk folio">
        <div className="h-9 w-56 animate-pulse rounded-lg bg-[#EAE3D5]" />
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
            <div className="h-56 animate-pulse rounded-2xl border border-[#E2DACE] bg-white" />
            <div className="h-56 animate-pulse rounded-2xl border border-[#E2DACE] bg-white" />
          </div>
          <div className="h-56 animate-pulse rounded-2xl border border-[#E2DACE] bg-white lg:col-span-4" />
        </div>
        <div className="h-24 animate-pulse rounded-2xl border border-[#E2DACE] bg-white" />
      </div>
    );
  }

  const villas = data.villas ?? [];
  const unpaidQueue = data.unpaid_bookings ?? [];
  const netProfit = data.monthly_net_profit_centavos;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Front-Desk Overview"
        description={`${formatReadableDate(data.date)} · Asia/Manila`}
        actions={
          <>
            <Link href="/expenses?new=1" className={BTN_SECONDARY}>
              <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
              Add Expense
            </Link>
            <Link href="/calendar" className={BTN_SECONDARY}>
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              Calendar
            </Link>
            <Link href="/bookings?new=1" className={BTN_PRIMARY}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New Booking
            </Link>
          </>
        }
      />

      {error && <AlertBanner variant="error" message={error} />}
      {notice && <AlertBanner variant="success" message={notice} />}

      {/* Opening Band: Twin-Villa Live Key Board (8 cols) + Payment Verification Queue (4 cols) */}
      <div className="grid items-start gap-5 lg:grid-cols-12">
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
          {villas.map((v) => {
            const stay = v.current_booking ?? v.next_booking;
            const isOccupied = v.occupied_today;
            return (
              <Card key={v.unit_id} className="overflow-hidden">
                {/* Full-width Villa Identity Band */}
                <div
                  className={`flex items-center justify-between border-b px-5 py-3.5 ${
                    v.is_gold
                      ? "border-[#ECD9B4] bg-[#FDF6E7]"
                      : "border-[#C2E3DA] bg-[#EAF6F2]"
                  }`}
                >
                  <div>
                    <h2 className="text-base font-bold text-[#13312A]">{v.name}</h2>
                    <p className="text-xs text-[#566660]">{v.bedrooms} Bedrooms</p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      isOccupied
                        ? v.is_gold
                          ? "bg-[#A6721B] text-white"
                          : "bg-[#0F6E61] text-white"
                        : "bg-white text-[#13312A] ring-1 ring-[#D4CBB9]"
                    }`}
                  >
                    {isOccupied ? "Occupied Today" : "Open Today"}
                  </span>
                </div>

                {/* Live Guest Summary + 7-Day Availability Strip */}
                <div className="space-y-4 p-5">
                  {stay ? (
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#566660]">
                          {isOccupied ? "Current Guest" : "Next Arrival"}
                        </div>
                        <div className="truncate text-sm font-semibold text-[#192622]">
                          {stay.guest_name}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-[#65746E]">
                          {stay.booking_ref} · {stay.check_in_date.slice(5)} → {stay.check_out_date.slice(5)}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="tabular-nums text-sm font-bold text-[#13312A]">
                          {formatPhp(stay.total_amount_centavos)}
                        </div>
                        <span
                          className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            stay.payment_status === "fully_paid"
                              ? "bg-[#E0F3ED] text-[#0F6E61]"
                              : "bg-[#FDF3DC] text-[#8A5A10]"
                          }`}
                        >
                          {stay.payment_status === "fully_paid" ? "Paid" : "Unpaid"}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-[#192622]">No upcoming stays</div>
                        <div className="text-xs text-[#65746E]">Open for instant booking</div>
                      </div>
                      <Link
                        href={`/bookings?new=1&unit_id=${v.unit_id}&check_in=${data.date}`}
                        className="rounded-full bg-[#13312A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E493F]"
                      >
                        Book
                      </Link>
                    </div>
                  )}

                  {/* 7-Day Interactive Strip */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-[#65746E]">
                      <span>Next 7 Days</span>
                      <Link href="/calendar" className="text-[#0F6E61] hover:underline">
                        Full calendar
                      </Link>
                    </div>
                    <div className="grid grid-cols-7 gap-1.5">
                      {v.week.map((day) => {
                        const isBusy = day.status === "booked";
                        const isBlocked = day.status === "blocked";
                        const tileClass = isBusy
                          ? v.is_gold
                            ? "bg-[#A6721B] text-white"
                            : "bg-[#0F6E61] text-white"
                          : isBlocked
                            ? "bg-rose-100 text-rose-800 line-through"
                            : "bg-[#F2EDE3] text-[#4A5A54] hover:bg-[#E7DFCF]";

                        return (
                          <Link
                            key={day.date}
                            href={
                              day.status === "available"
                                ? `/bookings?new=1&unit_id=${v.unit_id}&check_in=${day.date}`
                                : "/calendar"
                            }
                            title={
                              day.guest_name
                                ? `${day.date}: ${day.guest_name}`
                                : `${day.date}: ${day.status}`
                            }
                            className={`flex flex-col items-center rounded-lg py-1.5 text-center transition ${tileClass}`}
                          >
                            <span className="text-[9px] font-medium uppercase opacity-80">
                              {day.day_short.slice(0, 2)}
                            </span>
                            <span className="tabular-nums text-xs font-bold">{day.day_num}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        {/* Actionable Payment Verification Queue */}
        <Card className="overflow-hidden lg:col-span-4">
          <div className="flex items-center justify-between border-b border-[#E2DACE] bg-[#FAF8F3] px-5 py-3.5">
            <div>
              <h2 className="text-sm font-bold text-[#13312A]">Payment Verification</h2>
              <p className="text-xs text-[#566660]">
                {unpaidQueue.length > 0
                  ? `${unpaidQueue.length} unpaid excluded from Analytics`
                  : "All active bookings verified"}
              </p>
            </div>
            <Link
              href="/bookings?payment=unpaid"
              className="text-xs font-semibold text-[#0F6E61] hover:underline"
            >
              All
            </Link>
          </div>

          {unpaidQueue.length === 0 ? (
            <div className="flex items-center gap-3 px-5 py-8 text-sm text-[#0F6E61]">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="font-medium">Every confirmed booking is marked Paid.</span>
            </div>
          ) : (
            <ul className="divide-y divide-[#EFEAE0]">
              {unpaidQueue.map((item) => {
                const isGold = item.property_name.toLowerCase().includes("gold");
                return (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            isGold ? "bg-[#A6721B]" : "bg-[#0F6E61]"
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate text-sm font-semibold text-[#192622]">
                          {item.guest_name}
                        </span>
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-[#65746E]">
                        {item.booking_ref} · {formatPhp(item.total_amount_centavos)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => togglePaid(item.id, item.booking_ref, true)}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full bg-[#0F6E61] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0C594F] disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Paid
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {/* Unified Monthly Financial Strip (Zero 4-Card SaaS Clutter) */}
      <Card className="overflow-hidden">
        <div className="grid divide-y divide-[#EFEAE0] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
          <div className="p-5">
            <div className="text-xs font-medium text-[#566660]">Verified Month Revenue</div>
            <div className="tabular-nums mt-1.5 text-2xl font-bold text-[#0F6E61]">
              {formatPhp(data.monthly_revenue_centavos)}
            </div>
            <div className="mt-1 text-xs text-[#65746E]">
              {data.monthly_bookings_count} paid
              {data.monthly_unpaid_count ? ` · ${data.monthly_unpaid_count} unpaid` : ""}
            </div>
          </div>
          <div className="p-5">
            <div className="text-xs font-medium text-[#566660]">Month Expenses</div>
            <div className="tabular-nums mt-1.5 text-2xl font-bold text-[#A6721B]">
              {formatPhp(data.monthly_expenses_centavos)}
            </div>
            <div className="mt-1 text-xs text-[#65746E]">Gold, Green &amp; Shared Business</div>
          </div>
          <div className="p-5">
            <div className="text-xs font-medium text-[#566660]">Month Net Profit</div>
            <div
              className={`tabular-nums mt-1.5 text-2xl font-bold ${
                netProfit >= 0 ? "text-[#13312A]" : "text-rose-700"
              }`}
            >
              {formatPhp(netProfit)}
            </div>
            <div className="mt-1 text-xs text-[#65746E]">Revenue − Expenses</div>
          </div>
          <div className="p-5">
            <div className="text-xs font-medium text-[#566660]">Today&apos;s Turnovers</div>
            <div className="tabular-nums mt-1.5 text-2xl font-bold text-[#13312A]">
              {data.available_units_today} / {data.total_units} open
            </div>
            <div className="mt-1 text-xs text-[#65746E]">
              {data.check_ins_today} in (2 PM) · {data.check_outs_today} out (11 AM)
            </div>
          </div>
        </div>
      </Card>

      {/* Upcoming Bookings Folio Ledger */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E2DACE] bg-[#FAF8F3] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-bold text-[#13312A]">Upcoming Bookings</h2>
            <p className="text-xs text-[#566660]">Active stays ordered by arrival date</p>
          </div>
          <Link
            href="/bookings"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F6E61] hover:underline"
          >
            Records &amp; Lookup <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {data.upcoming_reservations.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No upcoming bookings yet"
              description="Add a booking for Gold Villa or Green Villa to populate your calendar and folio."
              action={
                <Link href="/bookings?new=1" className={BTN_PRIMARY}>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" /> New Booking
                </Link>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2DACE] bg-[#F7F4EC] text-[11px] font-semibold uppercase tracking-wider text-[#566660]">
                <tr>
                  <th className="px-5 py-2.5">Ref #</th>
                  <th className="px-4 py-2.5">Villa</th>
                  <th className="px-4 py-2.5">Guest</th>
                  <th className="px-4 py-2.5">Dates</th>
                  <th className="px-4 py-2.5 text-right">Price</th>
                  <th className="px-5 py-2.5 text-right">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {data.upcoming_reservations.map((b) => {
                  const villaName = pickName(
                    b.property,
                    "name",
                    pickName(b.rentable_unit, "name", "Villa")
                  );
                  const guestName = pickName(b.guest, "full_name", "Guest");
                  const isGold = villaName.toLowerCase().includes("gold");
                  const isPaid = b.payment_status === "fully_paid";

                  return (
                    <tr key={b.id} className="transition hover:bg-[#FAF8F3]">
                      <td className="px-5 py-3 font-mono text-xs font-medium text-[#566660]">
                        {b.booking_ref}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#192622]">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              isGold ? "bg-[#A6721B]" : "bg-[#0F6E61]"
                            }`}
                            aria-hidden="true"
                          />
                          {villaName}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-[#192622]">{guestName}</td>
                      <td className="tabular-nums px-4 py-3 font-mono text-xs text-[#566660]">
                        {b.check_in_date} → {b.check_out_date}
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right text-xs font-bold text-[#13312A]">
                        {formatPhp(b.total_amount_centavos)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {isPaid ? (
                          <button
                            type="button"
                            disabled={busyId === b.id}
                            onClick={() => togglePaid(b.id, b.booking_ref, false)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#E5C992] bg-[#FDF5E3] px-2.5 py-1 text-[11px] font-semibold text-[#8A5A10] hover:bg-[#F9EAC6] disabled:opacity-50"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            Undo Paid
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === b.id}
                            onClick={() => togglePaid(b.id, b.booking_ref, true)}
                            className="inline-flex items-center gap-1 rounded-full bg-[#0F6E61] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0C594F] disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Paid
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
