import type { BookingStatus, PaymentStatus } from "@/lib/types";

const BOOKING_STYLES: Record<BookingStatus, { pill: string; dot: string }> = {
  inquiry: {
    pill: "bg-zinc-100 text-zinc-700 ring-zinc-200",
    dot: "bg-zinc-400",
  },
  pending: {
    pill: "bg-amber-50 text-amber-800 ring-amber-200",
    dot: "bg-amber-500",
  },
  confirmed: {
    pill: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    dot: "bg-emerald-600",
  },
  checked_in: {
    pill: "bg-sky-50 text-sky-800 ring-sky-200",
    dot: "bg-sky-600",
  },
  checked_out: {
    pill: "bg-zinc-100 text-zinc-600 ring-zinc-200",
    dot: "bg-zinc-500",
  },
  cancelled: {
    pill: "bg-rose-50 text-rose-700 ring-rose-200",
    dot: "bg-rose-500",
  },
  no_show: {
    pill: "bg-zinc-100 text-zinc-600 ring-zinc-200",
    dot: "bg-zinc-400",
  },
};

const PAYMENT_STYLES: Record<PaymentStatus, { pill: string; dot: string }> = {
  unpaid: {
    pill: "bg-rose-50 text-rose-700 ring-rose-200",
    dot: "bg-rose-500",
  },
  deposit_paid: {
    pill: "bg-amber-50 text-amber-800 ring-amber-200",
    dot: "bg-amber-500",
  },
  partially_paid: {
    pill: "bg-orange-50 text-orange-800 ring-orange-200",
    dot: "bg-orange-500",
  },
  fully_paid: {
    pill: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    dot: "bg-emerald-600",
  },
  refunded: {
    pill: "bg-zinc-100 text-zinc-700 ring-zinc-200",
    dot: "bg-zinc-500",
  },
  overdue: {
    pill: "bg-rose-100 text-rose-800 ring-rose-300",
    dot: "bg-rose-600",
  },
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const s = BOOKING_STYLES[status] ?? BOOKING_STYLES.inquiry;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium capitalize ring-1 ring-inset ${s.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} aria-hidden="true" />
      {status.replace("_", " ")}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const s = PAYMENT_STYLES[status] ?? PAYMENT_STYLES.unpaid;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium capitalize ring-1 ring-inset ${s.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} aria-hidden="true" />
      {status.replace("_", " ")}
    </span>
  );
}
