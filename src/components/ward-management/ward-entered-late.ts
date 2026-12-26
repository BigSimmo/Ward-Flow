import {
  dayOf,
  formatInstantWithDay,
  pastInstantFromClockText,
  type Instant,
} from "@/components/ward-management/ward-clock";
import type { WardFlowEvent, WardFlowRole } from "@/components/ward-management/ward-flow-events";
import {
  latestOutage,
  standingOutages,
  type OutageWindowRecord,
} from "@/components/ward-management/ward-outage-records";
import type { Movement } from "@/components/ward-management/ward-model";

/**
 * ENTERED LATE (D-339 item 3, Josh, 1 Dec 2026; always offered since 26 Dec 2026). A person may type
 * the real time an admission, a discharge or a ward transfer happened. The event keeps its own `now`
 * (when it was entered) and adds `happenedAt`; the patient's timeline facts (arrived, left) use
 * `happenedAt`. History shows "Entered late, happened at 2:10 am" beside the entry time.
 *
 * 🔒 **NOTHING GUESSED (D-135).** The time is typed by a person, it is optional, and it is never later
 * than now or before the step it follows. It is within the last 24 hours, or inside a window the
 * coordinator recorded ("We were down from __ to __").
 */

/** How far back a clock time reaches: the last 24 hours, or an outage that ended this recently. */
export const ENTERED_LATE_OFFER_MINUTES = 24 * 60;

/** The label on the optional time field in the arrival, discharge and transfer dialogs. */
export const ENTERED_LATE_FIELD_LABEL = "It happened at";

type OutageState = { outageWindows?: readonly OutageWindowRecord[] };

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
 * words. `notBefore` is the earliest the step can have happened (for a discharge, the arrival).
 */
export function enteredLateRefusal(
  state: OutageState,
  happenedAt: unknown,
  now: Instant,
  notBefore?: EnteredLateFloor,
): string | null {
  if (happenedAt === undefined) return null;
  if (typeof happenedAt !== "number" || !Number.isSafeInteger(happenedAt))
    return "The time it happened must be a typed time";
  if (happenedAt > now) return "The time it happened cannot be later than now";
  const inside = standingOutages(state.outageWindows).some(
    (window) => happenedAt >= window.from && happenedAt <= window.to,
  );
  if (!inside && now - happenedAt > ENTERED_LATE_OFFER_MINUTES)
    return "The time it happened must be in the last 24 hours";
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
  { kind: "blank" } | { kind: "ok"; at: Instant } | { kind: "unreadable" } | { kind: "early"; message: string };

/** The step this one follows: a typed time cannot be before it. */
export type EnteredLateFloor = { at: Instant | null | undefined; message: string };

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

/**
 * The dialog's reading of the typed late time: blank (it happened now), the time it happened, or why
 * it cannot go. The latest such clock time inside a recent outage wins, so a time from yesterday's
 * outage reads as yesterday even when typed today (Codex review on #1765); otherwise it is the latest
 * such clock time not after now.
 */
export function readEnteredLate(
  text: string,
  outage: Pick<OutageWindowRecord, "from" | "to"> | null,
  now: Instant,
  notBefore?: EnteredLateFloor,
): EnteredLateReading {
  if (text.trim() === "") return { kind: "blank" };
  const inOutage = outage ? pastInstantFromClockText(text, Math.min(now, outage.to)) : undefined;
  const at =
    outage && inOutage !== undefined && inOutage >= outage.from ? inOutage : pastInstantFromClockText(text, now);
  if (at === undefined) return { kind: "unreadable" };
  if (typeof notBefore?.at === "number" && at < notBefore.at) return { kind: "early", message: notBefore.message };
  return { kind: "ok", at };
}

/** Why the step cannot be recorded with this typed time, or `undefined` when it can. */
export function enteredLateBlock(reading: EnteredLateReading): string | undefined {
  if (reading.kind === "unreadable") return "Type the time it happened as a clock time, for example 2:10 am or 02:10.";
  if (reading.kind === "early") return `${reading.message}.`;
  return undefined;
}

/** A "they have arrived" step, with the typed outage time (D-339 item 3) or the confirmed one (R2-7-17). */
export function arrivedEvent(
  base: { role: WardFlowRole; now: Instant; movementId: string; actingUnitId: string },
  { happenedAt, arrivalTime }: { happenedAt?: Instant; arrivalTime?: "crew" | "now" } = {},
): Extract<WardFlowEvent, { type: "PATIENT_ARRIVED" }> {
  return {
    type: "PATIENT_ARRIVED",
    ...base,
    ...(happenedAt === undefined ? {} : { happenedAt }),
    ...(arrivalTime === undefined ? {} : { arrivalTime }),
  };
}
