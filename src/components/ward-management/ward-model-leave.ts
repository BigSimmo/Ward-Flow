// Leave beds and the absence-without-leave steps. Moved out of `ward-model.ts` unchanged; that file
// re-exports all of it.
import type { Instant } from "@/components/ward-management/ward-clock";

// Local, not imported from ward-clock: a value import here makes a cycle through ward-model.
const MINUTES_PER_DAY = 24 * 60;

/** How long the leave is meant to be: back the same day, or back after midnight or a later day. Never a limit. */
export type LeaveSpan = "day" | "overnight";

/**
 * A bed occupied by someone on approved leave. **It is its own count and is never merged into
 * `available` (spec D4).** Names the stay it belongs to (`admissionId`, owner ruling 2026-09-25) and
 * nothing else about the person on leave: no reason, no destination.
 *
 * 🔴 **`usable` WAS REMOVED 2026-09-06 — OWNER RULING 11, VIA WARD LEAD.** This type used to say
 * *"it may or may not be fillable while they are away, and a coordinator needs to see which"*, and
 * carried `usable: boolean` — **the ward's statement that the bed could be filled while its occupant
 * was away.** The ruling is that a bed on leave is **not** one a ward would offer, so the field asked
 * a ward to assert exactly what the ruling denies.
 *
 * ⚠️ **THE FIGURE'S MEANING CHANGED WITH IT, AND THIS IS NOT A RENAME.** `capacityBreakdown` counted
 * `leaveUsable` = leave beds flagged usable; it now counts `onLeave` = **beds on leave**. Same
 * population, one assertion fewer. Nothing merges into `availableNow` in either version.
 */
export type LeaveBed = {
  id: string;
  unitId: string;
  /**
   * THE STAY THIS LEAVE BELONGS TO — owner ruling, Josh, 25 September 2026 (11:50): *each bed on
   * leave is linked to the patient stay it belongs to, the same way bed releases are.* Required,
   * never null, and always an `Admission.id` on this same `unitId` whose `state` is `"occupied"`.
   * `RECORD_LEAVE_BED` refuses to create one without it, and refuses a second for the same stay.
   *
   * It ends when the stay ends: leaving (`RECORD_LEAVING` / `RECORD_PATIENT_DISCHARGE`, both through
   * `departAdmission`) removes this record in the same write, so "on leave" can never count a bed
   * whose occupant has already left.
   *
   * A JOIN KEY, NOT A DISPLAY FIELD. It is never merged into availability (spec D4). Adding it
   * changes no bed figure.
   */
  admissionId: string;
  expectedReturn: Instant;
  confirmedAt: Instant;
  /** A role. Never a personal name. */
  confirmedBy: string;
  /**
   * Off-ward leave and medical trips both count as leave beds. After 24 hours the engine may set
   * `openWarningAt` so screens can warn; a person still opens the bed (`END_LEAVE_BED`).
   */
  kind?: "off_ward" | "medical_trip";
  /**
   * #101 (Josh, 27 Oct 2026): the ward's answer to "Leave authorised by the treating psychiatrist",
   * asked only for a patient on an order. Absent when it was not asked. A record, never a gate.
   */
  psychiatristAuthorised?: boolean;
  /**
   * Item 15 (27a, Josh approved 4 Dec 2026): the ward's tick that the carer or nominated person was
   * told about this leave, as admission, transfer and discharge already ask. Advisory: absent when
   * not asked, `false` when left unticked, never a gate.
   */
  carerTold?: boolean;
  /**
   * D-332 (Josh, 2 Dec 2026), item 12: each return time the ward replaced with "Change return time"
   * (`CHANGE_LEAVE_RETURN_TIME`), oldest first: when it was changed, by which role, and the return
   * time it replaced. Field names the demo clock re-anchors (`at`, `expectedReturn`). Absent until
   * the first change.
   */
  earlierReturns?: { at: Instant; by: string; expectedReturn: Instant }[];
  /**
   * Josh, 5 Dec 2026 (Mental Health audit question 4): Day or Overnight, chosen when the leave
   * starts. Absent on older records: read it through `leaveSpanOf`, which works it out from the
   * return time. Counts only; it never limits how long leave can run.
   */
  span?: LeaveSpan;
  /** When the 24-hour "consider opening" warning was raised. Absent until then. */
  openWarningAt?: Instant;
  /**
   * Absent without leave (Patient page gate board, owner approval 9 Oct 2026). Present only while
   * the person is missing: the bed stays held exactly as it does for leave, so no bed figure moves.
   * `since` is when the ward recorded the absence. `steps` lists each missing person step done, a
   * fixed choice and the time it was recorded, never typed text. A list of `{ step, at }` rather than
   * a map keyed by step, so `at` moves with every other time when the demo clock re-anchors
   * (`ward-reanchor.ts` shifts by field name). Ended by `END_LEAVE_BED` on return.
   */
  absentWithoutLeave?: { since: Instant; steps: { step: AbsenceStep; at: Instant }[] };
};

/**
 * P-296: a leave or absence that has ended, kept on the stay it belonged to (`Admission.endedLeaves`)
 * so its history can still be read. The leave as it was recorded plus `endedAt`, when the return was
 * recorded. History only: it holds no bed, is never counted and never reported (R2-40-03 is held).
 */
export type EndedLeave = Pick<
  LeaveBed,
  | "id"
  | "expectedReturn"
  | "confirmedAt"
  | "confirmedBy"
  | "kind"
  | "psychiatristAuthorised"
  | "carerTold"
  | "earlierReturns"
  | "span"
  | "absentWithoutLeave"
> & { endedAt: Instant };

