import type { BookingStatus } from "./types";

const LOCKING_STATUSES = new Set<BookingStatus>([
  "pending",
  "confirmed",
  "checked_in",
]);

const ALLOWED_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  inquiry: ["pending", "confirmed", "cancelled"],
  pending: ["confirmed", "cancelled"],
  confirmed: ["checked_in", "cancelled", "no_show"],
  checked_in: ["checked_out"],
  checked_out: [],
  cancelled: [],
  no_show: [],
};

export function isLockingBookingStatus(status: BookingStatus): boolean {
  return LOCKING_STATUSES.has(status);
}

export function canTransitionBookingStatus(
  from: BookingStatus,
  to: BookingStatus
): boolean {
  if (from === to) return false;
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/**
 * Half-open [startA, endA) and [startB, endB) overlap check for ISO YYYY-MM-DD strings.
 * Check-out day is NOT occupied for the next check-in, so [2026-12-01, 2026-12-03)
 * and [2026-12-03, 2026-12-05) do NOT overlap.
 */
export function halfOpenRangesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  return startA < endB && startB < endA;
}
