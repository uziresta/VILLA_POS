import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Inbox } from "lucide-react";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-[#13312A]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-[#566660]">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-[#E2DACE] bg-white shadow-[0_1px_2px_rgba(19,49,42,0.04)] ${className}`}
    >
      {children}
    </div>
  );
}

export function AlertBanner({
  variant = "error",
  message,
}: {
  variant?: "error" | "success" | "warning";
  message: string;
}) {
  const styles =
    variant === "success"
      ? "border-[#B5DFD4] bg-[#E8F6F1] text-[#0E5148]"
      : variant === "warning"
        ? "border-[#E8CFA0] bg-[#FDF5E3] text-[#7D4E0B]"
        : "border-rose-200 bg-rose-50 text-rose-800";

  const Icon = variant === "success" ? CheckCircle2 : AlertCircle;

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${styles}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="space-y-4 rounded-2xl border border-[#E2DACE] bg-white p-6"
    >
      <div className="h-5 w-40 animate-pulse rounded-md bg-[#EFEAE0]" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="h-24 animate-pulse rounded-xl bg-[#F6F3EC]" />
        <div className="h-24 animate-pulse rounded-xl bg-[#F6F3EC]" />
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D3C8B6] bg-[#FCFBF7] px-6 py-10 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFEAE0] text-[#4A5A54]">
        <Inbox className="h-5 w-5" aria-hidden="true" />
      </div>
      <p className="mt-3 text-sm font-semibold text-[#192622]">{title}</p>
      {description && (
        <p className="mt-1 max-w-sm text-xs text-[#566660]">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function FieldLabel({
  htmlFor,
  children,
}: {
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1 block text-xs font-medium text-[#4A5A54]"
    >
      {children}
    </label>
  );
}

export const INPUT_CLASS =
  "w-full rounded-xl border border-[#D4CBB9] bg-white px-3 py-2 text-sm text-[#192622] placeholder:text-[#7E8C86] transition hover:border-[#B9AE9A] focus:border-[#0F6E61] focus:outline-none focus:ring-2 focus:ring-[#0F6E61]/15";

export const BTN_PRIMARY =
  "inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full bg-[#13312A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1E493F] disabled:opacity-50";

export const BTN_SECONDARY =
  "inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-[#D4CBB9] bg-white px-3.5 py-2 text-xs font-semibold text-[#192622] transition hover:bg-[#F6F3EC] disabled:opacity-50";
