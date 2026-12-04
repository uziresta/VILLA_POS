"use client";

import { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  MessageSquareText,
  ShieldCheck,
} from "lucide-react";
import { Card, EmptyState } from "@/components/ui";
import type {
  FollowUpPriority,
  FollowUpQueueItem,
  FollowUpType,
} from "@/lib/followup-queue";

const PRIORITY_META: Record<
  FollowUpPriority,
  { label: string; pill: string; dot: string }
> = {
  high: {
    label: "High",
    pill: "bg-rose-50 text-rose-700 ring-rose-200",
    dot: "bg-rose-500",
  },
  medium: {
    label: "Medium",
    pill: "bg-sky-50 text-sky-800 ring-sky-200",
    dot: "bg-sky-600",
  },
};

const TYPE_META: Record<FollowUpType, { label: string; pill: string }> = {
  expiring_hold: {
    label: "Expiring Hold",
    pill: "bg-amber-50 text-amber-800 ring-amber-200",
  },
  unpaid_before_arrival: {
    label: "Unpaid Before Arrival",
    pill: "bg-orange-50 text-orange-800 ring-orange-200",
  },
  pre_arrival_checkin: {
    label: "Pre-Arrival Check-In",
    pill: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  },
};

export function FollowUpQueueCard({ items }: { items: FollowUpQueueItem[] }) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [collapsedKeys, setCollapsedKeys] = useState<Record<string, boolean>>({});
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy(itemKey: string, message: string) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(message);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = message;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopiedKey(itemKey);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setCopiedKey((current) => (current === itemKey ? null : current));
      }, 2000);
    } catch {
      // Clipboard access denied or unavailable; leave button state unchanged.
    }
  }

  function toggleDraft(itemKey: string) {
    setCollapsedKeys((prev) => ({ ...prev, [itemKey]: !prev[itemKey] }));
  }

  const pendingCount = items.length;
  const highCount = items.filter((i) => i.priority === "high").length;

  return (
    <Card className="overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80 px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E]">
            <MessageSquareText className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-900">
                Today&apos;s FB Follow-Up Queue
              </h2>
              {pendingCount > 0 ? (
                <span className="tabular-nums inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-[#A16207] ring-1 ring-inset ring-amber-200">
                  {pendingCount} pending
                  {highCount > 0 ? ` · ${highCount} high` : ""}
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                  All caught up
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-500">
              Prioritized guest outreach drafts for expiring holds, balances, and check-ins
            </p>
          </div>
        </div>

        <span
          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200/90 bg-[#F4F4F2] px-2.5 py-1 text-[11px] font-medium text-zinc-600"
          title="Drafts require human review and manual copy-paste into Facebook Messenger."
        >
          <ShieldCheck className="h-3.5 w-3.5 text-[#0F766E]" strokeWidth={1.75} aria-hidden="true" />
          Manual copy-paste to Messenger · Never auto-sent
        </span>
      </div>

      {/* Body */}
      {pendingCount === 0 ? (
        <div className="p-5">
          <EmptyState
            title="No Facebook follow-ups needed right now."
            description="Expiring 24-hour holds, unpaid balances within 3 days of arrival, and today/tomorrow check-ins will appear here."
          />
        </div>
      ) : (
        <ul className="divide-y divide-zinc-100">
          {items.map((item) => {
            const itemKey = `${item.booking_id}:${item.type}`;
            const priorityMeta = PRIORITY_META[item.priority];
            const typeMeta = TYPE_META[item.type];
            const isCopied = copiedKey === itemKey;
            const isCollapsed = Boolean(collapsedKeys[itemKey]);
            const isGold = item.unit_label.toLowerCase().includes("gold");

            return (
              <li
                key={itemKey}
                className="px-5 py-4 transition hover:bg-zinc-50/60"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  {/* Left: Badges + Booking Context */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${priorityMeta.pill}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${priorityMeta.dot}`}
                          aria-hidden="true"
                        />
                        {priorityMeta.label}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${typeMeta.pill}`}
                      >
                        {typeMeta.label}
                      </span>
                      <span className="font-mono text-[11px] text-zinc-400">
                        {item.booking_ref}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className="text-sm font-semibold text-zinc-900">
                        {item.guest_name}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            isGold ? "bg-[#A16207]" : "bg-[#0F766E]"
                          }`}
                          aria-hidden="true"
                        />
                        {item.unit_label}
                      </span>
                      <span className="tabular-nums inline-flex items-center gap-1 text-zinc-500">
                        <CalendarDays className="h-3.5 w-3.5 text-zinc-400" strokeWidth={1.75} aria-hidden="true" />
                        {item.check_in_date} → {item.check_out_date}
                      </span>
                    </div>

                    <p className="text-xs text-zinc-600">{item.reason}</p>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleDraft(itemKey)}
                      aria-expanded={!isCollapsed}
                      className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50 focus-visible:border-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]/30"
                    >
                      {isCollapsed ? (
                        <>
                          Show draft
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </>
                      ) : (
                        <>
                          Hide draft
                          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy(itemKey, item.suggested_fb_message)}
                      aria-live="polite"
                      className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]/30 ${
                        isCopied
                          ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "bg-[#0F766E] text-white hover:bg-[#115E59]"
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          Copy FB Message
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Suggested FB Message Draft */}
                {!isCollapsed && (
                  <div className="mt-3 rounded-lg border border-zinc-200/80 bg-[#F8F8F7] px-3.5 py-2.5">
                    <div className="mb-1 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                      Suggested Messenger Draft
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-700">
                      {item.suggested_fb_message}
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
