import type { BookingStatus, PaymentStatus } from "@/lib/types";

const BOOKING_STYLES: Record<BookingStatus, string> = {
  inquiry: "bg-slate-100 text-slate-700",
  pending: "bg-amber-100 text-amber-800",
  confirmed: "bg-emerald-100 text-emerald-800",
  checked_in: "bg-sky-100 text-sky-800",
  checked_out: "bg-indigo-100 text-indigo-800",
  cancelled: "bg-rose-100 text-rose-700",
  no_show: "bg-zinc-200 text-zinc-700",
};

const PAYMENT_STYLES: Record<PaymentStatus, string> = {
  unpaid: "bg-rose-100 text-rose-700",
  deposit_paid: "bg-amber-100 text-amber-800",
  partially_paid: "bg-orange-100 text-orange-800",
  fully_paid: "bg-emerald-100 text-emerald-800",
  refunded: "bg-purple-100 text-purple-800",
  overdue: "bg-red-200 text-red-900",
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${BOOKING_STYLES[status] ?? "bg-slate-100 text-slate-700"}`}
    >
      {status.replace("_", " ")}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${PAYMENT_STYLES[status] ?? "bg-slate-100 text-slate-700"}`}
    >
      {status.replace("_", " ")}
    </span>
  );
}
