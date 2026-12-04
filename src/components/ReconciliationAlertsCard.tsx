"use client";

import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { Card } from "@/components/ui";
import type {
  ReconciliationIssue,
  ReconciliationIssueCode,
  ReconciliationReport,
} from "@/lib/finance-kpis";
import { formatPhp } from "@/lib/money";
import type { PaymentStatus } from "@/lib/types";

const ISSUE_LABELS: Record<ReconciliationIssueCode, string> = {
  overpaid: "Overpaid",
  unverified_payments_pending: "Pending Verification",
  cancelled_with_unrefunded_balance: "Cancelled w/ Balance",
  status_mismatch: "Status Mismatch",
};

const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: "Unpaid",
  deposit_paid: "Deposit Paid",
  partially_paid: "Partially Paid",
  fully_paid: "Fully Paid",
  refunded: "Refunded",
  overdue: "Overdue",
};

function formatStatusLabel(status?: PaymentStatus): string {
  if (!status) return "Unknown";
  return PAYMENT_STATUS_LABELS[status] ?? status;
}

function formatIssueSummary(issue: ReconciliationIssue): string {
  switch (issue.code) {
    case "overpaid": {
      const overpayment = Math.max(
        0,
        issue.verifiedNetPaidCentavos - issue.bookingTotalCentavos
      );
      return `Verified net paid (${formatPhp(issue.verifiedNetPaidCentavos)}) exceeds booking total (${formatPhp(issue.bookingTotalCentavos)}) by ${formatPhp(overpayment)}.`;
    }
    case "unverified_payments_pending":
      return `${formatPhp(issue.pendingVerificationCentavos)} awaiting verification (verified paid: ${formatPhp(issue.verifiedNetPaidCentavos)} of ${formatPhp(issue.bookingTotalCentavos)}).`;
    case "cancelled_with_unrefunded_balance":
      return `Cancelled booking still holds ${formatPhp(issue.verifiedNetPaidCentavos)} in unrefunded verified payments.`;
    case "status_mismatch":
      return `Stored status "${formatStatusLabel(issue.actualPaymentStatus)}" differs from ledger-derived "${formatStatusLabel(issue.expectedPaymentStatus)}" (verified paid: ${formatPhp(issue.verifiedNetPaidCentavos)} of ${formatPhp(issue.bookingTotalCentavos)}).`;
  }
}

function getIssueAction(issue: ReconciliationIssue): {
  href: string;
  label: string;
} {
  if (issue.code === "status_mismatch") {
    return { href: "/bookings", label: "Review booking" };
  }
  return { href: "/payments", label: "Review payments" };
}

export function ReconciliationAlertsCard({
  reconciliation,
}: {
  reconciliation: ReconciliationReport;
}) {
  const orphanCount = reconciliation.orphanPaymentIds.length;
  const isClean = reconciliation.issueCount === 0 && orphanCount === 0;

  if (isClean) {
    const bookingWord =
      reconciliation.bookingsChecked === 1 ? "booking" : "bookings";
    const paymentWord =
      reconciliation.paymentsChecked === 1 ? "payment" : "payments";

    return (
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3.5 text-sm text-emerald-900 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
            <ShieldCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div>
            <p className="font-semibold text-emerald-950">Ledger Reconciled</p>
            <p className="text-xs text-emerald-800 tabular-nums">
              {reconciliation.bookingsChecked} {bookingWord} &amp;{" "}
              {reconciliation.paymentsChecked} {paymentWord} verified with 0
              discrepancies.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 text-xs font-medium text-emerald-700">
          All clear
        </span>
      </div>
    );
  }

  const hasErrors =
    orphanCount > 0 ||
    reconciliation.issues.some((issue) => issue.severity === "error");
  const totalFlags = reconciliation.issueCount + orphanCount;

  return (
    <Card
      className={
        hasErrors
          ? "overflow-hidden border-rose-200/90"
          : "overflow-hidden border-amber-200/90"
      }
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5 ${
          hasErrors
            ? "border-rose-200/80 bg-rose-50/70"
            : "border-amber-200/80 bg-amber-50/70"
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
              hasErrors
                ? "bg-rose-100 text-rose-700"
                : "bg-amber-100 text-amber-700"
            }`}
          >
            {hasErrors ? (
              <AlertCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-semibold text-zinc-900">
                Ledger Reconciliation Alerts
              </h2>
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                  hasErrors
                    ? "border-rose-200 bg-white text-rose-700"
                    : "border-amber-200 bg-white text-amber-800"
                }`}
              >
                {totalFlags} {totalFlags === 1 ? "flag" : "flags"}
              </span>
            </div>
            <p className="text-xs text-zinc-600 tabular-nums">
              {reconciliation.bookingsChecked} bookings &amp;{" "}
              {reconciliation.paymentsChecked} payments checked. Review items
              below before closing books.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/payments"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
          >
            Payments
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Link>
          <Link
            href="/bookings"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
          >
            Bookings
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <ul className="divide-y divide-zinc-100">
        {reconciliation.issues.map((issue, idx) => {
          const isError = issue.severity === "error";
          const action = getIssueAction(issue);
          return (
            <li
              key={`${issue.bookingId}-${issue.code}-${idx}`}
              className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5 transition hover:bg-zinc-50/70"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                      isError
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    {isError ? "Error" : "Warning"}
                  </span>
                  <span className="font-mono text-xs font-semibold text-zinc-900">
                    {issue.bookingRef}
                  </span>
                  <span className="inline-flex items-center rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                    {ISSUE_LABELS[issue.code]}
                  </span>
                </div>
                <p className="text-sm text-zinc-700 tabular-nums">
                  {formatIssueSummary(issue)}
                </p>
              </div>

              <Link
                href={action.href}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F766E] transition hover:border-[#0F766E]/40 hover:bg-teal-50/40"
              >
                {action.label}
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </li>
          );
        })}

        {orphanCount > 0 && (
          <li className="flex flex-wrap items-start justify-between gap-3 bg-rose-50/30 px-5 py-3.5">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-rose-700">
                  Error
                </span>
                <span className="inline-flex items-center rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                  Orphan Payments
                </span>
              </div>
              <p className="text-sm text-zinc-700 tabular-nums">
                {orphanCount}{" "}
                {orphanCount === 1
                  ? "payment transaction is"
                  : "payment transactions are"}{" "}
                not linked to any matched booking:{" "}
                <span className="font-mono text-xs text-zinc-600">
                  {reconciliation.orphanPaymentIds.slice(0, 5).join(", ")}
                  {orphanCount > 5 ? ` (+${orphanCount - 5} more)` : ""}
                </span>
              </p>
            </div>

            <Link
              href="/payments"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F766E] transition hover:border-[#0F766E]/40 hover:bg-teal-50/40"
            >
              Inspect payments
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </li>
        )}
      </ul>
    </Card>
  );
}
