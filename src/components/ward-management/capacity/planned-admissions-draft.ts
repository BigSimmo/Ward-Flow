// src/components/ward-management/capacity/planned-admissions-draft.ts
//
// The booking form's draft and the pure steps the planned admissions panel takes with it: apply
// an edit, list the day options, and turn the typed day, time and stay into event fields. Kept out
// of the component so each step is tested on its own.
import {
  isPlannedAdmissionStayDays,
  PLANNED_ADMISSION_MAX_STAY_DAYS,
  PLANNED_ADMISSION_WINDOW_DAYS,
  type PlannedAdmissionReason,
} from "../ward-admissions";
import type { OverrideReason } from "../ward-change-reasons";
import { dayOf, MINUTES_PER_DAY, minuteOfDay, minuteOfDayFromClockText, type Instant } from "../ward-clock";
import { authorisationBlocksPlacement } from "../ward-authorisation";
import { requiresAuthorisedDestination } from "../ward-eligibility";
import type { Cohort, LegalStatus, RecordedSex, ReferralGender, Unit } from "../ward-model";

export type PlannedAdmissionDraft = {
  who: "patient" | "initials";
  patientId: string;
  initials: string;
  sex: RecordedSex;
  /** Picked for an initials-only booking; absent is not recorded. A linked patient's is the record's. */
  gender?: ReferralGender;
  /** Blank ("") until chosen: a new booking opens with no reason, ward or legal status picked. */
  reason: PlannedAdmissionReason | "";
  unitId: string;
  /**
   * Days from today; "" until chosen and "unknown" for "Not known yet" (D-701). Negative only when an
   * overdue booking is being changed.
   */
  dayOffset: number | "unknown" | "";
  time: string;
  /** D-701: "Not known yet" is ticked; an unknown day leaves the time unknown too. */
  timeNotKnown: boolean;
  stayDays: string;
  stayNotKnown: boolean;
  legalStatus: LegalStatus | "";
  /** Recorded for an initials-only booking; derived from the record for a linked patient. */
  /** Blank until chosen (RR-25). */
  ageBand: Cohort | "";
  /**
   * Audit 24-1 CS2-19: the reason chosen from `OVERRIDE_REASONS` when the ward is not authorised
   * for the legal status; absent until one is picked. Sent only while the ward still needs it.
   */
  overrideReason?: OverrideReason;
};

/**
 * Whether this legal status on this ward needs a recorded override reason (Audit 24-1 CS2-19): the
 * status needs an authorised bed and the ward is not authorised. The same rule the reducer's
 * authorisation gate reads (`requiresAuthorisedDestination`), so the form asks exactly when the
 * reducer would refuse. D-189 item 9(a): read through the one switch, and authorisation steers
 * nothing (D-209 item 9), so no reason is asked.
 */
export function authorisationReasonNeeded(
  legalStatus: LegalStatus | "",
  unit: Pick<Unit, "authorised"> | undefined,
): boolean {
  return (
    unit !== undefined &&
    legalStatus !== "" &&
    requiresAuthorisedDestination(legalStatus) &&
    authorisationBlocksPlacement(unit)
  );
}

/** Merges an edit into the open draft; with no draft open there is nothing to change. */
export function applyDraftPatch(
  current: PlannedAdmissionDraft | null,
  patch: Partial<PlannedAdmissionDraft>,
): PlannedAdmissionDraft | null {
  return current ? { ...current, ...patch } : current;
}

/** The "hh:mm" value a time input needs. Never displayed as text: rows use formatInstantWithDay. */
export function clockInputValue(instant: Instant): string {
  const minute = minuteOfDay(instant);
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

/**
 * Minutes past midnight for a typed time, or null when it is not a clock time. Reads the one
 * clock-text rule (`minuteOfDayFromClockText`), so "9:05" and "0905" count here as everywhere else.
 */
export function parseClockInput(value: string): number | null {
  return minuteOfDayFromClockText(value) ?? null;
}

/**
 * The day options: today and the window ahead, plus the booking's own past day when an overdue
 * booking is changed, so opening and saving it never moves the arrival to today.
 */
export function plannedDayOffsets(currentOffset: PlannedAdmissionDraft["dayOffset"]): number[] {
  const window = Array.from({ length: PLANNED_ADMISSION_WINDOW_DAYS }, (_, offset) => offset);
  return typeof currentOffset === "number" && currentOffset < 0 ? [currentOffset, ...window] : window;
}

export type DraftTiming =
  | {
      ok: true;
      expectedArrivalAt: Instant | null;
      arrivalTimeNotKnown?: true;
      expectedStayDays: number | null;
    }
  | { ok: false; refusal: string };

/** Which of day, time and stay is still unanswered: each needs a value or "Not known yet" (D-701). */
export function draftTimingMissing(draft: PlannedAdmissionDraft): string | undefined {
  if (draft.dayOffset === "") return "Choose a day first";
  if (draft.dayOffset !== "unknown" && !draft.timeNotKnown && draft.time === "") return "Enter an arrival time first";
  if (!draft.stayNotKnown && draft.stayDays.trim() === "") return "Enter an expected stay first";
  return undefined;
}

/** The arrival instant and stay the draft names, or the sentence that says what to fix. */
export function draftTiming(draft: PlannedAdmissionDraft, now: Instant): DraftTiming {
  if (draft.dayOffset === "") return { ok: false, refusal: "Choose a day first" };
  const timeNotKnown = draft.dayOffset === "unknown" || draft.timeNotKnown;
  const minute = timeNotKnown ? 0 : parseClockInput(draft.time);
  if (minute === null) return { ok: false, refusal: "Enter the arrival time as hh:mm." };
  const stay = /^\d+$/.test(draft.stayDays.trim()) ? Number(draft.stayDays.trim()) : Number.NaN;
  if (!draft.stayNotKnown && !isPlannedAdmissionStayDays(stay))
    return {
      ok: false,
      refusal: `Enter the expected stay as a whole number of days from 1 to ${PLANNED_ADMISSION_MAX_STAY_DAYS}.`,
    };
  return {
    ok: true,
    expectedArrivalAt:
      typeof draft.dayOffset === "number" ? (dayOf(now) + draft.dayOffset) * MINUTES_PER_DAY + minute : null,
    ...(typeof draft.dayOffset === "number" && timeNotKnown ? { arrivalTimeNotKnown: true as const } : {}),
    expectedStayDays: draft.stayNotKnown ? null : stay,
  };
}

export { plannedInitialsRefusal } from "../ward-admissions";
