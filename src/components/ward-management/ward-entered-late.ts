import {
  MINUTES_PER_DAY,
  dayOf,
  formatInstantWithDay,
  pastInstantFromClockText,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { LATE_ENTRY_REASONS, type LateEntryReason } from "@/components/ward-management/ward-clinical-reasons";
import type { WardFlowEvent, WardFlowRole } from "@/components/ward-management/ward-flow-events";
import { LATE_ENTRY_BOUNDARY_TOLERANCE_MINUTES } from "@/components/ward-management/ward-operational-defaults";

/**
 * ENTERED LATE (D-339 item 3, widened by the clinical sitting of 26 Dec 2026, Q12). A person may type
 * the real time a legal, leave, discharge or arrival event happened, at any time, not only after a
 * recorded outage. The event keeps its own `now` (when it was entered) and adds `happenedAt`; the
 * patient's timeline facts use `happenedAt`. More than 24 hours late needs a listed reason.
 *
 * 🔒 **NOTHING GUESSED (D-135).** The time is typed by a person, it is optional, and it is never later
 * than now. Older saves may carry a time typed inside an outage; they read the same way.
 */

/** The label on the typed real time. */
export const ENTERED_LATE_FIELD_LABEL = "When it happened";
export const LATE_REASON_REFUSAL = "Choose a reason. It happened more than 24 hours ago.";

/** The two optional fields a late event carries. */
export type LateEntry = { happenedAt?: Instant; lateReason?: LateEntryReason };

/** Whether a typed time is more than 24 hours old, so the screen asks for a reason. */
export function needsLateReason(at: Instant, now: Instant): boolean {
  return now - at > MINUTES_PER_DAY;
}

function isLateReason(value: unknown): value is LateEntryReason {
  return (LATE_ENTRY_REASONS as readonly unknown[]).includes(value);
}

/**
 * The reducer check: `null` when `happenedAt` is absent or acceptable, else the refusal in plain
 * words. `notBefore` is the earliest the step can have happened (for a discharge, the arrival). A few
 * minutes' tolerance at 24 hours, so a page and the server that disagree by minutes still agree.
 */
export function enteredLateRefusal(
  happenedAt: unknown,
  now: Instant,
  lateReason: unknown,
  notBefore?: { at: Instant | null | undefined; message: string },
): string | null {
  if (happenedAt === undefined) return lateReason === undefined ? null : "Type the time it happened";
  if (typeof happenedAt !== "number" || !Number.isSafeInteger(happenedAt))
    return "The time it happened must be a typed time";
  if (happenedAt > now) return "The time it happened cannot be later than now";
  if (typeof notBefore?.at === "number" && happenedAt < notBefore.at) return notBefore.message;
  if (lateReason !== undefined && !isLateReason(lateReason)) return "Choose a reason from the list.";
  if (lateReason === undefined && now - happenedAt > MINUTES_PER_DAY + LATE_ENTRY_BOUNDARY_TOLERANCE_MINUTES)
    return LATE_REASON_REFUSAL;
  return null;
}

/** The late reason to store, when there is one. */
export function lateReasonToKeep(event: LateEntry): { lateReason?: LateEntryReason } {
  return event.happenedAt === undefined || event.lateReason === undefined ? {} : { lateReason: event.lateReason };
}

/** A listed late reason from an event, log entry or audit detail. */
export function readLateReason(source: unknown): LateEntryReason | null {
  if (!source || typeof source !== "object") return null;
  const value = Reflect.get(source, "lateReason");
  return isLateReason(value) ? value : null;
}

/** The time a step happened: the typed late time when given, else when it was entered. */
export function happenedAtOr(event: { now: Instant; happenedAt?: Instant }): Instant {
  return typeof event.happenedAt === "number" ? event.happenedAt : event.now;
}

/** History's mark on a step entered late: "Entered late, happened at 2:10 am. Reason: Computer outage". */
export function enteredLateNote(happenedAt: Instant, now: Instant, lateReason?: LateEntryReason | null): string {
  const note = `Entered late, happened at ${formatInstantWithDay(happenedAt, now)}`;
  return lateReason ? `${note}. Reason: ${lateReason}` : note;
}

/** `happenedAt` from an event, log entry or audit detail, when it holds a whole time. */
export function readHappenedAt(source: unknown): Instant | null {
  if (!source || typeof source !== "object") return null;
  const value = Reflect.get(source, "happenedAt");
  return typeof value === "number" && Number.isSafeInteger(value) ? value : null;
}

export type RealTimeReading =
  | { kind: "blank" }
  | { kind: "ok"; at: Instant }
  | { kind: "unreadable" }
  | { kind: "future" }
  /** A date with no time beside it, so the moment is not known. */
  | { kind: "date-only" };

/**
 * What the "When it happened" and "Date" boxes say. With no date the time is the latest such clock
 * time, so "23:50" typed just after midnight is last night; the note under the boxes shows the day.
 * `onDate` turns a typed Perth day and time into one instant.
 */
export function readRealTime(
  typed: { time: string; timeText: string; date: string; dateText: string },
  now: Instant,
  onDate: (date: string, time: string) => Instant | undefined,
): RealTimeReading {
  const timeBlank = typed.time === "" && typed.timeText.trim() === "";
  const dateBlank = typed.date === "" && typed.dateText.trim() === "";
  if (timeBlank) return dateBlank ? { kind: "blank" } : { kind: "date-only" };
  // A box with text the kit cannot read is not blank: it must not record as "now".
  if (typed.time === "" || (!dateBlank && typed.date === "")) return { kind: "unreadable" };
  const at = dateBlank ? pastInstantFromClockText(typed.time, now) : onDate(typed.date, typed.time);
  if (at === undefined) return { kind: "unreadable" };
  return at > now ? { kind: "future" } : { kind: "ok", at };
}

/** Why the step cannot be saved with these boxes, or `undefined` when it can. */
export function realTimeBlock(reading: RealTimeReading): string | undefined {
  if (reading.kind === "unreadable") return "Type a real date and time, like 2:10 am or 02:10.";
  if (reading.kind === "date-only") return "Type the time as well as the date.";
  if (reading.kind === "future") return "The time cannot be later than now.";
  return undefined;
}

/** "8:15 pm yesterday" or "10:42 am today": a typed time always says its day before it is saved. */
export function timeWithDay(at: Instant, now: Instant): string {
  return `${formatInstantWithDay(at, now)}${dayOf(at) === dayOf(now) ? " today" : ""}`;
}

/** "Will show as 8:15 pm yesterday, entered 10:42 am today." */
export function willShowAs(at: Instant, now: Instant): string {
  return `Will show as ${timeWithDay(at, now)}, entered ${timeWithDay(now, now)}.`;
}

/** D-339 item 3: a "they have arrived" step, with the typed real time when one was given. */
export function arrivedEvent(
  base: { role: WardFlowRole; now: Instant; movementId: string; actingUnitId: string },
  late: LateEntry = {},
): Extract<WardFlowEvent, { type: "PATIENT_ARRIVED" }> {
  return { type: "PATIENT_ARRIVED", ...base, ...late };
}
