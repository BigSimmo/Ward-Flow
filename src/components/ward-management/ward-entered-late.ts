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
import {
  latestOutage,
  standingOutages,
  type OutageWindowRecord,
} from "@/components/ward-management/ward-outage-records";
import type { Movement } from "@/components/ward-management/ward-model";

/**
 * ENTERED LATE (D-339 item 3, widened by the clinical sitting of 26 Dec 2026, Q12). A person may type
 * the real time a legal, leave, seclusion, discharge or arrival event happened, not only after a
 * recorded outage. The event keeps its own `now` (when it was entered) and adds `happenedAt`; the
 * patient's timeline facts use `happenedAt`. History shows "Entered late, happened at 2:10 am".
 *
 * Two limits, one check. Legal, seclusion and leave events take any past time, and more than 24 hours
 * late needs a listed reason. A discharge or a check-in takes the last 24 hours, or a time inside a
 * window the coordinator recorded ("We were down from __ to __").
 *
 * 🔒 **NOTHING GUESSED (D-135).** The time is typed by a person, it is optional, and it is never later
 * than now or before the step it follows.
 */

/** How far back a discharge or check-in reaches: the last 24 hours, or an outage that ended this recently. */
export const ENTERED_LATE_OFFER_MINUTES = 24 * 60;

/** The label on the typed real time. */
export const ENTERED_LATE_FIELD_LABEL = "When it happened";
/** The words for it, so the screen and the refusal read the one limit. */
export const LATE_REASON_AFTER = `more than ${ENTERED_LATE_OFFER_MINUTES / 60} hours`;
export const LATE_REASON_REFUSAL = `Choose a reason. It happened ${LATE_REASON_AFTER} ago.`;

/** The two optional fields a late event carries. */
export type LateEntry = { happenedAt?: Instant; lateReason?: LateEntryReason };

/** The step this one follows: a typed time cannot be before it. */
export type EnteredLateFloor = { at: Instant | null | undefined; message: string };

type OutageState = { outageWindows?: readonly OutageWindowRecord[] };

/** Whether a typed time is more than 24 hours old, so the screen asks for a reason. */
export function needsLateReason(at: Instant, now: Instant): boolean {
  return now - at > MINUTES_PER_DAY;
}

function isLateReason(value: unknown): value is LateEntryReason {
  return (LATE_ENTRY_REASONS as readonly unknown[]).includes(value);
}

/**
 * The outage a typed time is read against first: the latest recorded window that ended within the
 * last 24 hours (and not after now), or `null`.
 */
