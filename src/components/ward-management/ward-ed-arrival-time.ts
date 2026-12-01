import {
  dayOf,
  MINUTES_PER_DAY,
  minuteOfDayFromClockText,
  pastInstantFromClockText,
  perthCalendarDay,
  perthDateLabel,
  perthMidnight,
  splitDuration,
  type Instant,
} from "@/components/ward-management/ward-clock";

/**
 * ITEM 2 (D-296, Josh's answers of 30 Nov 2026): THE ED ARRIVAL TIME.
 *
 * The ED wait clock starts when the person reached the ED, typed on the ED's "Ask for a bed" form,
 * never when the bed was asked for. The field is required on that form and never prefilled with
 * "now" (question 4). It can be corrected by that ED's desk or a coordinator until the request
 * closes, and every earlier time is kept (question 6).
 *
 * Pure words and day logic only, so the reducer can share the wording without loading a screen.
 */

export const ED_ARRIVAL_LABEL = "ED arrival time";
export const ED_ARRIVAL_HELPER = "When the person reached this ED. The ED wait counts from here.";
export const ED_ARRIVAL_EARLIER_DAY = "Earlier day";

/** Refusals, one constant each so the form, the reducer and the tests cannot spell them apart. */
export const ED_ARRIVAL_FUTURE_REFUSAL = "ED arrival time cannot be in the future. Check the time and try again.";
/** The form's line by its buttons, in the form's own "before raising this referral" wording. */
export const ED_ARRIVAL_MISSING_BLOCK = "Type the ED arrival time before raising this referral.";
export const ED_ARRIVAL_FUTURE_BLOCK = "Change the ED arrival time before raising this referral.";
export const ED_ARRIVAL_NEEDS_ED_REFUSAL =
  "An ED arrival time is recorded only on a request raised at an emergency department. Remove it to send this request.";
export const ED_ARRIVAL_NOT_ED_REFUSAL =
  "Only a request raised at an emergency department has an ED arrival time. Check that this is an ED request.";
export const ED_ARRIVAL_CLOSED_REFUSAL =
  "This bed request is closed. Its ED arrival time can no longer be changed. Ask the bed coordinator if it is wrong.";
export const ED_ARRIVAL_OTHER_ED_REFUSAL =
  "Only this person's own emergency department records their ED arrival time. Ask that department to change it.";
export const ED_ARRIVAL_CHANGED_SINCE_REFUSAL =
  "The ED arrival time was changed again after this. Check the time shown and correct it if it is wrong.";
export const ED_ARRIVAL_AFTER_REQUEST_REFUSAL =
  "ED arrival time cannot be after the bed request was made. Check the time and try again.";

/** When the bed request was made. Older records have no `requestedAt`; their `openedAt` is it. */
export function requestMadeAt(movement: { openedAt: Instant; requestedAt?: Instant }): Instant {
  return movement.requestedAt ?? movement.openedAt;
}

/** What the form's typed arrival amounts to, read once and shared by the block and the helper. */
export type EdArrivalReading =
  { kind: "missing" } | { kind: "unreadable" } | { kind: "future" } | { kind: "ok"; arrivedAt: Instant };

/** A `YYYY-MM-DD` Perth calendar day as a demo day index (0 is `dayZero`'s day), or `undefined`. */
function dayIndexOfIsoDate(iso: string, dayZero: Date): number | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(iso);
  if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const midnight = perthMidnight(year, month - 1, day);
  const read = perthCalendarDay(midnight);
  if (read.year !== year || read.monthIndex !== month - 1 || read.day !== day) return undefined;
  return Math.round((midnight.getTime() - dayZero.getTime()) / 60_000 / MINUTES_PER_DAY);
}

/**
 * The typed arrival as an instant. With no date (the usual case, D-308 pattern) the day is worked
 * out from the time: at or before the board clock is today, after it is yesterday, because an
 * arrival cannot be in the future. "Earlier day" adds a date for an arrival more than a day ago.
 */
export function readEdArrival(time: string, date: string, now: Instant, dayZero: Date): EdArrivalReading {
  if (time.trim() === "") return { kind: "missing" };
  if (date === "") {
    const arrivedAt = pastInstantFromClockText(time, now);
    return arrivedAt === undefined ? { kind: "unreadable" } : { kind: "ok", arrivedAt };
  }
  const minute = minuteOfDayFromClockText(time);
  const dayIndex = dayIndexOfIsoDate(date, dayZero);
  if (minute === undefined || dayIndex === undefined) return { kind: "unreadable" };
  const arrivedAt = dayIndex * MINUTES_PER_DAY + minute;
  return arrivedAt > now ? { kind: "future" } : { kind: "ok", arrivedAt };
}

/** The live helper once a real time is typed: "Today · in ED 3 h 10 min". The typo check. */
export function edArrivalHelperText(arrivedAt: Instant, now: Instant, dayZero: Date): string {
  const days = dayOf(now) - dayOf(arrivedAt);
  const day =
    days === 0
      ? "Today"
      : days === 1
        ? "Yesterday"
        : perthDateLabel(arrivedAt, dayZero, { weekday: "short", day: "numeric", month: "short" });
  return `${day} · in ED ${splitDuration(now - arrivedAt)}`;
}

/**
 * The one honest prefill (design B2): when the form opens from an inbox referral with a recorded
 * presence, the box starts with the earlier of "Mark arrived in department" and triage. A recorded
 * fact, not a guess, and it can be typed over. `undefined` when neither is recorded.
 */
export function recordedPresenceAt(referral: { inDepartmentAt?: Instant; triagedAt?: Instant }): Instant | undefined {
  const times = [referral.inDepartmentAt, referral.triagedAt].filter((at): at is Instant => typeof at === "number");
  return times.length ? Math.min(...times) : undefined;
}
