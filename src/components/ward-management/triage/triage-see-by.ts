/**
 * The see-by time (Josh approved, 9 Nov 2026): once the clinician picks an urgency, the clock time
 * the person needs to be seen by, counted from the reviewed time with the tier's window. Arithmetic
 * only: it never suggests a tier, and F (recontact) and G (no action) have no time. Synthetic data.
 */
import { MONTH_SHORT } from "@/components/ward-management/ward-month-names";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";

import type { Tier } from "./triage-record";
import { formatInstant } from "@/components/ward-management/ward-clock";
import { checkReviewTime, parseReviewStamp } from "./triage-risk-text";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Each tier's window in milliseconds; A is immediate; F and G have none. */
const WINDOW: Readonly<Partial<Record<Tier, number>>> = {
  A: 0,
  B: CLINICAL_VALUES.triageUrgencyB.value * HOUR,
  C: CLINICAL_VALUES.triageUrgencyC.value * HOUR,
  D: CLINICAL_VALUES.triageUrgencyD.value * HOUR,
  E: CLINICAL_VALUES.triageUrgencyE.value * DAY,
};

const MONTHS = MONTH_SHORT;

/**
 * "DD/MM/YYYY" and a 24-hour or am/pm time as a wall-clock time held in UTC fields, or null when it is not a whole, real
 * date and time. UTC has no daylight saving, so the same review gives the same see-by time on every
 * device, whatever its timezone.
 */
function parseStamp(text: string): Date | null {
  const parsed = parseReviewStamp(text);
  if (!parsed) return null;
  const { day, month, year, hour, minute } = parsed;
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (date.getUTCDate() !== day || date.getUTCMonth() !== month - 1) return null;
  return date;
}

const sameDay = (a: Date, b: Date) =>
  a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth() && a.getUTCDate() === b.getUTCDate();

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export type SeeBy = {
  /** "12:42 pm today", "9:15 am tomorrow", "Mon 23 Nov 10:42 am" or "Now". */
  when: string;
  /** "B, within 2 hours of review at 10:42 am". */
  basis: string;
  /** True while the tier's window is still unsigned in the values register (clinical check pack C6). */
  unsigned: boolean;
};

/** The register entry behind each tier's window; A is immediate and has no entry. */
const WINDOW_VALUE = {
  B: CLINICAL_VALUES.triageUrgencyB,
  C: CLINICAL_VALUES.triageUrgencyC,
  D: CLINICAL_VALUES.triageUrgencyD,
  E: CLINICAL_VALUES.triageUrgencyE,
} as const;

/** Whether a tier's window is still unsigned. Josh, 13 Nov 2026 (clinical check pack C6): show it. */
export function seeByWindowUnsigned(urgency: Tier): boolean {
  const entry = (WINDOW_VALUE as Partial<Record<Tier, { status: string }>>)[urgency];
  return entry !== undefined && entry.status !== "signed";
}

/**
 * The see-by time for an urgency and a reviewed time ("DD/MM/YYYY HH:MM", wall clock). `today` is
 * the board's wall-clock now, for "today" and "tomorrow". Null when there is no urgency, the tier
 * has no window, or the reviewed time is not set. With `now` (the real moment, board clock), also
 * null when the reviewed time check refuses it (A9-22(a)): a future time shows no see-by time.
 */
export function seeBy(urgency: Tier | null, reviewed: string, today: Date, long: string, now?: number): SeeBy | null {
  if (!urgency) return null;
  const window = WINDOW[urgency];
  if (window === undefined) return null;
  if (window === 0) return { when: "Now", basis: `A, ${long.toLowerCase()}`, unsigned: false };
  const start = parseStamp(reviewed);
  if (!start) return null;
  if (now !== undefined && !checkReviewTime(reviewed, now).ok) return null;
  const at = new Date(start.getTime() + window);
  const clock = formatInstant(at.getUTCHours() * 60 + at.getUTCMinutes());
  // `today` is the board's wall clock as a local Date; carry its fields into the same UTC frame.
  const todayWall = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  const tomorrow = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + 1));
  const day = sameDay(at, todayWall)
    ? `${clock} today`
    : sameDay(at, tomorrow)
      ? `${clock} tomorrow`
      : `${WEEKDAYS[at.getUTCDay()]} ${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]} ${clock}`;
  const startClock = formatInstant(start.getUTCHours() * 60 + start.getUTCMinutes());
  const reviewedClock = sameDay(start, todayWall)
    ? startClock
    : `${WEEKDAYS[start.getUTCDay()]} ${start.getUTCDate()} ${MONTHS[start.getUTCMonth()]} ${startClock}`;
  return {
    when: day,
    basis: `${urgency}, ${long.toLowerCase()} of review at ${reviewedClock}`,
    unsigned: seeByWindowUnsigned(urgency),
  };
}
