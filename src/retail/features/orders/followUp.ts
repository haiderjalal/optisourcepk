import {
  FOLLOW_UP_EVERY_DAYS,
  FOLLOW_UP_FOR_DAYS,
} from "@/retail/constants/app";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface FollowUpSchedule {
  /** A follow-up is due now. */
  due: boolean;
  /** When the next follow-up falls due, or null once follow-ups have stopped. */
  nextAt: Date | null;
  /** Whole days until the next follow-up (0 when due), or null once stopped. */
  daysUntil: number | null;
}

/**
 * After-delivery follow-ups: due {@link FOLLOW_UP_EVERY_DAYS} days after
 * delivery, then the same interval after each one sent, for
 * {@link FOLLOW_UP_FOR_DAYS} days after delivery.
 *
 * Pure, so the page, the dashboard and the tests all agree on the schedule.
 */
export function followUpSchedule(
  deliveredAt: string | null,
  lastSentAt: string | null,
  now: Date = new Date(),
): FollowUpSchedule {
  if (!deliveredAt) return { due: false, nextAt: null, daysUntil: null };

  const delivered = new Date(deliveredAt).getTime();
  const anchor = lastSentAt
    ? Math.max(new Date(lastSentAt).getTime(), delivered)
    : delivered;
  const next = anchor + FOLLOW_UP_EVERY_DAYS * DAY_MS;

  if (next > delivered + FOLLOW_UP_FOR_DAYS * DAY_MS) {
    return { due: false, nextAt: null, daysUntil: null };
  }

  const wait = next - now.getTime();
  return {
    due: wait <= 0,
    nextAt: new Date(next),
    daysUntil: wait <= 0 ? 0 : Math.ceil(wait / DAY_MS),
  };
}

/** The earliest delivery date that can still have a follow-up due. */
export function followUpWindowStart(now: Date = new Date()): Date {
  return new Date(now.getTime() - FOLLOW_UP_FOR_DAYS * DAY_MS);
}
