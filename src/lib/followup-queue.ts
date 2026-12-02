import { formatPhp, parseIsoDateUtc } from "./money";
import type { Booking } from "./types";

export type FollowUpType =
  | "expiring_hold"
  | "unpaid_before_arrival"
  | "pre_arrival_checkin";

export type FollowUpPriority = "high" | "medium";

export interface FollowUpQueueItem {
  priority: FollowUpPriority;
  type: FollowUpType;
  booking_id: string;
  booking_ref: string;
  guest_name: string;
  reason: string;
  suggested_fb_message: string;
  check_in_date: string;
  check_out_date: string;
  unit_label: string;
  requires_human_approval: true;
}

export interface BuildFbFollowUpQueueInput {
  bookings: Booking[];
  todayIso: string; // YYYY-MM-DD
  nowIso: string; // ISO-8601 timestamp
}

const EXPIRING_HOLD_WINDOW_HOURS = 6;
const UNPAID_BEFORE_ARRIVAL_MAX_DAYS = 3;
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

const PRIORITY_RANK: Record<FollowUpPriority, number> = {
  high: 0,
  medium: 1,
};

const TYPE_RANK: Record<FollowUpType, number> = {
  expiring_hold: 0,
  unpaid_before_arrival: 1,
  pre_arrival_checkin: 2,
};

/**
 * Sanitize untrusted guest-supplied strings before embedding in a suggested FB reply.
 * Strips control characters/newlines and caps length so untrusted input cannot inject
 * multi-line instructions into staff-copied messages.
 */
