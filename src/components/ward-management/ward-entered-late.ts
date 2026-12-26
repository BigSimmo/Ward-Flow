import {
  dayOf,
  formatInstantWithDay,
  pastInstantFromClockText,
  type Instant,
} from "@/components/ward-management/ward-clock";
import type { WardFlowEvent, WardFlowRole } from "@/components/ward-management/ward-flow-events";
import type { OutageWindowRecord } from "@/components/ward-management/ward-outage-catch-up";

/**
 * ENTERED LATE (D-339 item 3, Josh, 1 Dec 2026). After a recorded outage, a person may type the real
 * time an admission, a discharge or a ward transfer happened on paper. The event keeps its own `now`
 * (when it was entered) and adds `happenedAt`; the patient's timeline facts (arrived, left) use
 * `happenedAt`. History shows "Entered late, happened at 2:10 am" beside the entry time.
 *
 * 🔒 **NOTHING GUESSED (D-135).** The time is typed by a person, it is optional, and it is taken only
 * inside a window the coordinator recorded ("We were down from __ to __") and never later than now.
 */

/** The typed field shows only for an outage that ended this recently (D-339 item 3). */
export const ENTERED_LATE_OFFER_MINUTES = 24 * 60;

/** The label on the optional time field in the arrival, discharge and transfer dialogs. */
export const ENTERED_LATE_FIELD_LABEL = "It happened earlier (during the outage)";

type OutageState = { outageWindows?: readonly OutageWindowRecord[] };

/**
 * The outage a late time may be typed for in a dialog: the latest recorded window that ended within
 * the last 24 hours (and not after now), or `null`, when the field is not shown.
 */
export function enteredLateOutage(
  windows: readonly OutageWindowRecord[] | undefined,
  now: Instant,
): OutageWindowRecord | null {
  let latest: OutageWindowRecord | null = null;
  for (const window of windows ?? [])
    if (window.to <= now && now - window.to <= ENTERED_LATE_OFFER_MINUTES && (latest === null || window.to > latest.to))
      latest = window;
  return latest;
}

/**
 * The reducer check: `null` when `happenedAt` is absent or acceptable, else the refusal in plain
 * words. `notBefore` is the earliest the step can have happened (for a discharge, the arrival).
 */
export function enteredLateRefusal(
  state: OutageState,
  happenedAt: unknown,
  now: Instant,
  notBefore?: { at: Instant | null | undefined; message: string },
): string | null {
  if (happenedAt === undefined) return null;
  if (typeof happenedAt !== "number" || !Number.isSafeInteger(happenedAt))
    return "The time it happened must be a typed time";
  if (happenedAt > now) return "The time it happened cannot be later than now";
  const inside = (state.outageWindows ?? []).some((window) => happenedAt >= window.from && happenedAt <= window.to);
  if (!inside) return "The time it happened must be inside a recorded outage";
  if (typeof notBefore?.at === "number" && happenedAt < notBefore.at) return notBefore.message;
  return null;
}

/** The time a step happened: the typed late time when given, else when it was entered. */
export function happenedAtOr(event: { now: Instant; happenedAt?: Instant }): Instant {
  return typeof event.happenedAt === "number" ? event.happenedAt : event.now;
}

/** History's mark on a step entered late: "Entered late, happened at 2:10 am". */
export function enteredLateNote(happenedAt: Instant, now: Instant): string {
  return `Entered late, happened at ${formatInstantWithDay(happenedAt, now)}`;
}

/** The typed time with its day always said: "2:10 am today", "11:50 pm yesterday" (R2-50-01). */
export function lateTimeWithDay(at: Instant, now: Instant): string {
  return `${formatInstantWithDay(at, now)}${dayOf(at) === dayOf(now) ? " today" : ""}`;
}

/** `happenedAt` from an event, log entry or audit detail, when it holds a whole time. */
export function readHappenedAt(source: unknown): Instant | null {
  if (!source || typeof source !== "object") return null;
  const value = Reflect.get(source, "happenedAt");
  return typeof value === "number" && Number.isSafeInteger(value) ? value : null;
}

export type EnteredLateReading =
  { kind: "blank" } | { kind: "ok"; at: Instant } | { kind: "unreadable" } | { kind: "outside" };

/** The outage as one span: "1:10 am today to 3:40 am today". */
export function outageSpan(outage: Pick<OutageWindowRecord, "from" | "to">, now: Instant): string {
  return `${lateTimeWithDay(outage.from, now)} to ${lateTimeWithDay(outage.to, now)}`;
}

/**
 * The dialog's reading of the typed late time: blank (it happened now), a time inside the outage,
 * or why it cannot go. The time is read as the latest such clock time not after the outage ended.
 */
export function readEnteredLate(
  text: string,
  outage: Pick<OutageWindowRecord, "from" | "to">,
  now: Instant,
): EnteredLateReading {
  if (text.trim() === "") return { kind: "blank" };
  // The latest such clock time not after the outage ended, so a time from yesterday's outage reads as
  // yesterday even when typed today (Codex review on #1765).
  const at = pastInstantFromClockText(text, Math.min(now, outage.to));
  if (at === undefined) return { kind: "unreadable" };
  return at >= outage.from && at <= outage.to ? { kind: "ok", at } : { kind: "outside" };
}

/** Why the step cannot be recorded with this typed time, or `undefined` when it can. */
export function enteredLateBlock(
  reading: EnteredLateReading,
  outage: Pick<OutageWindowRecord, "from" | "to">,
  now: Instant,
): string | undefined {
  if (reading.kind === "unreadable") return "Type the time it happened as a clock time, for example 2:10 am or 02:10.";
  if (reading.kind === "outside") return `Type a time inside the outage, ${outageSpan(outage, now)}.`;
  return undefined;
}

/** D-339 item 3: a "they have arrived" step, with the typed real time when one was given. */
export function arrivedEvent(
  base: { role: WardFlowRole; now: Instant; movementId: string; actingUnitId: string },
  happenedAt?: Instant,
): Extract<WardFlowEvent, { type: "PATIENT_ARRIVED" }> {
  return { type: "PATIENT_ARRIVED", ...base, ...(happenedAt === undefined ? {} : { happenedAt }) };
}