export function enteredLateOutage(
  windows: readonly OutageWindowRecord[] | undefined,
  now: Instant,
): OutageWindowRecord | null {
  return latestOutage(
    standingOutages(windows).filter((window) => now - window.to <= ENTERED_LATE_OFFER_MINUTES),
    now,
  );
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
  notBefore?: EnteredLateFloor,
  /** Set for a discharge or a check-in: the record whose outages may reach past the last 24 hours. */
  dayLimit?: OutageState,
): string | null {
  if (happenedAt === undefined) return lateReason === undefined ? null : "Type the time it happened";
  if (typeof happenedAt !== "number" || !Number.isSafeInteger(happenedAt))
    return "The time it happened must be a typed time";
  if (happenedAt > now) return "The time it happened cannot be later than now";
  // The 24 hour limit is said before the step order: a day-old time is wrong whatever came first.
  if (
    dayLimit &&
    now - happenedAt > ENTERED_LATE_OFFER_MINUTES + LATE_ENTRY_BOUNDARY_TOLERANCE_MINUTES &&
    !standingOutages(dayLimit.outageWindows).some((window) => happenedAt >= window.from && happenedAt <= window.to)
  )
    return "The time it happened must be in the last 24 hours";
  if (typeof notBefore?.at === "number" && happenedAt < notBefore.at) return notBefore.message;
  if (lateReason !== undefined && !isLateReason(lateReason)) return "Choose a reason from the list.";
  if (dayLimit) return null;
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

/** The parts of a journey that say when its last step was. */
export type JourneySteps = Pick<Movement, "openedAt" | "stageChanges" | "transport"> | null | undefined;

/** The last recorded step of a journey, which an arrival cannot be before. */
export function arrivalFloor(movement: JourneySteps, sourceArrivedAt?: Instant | null): EnteredLateFloor {
  const steps = [
    movement?.openedAt,
    movement?.stageChanges.at(-1)?.at,
    movement?.transport?.collectedAt,
    movement?.transport?.arrivedAt,
    sourceArrivedAt,
  ].filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  return {
    at: steps.length > 0 ? Math.max(...steps) : undefined,
    message: "The time they arrived cannot be before the last recorded step of this journey",
  };
}

/** A crew step (accepted, set off, collected) entered after an outage cannot be before the step it follows. */
export function crewStepFloor(movement: JourneySteps): EnteredLateFloor {
  return {
    at: arrivalFloor(movement).at,
    message: "The time it happened cannot be before the last recorded step of this journey",
  };
}

/** A discharge cannot be before the person arrived. */
export function departureFloor(stay: { arrivedAt: Instant | null } | undefined): EnteredLateFloor {
  return { at: stay?.arrivedAt, message: "The time they left cannot be before they arrived" };
}

export type RealTimeReading =
  | { kind: "blank" }
  | { kind: "ok"; at: Instant }
  | { kind: "unreadable" }
  | { kind: "future" }
  /** A date with no time beside it, so the moment is not known. */
  | { kind: "date-only" }
  /** Before the step it follows. */
  | { kind: "early"; message: string };

/**
 * What the "When it happened" and "Date" boxes say. With no date the time is the latest such clock
 * time, so "23:50" typed just after midnight is last night; the note under the boxes shows the day.
 * `onDate` turns a typed Perth day and time into one instant. The latest such clock time inside a recent
 * `outage` wins, so a time from yesterday's outage reads as yesterday even when typed today (Codex
 * review on #1765).
 */
export function readRealTime(
  typed: { time: string; timeText: string; date: string; dateText: string },
  now: Instant,
  onDate: (date: string, time: string) => Instant | undefined,
  { outage, notBefore }: { outage?: Pick<OutageWindowRecord, "from" | "to"> | null; notBefore?: EnteredLateFloor } = {},
): RealTimeReading {
  const timeBlank = typed.time === "" && typed.timeText.trim() === "";
  const dateBlank = typed.date === "" && typed.dateText.trim() === "";
  if (timeBlank) return dateBlank ? { kind: "blank" } : { kind: "date-only" };
  // A box with text the kit cannot read is not blank: it must not record as "now".
  if (typed.time === "" || (!dateBlank && typed.date === "")) return { kind: "unreadable" };
  const inOutage = outage && dateBlank ? pastInstantFromClockText(typed.time, Math.min(now, outage.to)) : undefined;
  const at = !dateBlank
    ? onDate(typed.date, typed.time)
    : outage && inOutage !== undefined && inOutage >= outage.from
      ? inOutage
      : pastInstantFromClockText(typed.time, now);
  if (at === undefined) return { kind: "unreadable" };
  if (at > now) return { kind: "future" };
  if (typeof notBefore?.at === "number" && at < notBefore.at) return { kind: "early", message: notBefore.message };
  return { kind: "ok", at };
}

/** Why the step cannot be saved with these boxes, or `undefined` when it can. */
export function realTimeBlock(reading: RealTimeReading): string | undefined {
  if (reading.kind === "unreadable") return "Type a real date and time, like 2:10 am or 02:10.";
  if (reading.kind === "date-only") return "Type the time as well as the date.";
  if (reading.kind === "future") return "The time cannot be later than now. Check the date and time.";
  if (reading.kind === "early") return `${reading.message}.`;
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

/** A "they have arrived" step, with the typed outage time (D-339 item 3) or the confirmed one (R2-7-17). */
export function arrivedEvent(
  base: { role: WardFlowRole; now: Instant; movementId: string; actingUnitId: string },
  late: LateEntry & { arrivalTime?: "crew" | "now" } = {},
): Extract<WardFlowEvent, { type: "PATIENT_ARRIVED" }> {
  return { type: "PATIENT_ARRIVED", ...base, ...late };
}