function sanitizeInlineText(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback;
  const cleaned = raw
    .replace(/[\r\n\t\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
}

function getUnitLabel(booking: Booking): string {
  const propName = sanitizeInlineText(booking.property?.name, "");
  const unitName = sanitizeInlineText(booking.rentable_unit?.name, "");
  if (propName && unitName) return `${propName} — ${unitName}`;
  if (unitName) return unitName;
  if (propName) return propName;
  return "your reserved unit";
}

function formatDayOffsetLabel(daysUntilCheckIn: number): string {
  if (daysUntilCheckIn === 0) return "today";
  if (daysUntilCheckIn === 1) return "tomorrow";
  return `in ${daysUntilCheckIn} days`;
}

/**
 * Pure, deterministic "Today's FB Follow-Up Queue" engine.
 *
 * Inspects bookings and produces prioritized, human-reviewable follow-up items
 * with ready-to-copy Facebook Messenger drafts. This engine NEVER sends messages
 * or mutates booking/payment state.
 */
export function buildFbFollowUpQueue(
  input: BuildFbFollowUpQueueInput
): FollowUpQueueItem[] {
  const todayUtc = parseIsoDateUtc(input.todayIso);
  const nowMs = Date.parse(input.nowIso);
  if (Number.isNaN(nowMs)) {
    throw new Error(`Invalid nowIso timestamp: ${input.nowIso}`);
  }

  const items: FollowUpQueueItem[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (item: FollowUpQueueItem) => {
    const key = `${item.booking_id}:${item.type}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    items.push(item);
  };

  for (const booking of input.bookings) {
    // Only pending (for expiring holds) and confirmed (for payment/check-in reminders) are eligible.
    // Cancelled, checked_out, no_show, inquiry, and checked_in bookings are explicitly excluded.
    if (booking.status !== "pending" && booking.status !== "confirmed") {
      continue;
    }

    const guestName = sanitizeInlineText(booking.guest?.full_name, "Guest");
    const unitLabel = getUnitLabel(booking);
    const checkInUtc = parseIsoDateUtc(booking.check_in_date);
    const daysUntilCheckIn = Math.round(
      (checkInUtc.getTime() - todayUtc.getTime()) / MS_PER_DAY
    );

    // 1. Expiring Hold: pending bookings whose hold_expires_at is expired or expiring within 6 hours
    if (booking.status === "pending" && booking.hold_expires_at) {
      const expiresMs = Date.parse(booking.hold_expires_at);
      if (!Number.isNaN(expiresMs)) {
        const hoursRemaining = (expiresMs - nowMs) / MS_PER_HOUR;
        if (hoursRemaining <= EXPIRING_HOLD_WINDOW_HOURS) {
          const isExpired = hoursRemaining <= 0;
          const reason = isExpired
            ? `Pending hold expired (${Math.abs(Math.round(hoursRemaining * 10) / 10)}h ago) — confirm deposit or release hold`
            : `Pending hold expires in ${Math.max(1, Math.ceil(hoursRemaining))}h — follow up on reservation deposit`;

          const depositText =
            booking.deposit_required_centavos > 0
              ? ` of ${formatPhp(booking.deposit_required_centavos)}`
              : "";

          const suggested_fb_message = isExpired
            ? `Hi ${guestName}! Following up on your pending hold (${booking.booking_ref}) for ${unitLabel} on ${booking.check_in_date} to ${booking.check_out_date}. Your temporary hold window has lapsed — please let us know if you'd still like to proceed with the reservation deposit${depositText} so we can check if the dates are still open.`
            : `Hi ${guestName}! Friendly reminder that your pending hold (${booking.booking_ref}) for ${unitLabel} on ${booking.check_in_date} to ${booking.check_out_date} is expiring soon. Please send your proof of reservation deposit${depositText} so we can lock in your booking!`;

          pushUnique({
            priority: "high",
            type: "expiring_hold",
            booking_id: booking.id,
            booking_ref: booking.booking_ref,
            guest_name: guestName,
            reason,
            suggested_fb_message,
            check_in_date: booking.check_in_date,
            check_out_date: booking.check_out_date,
            unit_label: unitLabel,
            requires_human_approval: true,
          });
        }
      }
    }

    // 2. Unpaid Before Arrival: confirmed bookings checking in within the next 3 days whose payment_status !== "fully_paid"
    if (
      booking.status === "confirmed" &&
      daysUntilCheckIn >= 0 &&
      daysUntilCheckIn <= UNPAID_BEFORE_ARRIVAL_MAX_DAYS &&
      booking.payment_status !== "fully_paid"
    ) {
      const dayLabel = formatDayOffsetLabel(daysUntilCheckIn);
      const priority: FollowUpPriority =
        daysUntilCheckIn <= 1 ||
        booking.payment_status === "overdue" ||
        booking.payment_status === "unpaid"
          ? "high"
          : "medium";

      const reason = `Check-in ${dayLabel} (${booking.check_in_date}) — payment status is ${booking.payment_status} (booking total ${formatPhp(booking.total_amount_centavos)})`;

      const suggested_fb_message = `Hi ${guestName}! Looking forward to welcoming you to ${unitLabel} (${booking.booking_ref}) ${dayLabel} (${booking.check_in_date}). As a quick reminder before check-in, your booking (total ${formatPhp(booking.total_amount_centavos)}) still shows an unsettled balance. Please share your payment proof once settled so our team can verify it ahead of arrival. Thank you!`;

      pushUnique({
        priority,
        type: "unpaid_before_arrival",
        booking_id: booking.id,
        booking_ref: booking.booking_ref,
        guest_name: guestName,
        reason,
        suggested_fb_message,
        check_in_date: booking.check_in_date,
        check_out_date: booking.check_out_date,
        unit_label: unitLabel,
        requires_human_approval: true,
      });
    }

    // 3. Pre-Arrival Check-In: confirmed bookings checking in today or tomorrow (0 or +1 day)
    if (
      booking.status === "confirmed" &&
      (daysUntilCheckIn === 0 || daysUntilCheckIn === 1)
    ) {
      const dayLabel = formatDayOffsetLabel(daysUntilCheckIn);
      const priority: FollowUpPriority = daysUntilCheckIn === 0 ? "high" : "medium";
      const reason = `Confirmed check-in ${dayLabel} (${booking.check_in_date}) — send arrival instructions & confirm ETA`;

      const suggested_fb_message = `Hi ${guestName}! We're excited to host you at ${unitLabel} (${booking.booking_ref}) ${dayLabel}, ${booking.check_in_date}! Could you share your estimated arrival time so our caretaker can prepare the unit and assist you smoothly upon check-in?`;

      pushUnique({
        priority,
        type: "pre_arrival_checkin",
        booking_id: booking.id,
        booking_ref: booking.booking_ref,
        guest_name: guestName,
        reason,
        suggested_fb_message,
        check_in_date: booking.check_in_date,
        check_out_date: booking.check_out_date,
        unit_label: unitLabel,
        requires_human_approval: true,
      });
    }
  }

  items.sort((a, b) => {
    const prioDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (prioDiff !== 0) return prioDiff;

    const typeDiff = TYPE_RANK[a.type] - TYPE_RANK[b.type];
    if (typeDiff !== 0) return typeDiff;

    if (a.check_in_date !== b.check_in_date) {
      return a.check_in_date.localeCompare(b.check_in_date);
    }

    return a.booking_ref.localeCompare(b.booking_ref);
  });

  return items;
}