/** Built field by field, never spread, so the stored copy holds only the fields `EndedLeave` names. */
export function endedLeaveOf(leave: LeaveBed, endedAt: Instant): EndedLeave {
  return {
    id: leave.id,
    expectedReturn: leave.expectedReturn,
    confirmedAt: leave.confirmedAt,
    confirmedBy: leave.confirmedBy,
    ...(leave.kind === undefined ? {} : { kind: leave.kind }),
    ...(leave.psychiatristAuthorised === undefined ? {} : { psychiatristAuthorised: leave.psychiatristAuthorised }),
    ...(leave.carerTold === undefined ? {} : { carerTold: leave.carerTold }),
    ...(leave.earlierReturns === undefined ? {} : { earlierReturns: leave.earlierReturns }),
    ...(leave.span === undefined ? {} : { span: leave.span }),
    ...(leave.absentWithoutLeave === undefined ? {} : { absentWithoutLeave: leave.absentWithoutLeave }),
    endedAt,
  };
}

/** R2-37-4: each "Change return time" on a leave, oldest first, with the time it replaced and the new one. */
export function returnTimeChanges(
  leave: Pick<LeaveBed, "earlierReturns" | "expectedReturn">,
): { at: Instant; by: string; from: Instant; to: Instant }[] {
  const earlier = leave.earlierReturns ?? [];
  return earlier.map((change, index) => ({
    at: change.at,
    by: change.by,
    from: change.expectedReturn,
    to: earlier[index + 1]?.expectedReturn ?? leave.expectedReturn,
  }));
}

/**
 * D-38: where the person whose bed is held is, in the words every list uses. An absence without
 * leave is never shown as approved leave. The Patients census and the statistics rosters read this.
 */
export function heldBedLabel(bed: Pick<LeaveBed, "absentWithoutLeave">): "Absent without leave" | "On leave" {
  return bed.absentWithoutLeave ? "Absent without leave" : "On leave";
}

/**
 * THE ONE "NOT BACK FROM LEAVE" RULE (live ward desk review, 20 Dec 2026). Two people due back at
 * 6:29 and 7:59 pm were still out after 10 pm, and only Tools > Due back called them overdue: the bed
 * card, the ward's Act now and the shift brief said nothing, and the task row used a rule of its own
 * (`<=` where Due back used `<`). Every reader now asks this: the ward's typed return time has gone by
 * (strictly after it, as `isTimePassed` reads a typed time) and no absence is recorded (an absence
 * has its own row, D-38). No new threshold and no duration (D-93); the legal status decides only the
 * tone and who is told (item 3 of 30 Nov 2026, D-332), never whether the return has passed.
 */
export function leaveReturnPassed(
  leave: Pick<LeaveBed, "expectedReturn" | "absentWithoutLeave">,
  now: Instant,
): boolean {
  return !leave.absentWithoutLeave && leave.expectedReturn < now;
}

/**
 * The missing person steps a ward records while somebody is absent without leave, in the order the
 * Patient page shows them. Chosen, never typed. A step records only that it was done and when.
 */
export const ABSENCE_STEPS = [
  "searched",
  "psychiatrist_told",
  // Audit A3-2 (13 Oct 2026): the psychiatrist's apprehension and return order. Neutral wording on
  // purpose: the MHA 2014 form number is added only after an MHA adviser confirms it.
  "return_order_made",
  "description_recorded",
  "police_notified",
  "next_of_kin_told",
] as const;
export type AbsenceStep = (typeof ABSENCE_STEPS)[number];

/**
 * A3-13 (Josh signed off): a voluntary patient who is not back from leave is not on an order, so
 * no return order step is asked for. The one list the status card, step count and summary read.
 */
export function absenceStepsFor(voluntary: boolean): readonly AbsenceStep[] {
  return voluntary ? ABSENCE_STEPS.filter((step) => step !== "return_order_made") : ABSENCE_STEPS;
}

export const ABSENCE_STEP_LABELS: Record<AbsenceStep, string> = {
  searched: "Ward and grounds searched",
  psychiatrist_told: "Treating psychiatrist told",
  return_order_made: "Return order made",
  description_recorded: "Description recorded",
  police_notified: "Police notified",
  next_of_kin_told: "Next of kin told",
};

/** The phone's pinned button for each step, so a bare "Record" never stands alone (audit A3-11). */
export const ABSENCE_STEP_BAR_LABELS: Record<AbsenceStep, string> = {
  searched: "Record search done",
  psychiatrist_told: "Record psychiatrist told",
  return_order_made: "Record return order",
  description_recorded: "Record description",
  police_notified: "Record police notified",
  next_of_kin_told: "Record next of kin told",
};

/** The default for a return time: after midnight, or on a later day, than the start is Overnight. */
export function inferLeaveSpan(startedAt: Instant, expectedReturn: Instant): LeaveSpan {
  return Math.floor(expectedReturn / MINUTES_PER_DAY) > Math.floor(startedAt / MINUTES_PER_DAY) ? "overnight" : "day";
}

/** The recorded choice, or for an older record the one worked out from its return time. */
export function leaveSpanOf(bed: Pick<LeaveBed, "span" | "confirmedAt" | "expectedReturn">): LeaveSpan {
  return bed.span ?? inferLeaveSpan(bed.confirmedAt, bed.expectedReturn);
}

/** How many of these leave beds are overnight. */
export function overnightLeaveCount(
  beds: readonly Pick<LeaveBed, "span" | "confirmedAt" | "expectedReturn">[],
): number {
  return beds.filter((bed) => leaveSpanOf(bed) === "overnight").length;
}

/** The split said once beside an on-leave count: "(1 overnight)", or nothing when none are overnight. */
export function overnightLeaveNote(overnight: number): string | undefined {
  return overnight > 0 ? `(${overnight} overnight)` : undefined;
}
