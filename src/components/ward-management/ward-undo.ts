import { isTimePassed, type Instant } from "@/components/ward-management/ward-clock";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import type { Referral } from "@/components/ward-management/ward-model";

/**
 * **UNDO — v10 pass 2 (Josh, 10 Oct 2026).** The v10 build guide offers "Toast with Undo" after a
 * referral decision, a governance review and a Bed board placement. This module holds what the
 * reducer needs to reverse the first and the last EXACTLY: a before/after snapshot of what the
 * decision changed, who made it and when. (A review needs no record: it is one appended row, and
 * its own `at` and `byRole` already say when and by whom.)
 *
 * The rules every undo shares:
 *   1. Only within `UNDO_WINDOW_MINUTES` of the decision. The toast offers a few seconds; the engine
 *      allows a little more on the demonstration clock, and never an open-ended rewrite of history.
 *   2. Only while nothing has changed the subject since (the subject still equals `after`), so an
 *      undo never overwrites a later decision by somebody else.
 *   3. By the role that made the decision (a ward by its own unit), or the coordinator for anyone.
 *      Any other caller is refused with a reason, never silently.
 */
import { UNDO_WINDOW_MINUTES } from "./ward-operational-defaults";

export { UNDO_WINDOW_MINUTES };

/** The most undo records kept; the oldest go first. One per subject, so this is plenty. */
const UNDO_RECORD_LIMIT = 50;

export type ReferralDecisionUndo = {
  kind: "referral-decision";
  action: "ACCEPT_REFERRAL" | "DECLINE_REFERRAL";
  referralId: string;
  at: Instant;
  role: WardFlowRole;
  /** The ward that answered, for a ward answer; `null` for the other destination kinds. */
  unitId: string | null;
  before: Referral;
  after: Referral;
  /** The notices the decision raised, withdrawn again by the undo. */
  noticeIds: string[];
  /** Unique and rising, as on a step record, so an older toast's Undo cannot take back a newer decision. */
  seq?: number;
};

export type BedPlacementUndo = {
  kind: "bed-placement";
  admissionId: string;
  unitId: string;
  at: Instant;
  role: WardFlowRole;
  /** The bed number before the placement; `null` when none was recorded. */
  beforeBed: number | null;
  beforeMovementBed?: number | null;
  beforeReferralBed?: number | null;
  /** Exact destination slot changed by the move; absent on older saves. */
  beforeReferralArmIndex?: number;
  afterBed: number;
  /** Unique and rising, as on a step record, so an older toast's Undo cannot take back a newer move. */
  seq?: number;
  /** Absent on older saves. Null preserves a seed's unrecorded historical bed kind on Undo. */
  bedKindChange?: {
    before: "locked" | "open" | null;
    after: "locked" | "open";
    lockedBefore: number;
    lockedAfter: number;
    capacityRevision: number;
  };
};

/**
 * **v10 pass 3 (Josh, 10 Oct 2026): the undoable steps.** Each undo event takes back the newest of
 * its listed actions on one subject (a movement, a referral, a stay, or the whole network for a
 * handover sign-off). The record is a generic before/after of exactly the records the step changed,
 * so the undo restores them exactly and refuses when any of them has changed since.
 */
export const UNDO_STEP_ACTIONS = {
  UNDO_REFER_TO_UNITS: ["REFER_TO_UNITS"],
  // REG-114, BL-33 (Josh, 26 Dec 2026): the wards just asked about a community referral come back off it.
  UNDO_ASK_MORE_WARDS: ["ASK_MORE_WARDS"],
  UNDO_ACCEPT_IN_PRINCIPLE: ["ACCEPT_IN_PRINCIPLE"],
  // D-271 (2), D-326: a ward's Decline (or the waiting list place it records instead) has an Undo.
  UNDO_WARD_DECLINE: ["DECLINE"],
  UNDO_LEGAL_FORM_RECORD: [
    "RECORD_LEGAL_FORM_WRITTEN",
    "RECORD_LEGAL_FORM_CODE",
    "RECORD_LEGAL_FORM_RECEIVED",
    "RECORD_LEGAL_FORM_EXPIRY",
    // Bug-hunt card 4 (7 Dec 2026): saving form details, including "How it ended: Revoked".
    "RECORD_LEGAL_FORM_DETAILS",
  ],
  UNDO_SUPPORT_NOTIFICATION: ["RECORD_SUPPORT_NOTIFICATION"],
  UNDO_REPATRIATION: ["RECORD_REPATRIATION"],
  // Out of area "Flag early" (Josh, 3 Nov 2026).
  UNDO_FLAG_RETURN_EARLY: ["FLAG_RETURN_EARLY"],
  UNDO_HANDOVER_SIGN_OFF: ["RECORD_HANDOVER_SIGN_OFF"],
  // Q61 (Josh, 31 Oct 2026): the site bed manager's site sign-off, filed against its site.
  UNDO_SITE_HANDOVER_SIGN_OFF: ["RECORD_SITE_HANDOVER_SIGN_OFF"],
  UNDO_ED_STEP: [
    "RECORD_ARRIVED_IN_DEPARTMENT",
    "RECORD_EXAMINATION",
    // Josh, 26 Dec 2026: "Going ahead as voluntary" and "Not going ahead" are one press each.
    "RECORD_AFTER_EXAMINATION",
    "RECORD_MEDICAL_CLEARANCE",
    "RECORD_TRANSPORT_NEED",
    "RECORD_ED_PRESENTATION",
    "HANDOVER_READY",
    // Psychiatry review tracker (Josh, 9 Nov 2026).
    "REQUEST_PSYCH_REVIEW",
    "RECORD_PSYCH_REVIEW_SEEN",
    // Item 7 (D-330, 1 Dec 2026): "Left the department", "Record no referral" and "Withdraw
    // referral" get the standard Undo, filed against the movement like the other ED steps.
    "RECORD_LEFT_DEPARTMENT",
    "RECORD_NO_REFERRAL",
    "WITHDRAW_REFERRAL",
    // Bug-hunt card 4 (7 Dec 2026): "Escalate to State bed desk" comes back from its toast.
    "RECORD_ESCALATION",
    // REG-235: a call outcome on "Who to call" is one tap, so a mistaken "No answer" comes back too.
    "RECORD_ESCALATION_CALL",
    // Item 94 (D-471, signed off by Josh 19 Dec 2026): "Record outcome" keeps its second question and
    // comes back the same exact-or-nothing way as "Withdraw referral". The usual "changed since" rule
    // refuses it once the journey, the pulled bed, a ward's request or the transport job has moved on.
    "RECORD_ED_OUTCOME",
  ],
  UNDO_TRANSPORT_STEP: [
    "TRANSPORT_ACCEPTED",
    "TRANSPORT_EN_ROUTE",
    "PATIENT_COLLECTED",
    "PATIENT_ARRIVED",
    // FE-02 (26 Dec 2026): a diversion, and each later change of its destination, come back too.
    "RECORD_DIVERSION",
  ],
  // Audit A1-12 / A4-24 (13 Oct 2026): "Has left" is reversible from its toast, like Move bed.
  // Item 18: "Collected" comes back the same way, filed against the same stay.
  UNDO_DEPARTURE: ["RECORD_LEAVING", "RECORD_PATIENT_DISCHARGE", "MARK_TRANSPORT_COLLECTED"],
  // Audit A3-10 (13 Oct 2026): Mark absent starts the police steps on one tap, so it offers Undo.
  UNDO_ABSENT_WITHOUT_LEAVE: ["RECORD_ABSENT_WITHOUT_LEAVE"],
  // H-0150 (26 Oct 2026): a bed meeting action marked done by mistake comes back from its toast.
  // Chase Undo (Josh, 3 Nov 2026): a recorded action, such as a Chase tapped by mistake, comes back too.
  UNDO_BED_MEETING_ACTION: ["COMPLETE_BED_MEETING_ACTION", "RECORD_BED_MEETING_ACTION"],
  // Tier 1 item 6 (Josh, 4 Nov 2026): Undo by default wherever the engine can restore exactly.
  // Bug-hunt card 4 (Josh, 7 Dec 2026): leave start, the hold-up (why not leaving), the discharge date
  // and a seclusion start come back from their toast too, each filed against its own stay (`STAY_STEP_KIND`).
  UNDO_BED_STEP: [
    "SET_BED_CLOSED",
    "END_LEAVE_BED",
    "RECORD_LEAVE_BED",
    "RECORD_STAY_DISCHARGE_BLOCKER",
    "CLEAR_STAY_DISCHARGE_BLOCKER",
    "SET_DISCHARGE_BARRIER",
    "SET_HOLD_UP_CHASE",
    "RECORD_HOLD_UP_CHASED",
    "UPDATE_EXPECTED_DISCHARGE",
    "RECORD_RESTRICTIVE_PRACTICE_START",
    // Clinical sitting 26 Dec 2026, Q8: a wrong end comes back for five minutes, filed per episode.
    "RECORD_RESTRICTIVE_PRACTICE_END",
    // Item 93 (18 Dec 2026, D-421 pattern): the weekend discharge "Reviewed" tick and a long stay's
    // "Escalated to" come back from their toast too, each filed against its own stay.
    "MARK_WEEKEND_DISCHARGE_REVIEWED",
    "MARK_STAY_ESCALATED",
    // REG-95: the clinically ready record, cleared by mistake, comes back from its toast.
    "SET_CLINICALLY_READY",
  ],
  UNDO_RELEASE_STEP: [
    "RELEASE_PULL",
    "RELEASE_HELD_BED",
    // Mock-up (simplification R1, 26 Nov 2026): a diverted move's bed release comes back from Undo
    // too, so every "Release pulled bed" has the same safety model.
    "RELEASE_DIVERTED_BED",
    // FE-10 (Josh, Q30): a pulled bed given back with the acceptance ended is this one event, so one
    // Undo puts the bed and the acceptance back together.
    "WITHDRAW_ACCEPTANCE",
    "CANCEL_TRANSPORT",
    "WITHDRAW_WARD_REQUEST",
    "CANCEL_PLANNED_ADMISSION",
    // M37 (D-129, 10 Nov 2026): a discharge signed off from Ward Decisions, filed against its bed release.
    "CONFIRM_BED_RELEASE",
    // FE-68 (D-707): a hold-up cleared from Decisions or Discharges, filed the same way.
    "CLEAR_BED_RELEASE_BLOCK",
    // Item 93 (18 Dec 2026, the D-421 pattern): a planned arrival recorded by mistake comes back,
    // filed against its booking. The usual "changed since" rule refuses it once the ward, the new
    // stay or the booking has changed (another arrival or pull on that ward, a bed move, a date).
    "CONVERT_PLANNED_ADMISSION",
  ],
  UNDO_PATIENT_RECORD: ["RECORD_COMMUNITY_TREATMENT_ORDER", "END_COMMUNITY_TREATMENT_ORDER", "ARCHIVE_PATIENT"],
} as const;
export type UndoStepType = keyof typeof UNDO_STEP_ACTIONS;
export type UndoableStepAction = (typeof UNDO_STEP_ACTIONS)[UndoStepType][number];
export const UNDO_STEP_TYPES = Object.keys(UNDO_STEP_ACTIONS) as UndoStepType[];

/** What each step undo says when there is nothing of its kind on the subject to take back. */
export const UNDO_STEP_NOTHING: Record<UndoStepType, string> = {
  UNDO_REFER_TO_UNITS: "There is no referral to wards on this patient to undo",
  UNDO_ASK_MORE_WARDS: "There is no ask to more wards on this referral to undo",
  UNDO_ACCEPT_IN_PRINCIPLE: "There is no acceptance on this patient to undo",
  UNDO_WARD_DECLINE: "There is no decline on this patient to undo",
  UNDO_LEGAL_FORM_RECORD: "There is no legal form record on this patient to undo",
  UNDO_SUPPORT_NOTIFICATION: "There is no Tell record on this move to undo",
  UNDO_REPATRIATION: "There is no repatriation on this stay to undo",
  UNDO_FLAG_RETURN_EARLY: "There is no early return flag on this stay to undo",
  UNDO_HANDOVER_SIGN_OFF: "There is no handover sign-off to undo",
  UNDO_SITE_HANDOVER_SIGN_OFF: "There is no site handover sign-off to undo",
  UNDO_ED_STEP: "There is no ED step on this patient to undo",
  UNDO_TRANSPORT_STEP: "There is no transport step on this journey to undo",
  UNDO_DEPARTURE: "There is no recorded departure on this stay to undo",
  UNDO_ABSENT_WITHOUT_LEAVE: "There is no absence on this stay to undo",
  UNDO_BED_MEETING_ACTION: "There is no bed meeting action recorded or marked done here to undo",
  UNDO_BED_STEP:
    "There is no bed, leave, hold-up, discharge date, seclusion, weekend review or escalation step here to undo",
  UNDO_RELEASE_STEP: "There is no release, cancellation or planned arrival here to undo",
  UNDO_PATIENT_RECORD: "There is no order or archive on this record to undo",
};

/** The undo event that takes back `action`, or undefined when the action has no undo. */
export function undoStepTypeFor(action: string): UndoStepType | undefined {
  return UNDO_STEP_TYPES.find((type) => (UNDO_STEP_ACTIONS[type] as readonly string[]).includes(action));
}

const BED_STEP_TYPES: ReadonlySet<string> = new Set(["SET_BED_CLOSED", "END_LEAVE_BED", "UNDO_BED_STEP"]);
/** Stay-level steps under `UNDO_BED_STEP`: each kind keeps its own record per stay, so a date change never replaces a leave's. */
export const STAY_STEP_KIND: Readonly<Record<string, string>> = {
  RECORD_LEAVE_BED: "leave-start",
  RECORD_STAY_DISCHARGE_BLOCKER: "hold-up",
  CLEAR_STAY_DISCHARGE_BLOCKER: "hold-up",
  SET_DISCHARGE_BARRIER: "hold-up",
  SET_HOLD_UP_CHASE: "hold-up",
  RECORD_HOLD_UP_CHASED: "hold-up-chased",
  UPDATE_EXPECTED_DISCHARGE: "discharge-date",
  RECORD_RESTRICTIVE_PRACTICE_START: "seclusion-start",
  MARK_WEEKEND_DISCHARGE_REVIEWED: "weekend-review",
  MARK_STAY_ESCALATED: "stay-escalation",
  SET_CLINICALLY_READY: "clinically-ready",
};
/** The end of a seclusion or restraint under `UNDO_BED_STEP`, filed by episode and not by stay. */
const SECLUSION_END_STEP = "seclusion-end";
const STAY_STEP_KINDS: readonly string[] = [...new Set(Object.values(STAY_STEP_KIND))];
/** Steps filed against the patient record they change; see `stepUndoSubjectId` (archived D-14 allowlisted). */
export const PATIENT_RECORD_UNDO_TYPES: ReadonlySet<string> = new Set([
  "RECORD_COMMUNITY_TREATMENT_ORDER",
  "END_COMMUNITY_TREATMENT_ORDER",
  "ARCHIVE_PATIENT",
  "UNDO_PATIENT_RECORD",
]);

/** One subject id from an event's own fields: movement, then referral, then stay; a sign-off's ward; else the network. */
export function undoStepSubjectId(event: object): string {
  const fields = event as {
    movementId?: unknown;
    referralId?: unknown;
    admissionId?: unknown;
    subject?: { id?: unknown };
    action?: unknown;
    type?: unknown;
    unitId?: unknown;
    siteCode?: unknown;
    leaveBedId?: unknown;
    bedNumber?: unknown;
    plannedAdmissionId?: unknown;
    releaseId?: unknown;
    episodeId?: unknown;
  };
  // Tier 1 item 6 (4 Nov 2026): these steps are filed against the bed, leave record or booking they
  // change, so each one's Undo takes back only its own subject. Patient record steps are filed in
  // `stepUndoSubjectId` (ward-flow-subject-id.ts), the archived D-14 allowlisted file that reads the link.
  const type = typeof fields.type === "string" ? fields.type : "";
  const stayStep = (fields as { stayStep?: unknown }).stayStep;
  // One stay can hold a seclusion and a restraint at once, so an end is filed by its episode.
  if (
    (type === "RECORD_RESTRICTIVE_PRACTICE_END" || (type === "UNDO_BED_STEP" && stayStep === SECLUSION_END_STEP)) &&
    typeof fields.episodeId === "string" &&
    fields.episodeId.length > 0
  )
    return `${SECLUSION_END_STEP}:${fields.episodeId}`;
  const stayKind =
    STAY_STEP_KIND[type] ?? (type === "UNDO_BED_STEP" && typeof stayStep === "string" ? stayStep : undefined);
  if (stayKind && STAY_STEP_KINDS.includes(stayKind) && typeof fields.admissionId === "string" && fields.admissionId)
    return `${stayKind}:${fields.admissionId}`;
  if (BED_STEP_TYPES.has(type)) {
    if (typeof fields.leaveBedId === "string" && fields.leaveBedId.length > 0) return `leave:${fields.leaveBedId}`;
    if (typeof fields.unitId === "string" && typeof fields.bedNumber === "number")
      return `bed:${fields.unitId}:${fields.bedNumber}`;
  }
  if (
    (type === "CONFIRM_BED_RELEASE" || type === "CLEAR_BED_RELEASE_BLOCK" || type === "UNDO_RELEASE_STEP") &&
    typeof fields.releaseId === "string" &&
    fields.releaseId.length > 0
  )
    return `release:${fields.releaseId}`;
  if (
    (type === "CANCEL_PLANNED_ADMISSION" || type === "CONVERT_PLANNED_ADMISSION" || type === "UNDO_RELEASE_STEP") &&
    typeof fields.plannedAdmissionId === "string" &&
    fields.plannedAdmissionId.length > 0
  )
    return `planned:${fields.plannedAdmissionId}`;
  // Q61 (31 Oct 2026): a site handover sign-off is filed against its site, so one site's Undo never
  // takes back another site's sign-off, and never a ward's.
  if (
    (fields.type === "RECORD_SITE_HANDOVER_SIGN_OFF" || fields.type === "UNDO_SITE_HANDOVER_SIGN_OFF") &&
    typeof fields.siteCode === "string" &&
    fields.siteCode.length > 0
  )
    return `site-handover:${fields.siteCode}`;
  // Decision 41 (31 Oct 2026): a handover sign-off naming a ward is filed against that ward, so one
  // ward's Undo never takes back another ward's sign-off. One naming none stays the network's.
  if (
    (fields.type === "RECORD_HANDOVER_SIGN_OFF" || fields.type === "UNDO_HANDOVER_SIGN_OFF") &&
    typeof fields.unitId === "string" &&
    fields.unitId.length > 0
  )
    return `handover:${fields.unitId}`;
  // A bed meeting action is filed per record and kind, so marking two actions done on one person
  // keeps an Undo for each (H-0150).
  if (typeof fields.subject?.id === "string" && typeof fields.action === "string")
    return `${fields.subject.id}:${fields.action}`;
  for (const value of [fields.movementId, fields.referralId, fields.admissionId])
    if (typeof value === "string" && value.length > 0) return value;
  return "network";
}

/** One changed record: by id inside a list of records, rows appended to a plain list, or a whole value. */
/** `createdList`: the step created this list where there was none, so an undo that empties it removes it. */
export type StepChange =
  | { slice: string; mode: "id"; id: string; index: number; before: unknown; after: unknown; createdList?: true }
  | { slice: string; mode: "append"; start: number; rows: unknown[]; createdList?: true }
  | { slice: string; mode: "whole"; before: unknown; after: unknown };

export type StepUndo = {
  kind: "step";
  undoType: UndoStepType;
  action: UndoableStepAction;
  subjectId: string;
  at: Instant;
  /** Unique and rising for each step recorded, so an Undo names exactly the step it was offered for. */
  seq?: number;
  role: WardFlowRole;
  /** The ward that acted, for a ward step that names its unit; `null` otherwise. */
  unitId: string | null;
  changes: StepChange[];
};

export type UndoRecord = ReferralDecisionUndo | BedPlacementUndo | StepUndo;

function subjectOf(record: UndoRecord): string {
  if (record.kind === "step") return `step:${record.undoType}:${record.subjectId}`;
  return record.kind === "referral-decision" ? `referral:${record.referralId}` : `admission:${record.admissionId}`;
}

export function stepUndoFor(
  records: readonly UndoRecord[] | undefined,
  undoType: UndoStepType,
  subjectId: string,
): StepUndo | undefined {
  return (records ?? []).find(
    (record): record is StepUndo =>
      record.kind === "step" && record.undoType === undoType && record.subjectId === subjectId,
  );
}

/**
 * The record number an Undo of `undoType` on `subjectId` would be checked against (H-0246): a step
 * record, or the referral decision or bed move record those two older undos keep. A toast sends it
 * as `recordSeq`, so its Undo is refused once a later decision or move has replaced the record.
 */
export function undoRecordSeqFor(
  records: readonly UndoRecord[] | undefined,
  undoType: string,
  subjectId: string,
): number | undefined {
  if (undoType === "UNDO_REFERRAL_DECISION")
    return (records ?? []).find((record) => record.kind === "referral-decision" && record.referralId === subjectId)
      ?.seq;
  if (undoType === "UNDO_PLACE_IN_BED")
    return (records ?? []).find((record) => record.kind === "bed-placement" && record.admissionId === subjectId)?.seq;
  return (UNDO_STEP_TYPES as readonly string[]).includes(undoType)
    ? stepUndoFor(records, undoType as UndoStepType, subjectId)?.seq
    : undefined;
}

/**
 * State keys a step undo never snapshots: the audit trail, refusals, counters, the clock, the
 * configuration and the undo records themselves. Ids are never reused, so counters stay where
 * they are; `dischargeRevisions` only moves forward (a removed stay's entry is dropped on undo).
 */
const STEP_UNDO_IGNORED_KEYS: ReadonlySet<string> = new Set([
  "worldGeneration",
  "auditEvents",
  "auditReviews",
  "auditSequence",
  "auditReviewSequence",
  "auditCaptureStartedAt",
  "rejections",
  "clockOffsetMinutes",
  "scenario",
  "configuration",
  "dischargeRevisions",
  "undoRecords",
]);

/** The next undo record number: above every record kept and above `floor` (the audit sequence). */
export function nextStepUndoSeq(records: readonly UndoRecord[] | undefined, floor: number): number {
  let highest = Number.isFinite(floor) ? floor : 0;
  for (const record of records ?? []) if ((record.seq ?? 0) > highest) highest = record.seq ?? 0;
  return highest + 1;
}

const isRow = (value: unknown): value is { id: string } =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  typeof (value as { id?: unknown }).id === "string";

/** What `next` changed against `before`, record by record. Empty when nothing changed. */
export function diffForStepUndo(before: object, next: object): StepChange[] {
  const changes: StepChange[] = [];
  const was = before as Record<string, unknown>;
  const now = next as Record<string, unknown>;
  for (const slice of Object.keys(now)) {
    if (STEP_UNDO_IGNORED_KEYS.has(slice)) continue;
    const a = was[slice];
    const b = now[slice];
    if (a === b || typeof b === "number") continue;
    if (Array.isArray(a) && Array.isArray(b) && sameRowsDiffed(slice, a, b, changes)) continue;
    if (Array.isArray(b) && (a === undefined || Array.isArray(a))) {
      const old = (a ?? []) as unknown[];
      const first = changes.length;
      let diffed = false;
      if (old.every(isRow) && b.every(isRow)) {
        diffRows(slice, old as { id: string }[], b as { id: string }[], changes);
        diffed = true;
      } else if (old.length <= b.length && old.every((row, index) => row === b[index] || sameRecord(row, b[index]))) {
        if (b.length > old.length)
          changes.push({ slice, mode: "append", start: old.length, rows: b.slice(old.length) });
        diffed = true;
      }
      // A list the step created where there was none stays row by row, so a later step's rows in it
      // never block this undo, and is marked so an undo that empties it removes it (Audit 2 E-19 soak).
      if (diffed) {
        const created = changes[first];
        if (a === undefined && created && created.mode !== "whole") created.createdList = true;
        continue;
      }
    }
    if (!sameRecord(a ?? null, b ?? null)) changes.push({ slice, mode: "whole", before: a ?? null, after: b ?? null });
  }
  return changes;
}

/**
 * The common case, kept cheap: the same number of entries, where every entry that is not the very
 * same object is a row with the same id at the same place. Those rows are compared and the changed
 * ones recorded. False (nothing recorded) when the list does not have that shape.
 */
function sameRowsDiffed(slice: string, was: unknown[], now: unknown[], changes: StepChange[]): boolean {
  if (was.length !== now.length) return false;
  const touched: number[] = [];
  for (let index = 0; index < now.length; index += 1) {
    const before = was[index];
    const after = now[index];
    if (before === after) continue;
    if (!isRow(before) || !isRow(after) || before.id !== after.id) return false;
    touched.push(index);
  }
  for (const index of touched) {
    const before = was[index] as { id: string };
    if (!sameRecord(now[index], before))
      changes.push({ slice, mode: "id", id: before.id, index, before, after: now[index] });
  }
  return true;
}

/**
 * The id-keyed rows `next` changed. A reducer copies only the rows it touches, so rows that stand at
 * the same place with the same id are compared in place (a shared reference costs nothing); the
 * maps are built only when rows were added, removed or reordered.
 */
function diffRows(slice: string, oldRows: { id: string }[], newRows: { id: string }[], changes: StepChange[]) {
  const aligned = oldRows.length === newRows.length && oldRows.every((row, index) => row.id === newRows[index].id);
  if (aligned) {
    oldRows.forEach((row, index) => {
      const after = newRows[index];
      if (after !== row && !sameRecord(after, row))
        changes.push({ slice, mode: "id", id: row.id, index, before: row, after });
    });
    return;
  }
  const oldById = new Map(oldRows.map((row) => [row.id, row]));
  const newById = new Map(newRows.map((row) => [row.id, row]));
  // Recorded last row first: `applyStepUndo` walks the changes backwards, so two or more removed
  // rows (a closure withdrawing both stored late notices, D-221) go back lowest index first, each
  // into the place it stood.
  for (let index = oldRows.length - 1; index >= 0; index -= 1) {
    const row = oldRows[index];
    const after = newById.get(row.id);
    if (after === row || (after !== undefined && sameRecord(after, row))) continue;
    changes.push({ slice, mode: "id", id: row.id, index, before: row, after: after ?? null });
  }
  newRows.forEach((row, index) => {
    if (!oldById.has(row.id)) changes.push({ slice, mode: "id", id: row.id, index, before: null, after: row });
  });
}

/**
 * Where a step's appended rows stand now: at their recorded start, or, when an earlier row has
 * since been taken back by another subject's Undo (one ward's sign-off before another's), at the
 * nearest place before it holding the same rows. -1 when they are not there.
 */
function appendedRowsAt(list: readonly unknown[], change: { start: number; rows: unknown[] }): number {
  const holdsRows = (at: number) => {
    const rows = list.slice(at, at + change.rows.length);
    return rows.length === change.rows.length && sameRecord(rows, change.rows);
  };
  for (let at = Math.min(change.start, list.length - change.rows.length); at >= 0; at -= 1)
    if (holdsRows(at)) return at;
  return -1;
}

/**
 * Review fix (18 Dec 2026, item 93): whether a stay the step created is still named by a record the
 * step did not make once it is taken back, such as a carer callback, a support notification or a
 * handed-over chase filed against the new stay in another slice. Undoing would leave those records
 * pointing at no stay, so the caller refuses. Notices are left out: the step's own read notices stay
 * as "Withdrawn" lines by design. Undo records and the audit trail are history, not live records.
 */
export function createdStayStillNamed(undone: object, record: StepUndo): boolean {
  const created = record.changes.flatMap((change) =>
    change.slice === "admissions" && change.mode === "id" && change.before === null && change.after !== null
      ? [change.id]
      : [],
  );
  if (created.length === 0) return false;
  const world = undone as Record<string, unknown>;
  const text = Object.keys(world)
    .filter((slice) => !STEP_UNDO_IGNORED_KEYS.has(slice) && slice !== "notices")
    .map((slice) => JSON.stringify(world[slice] ?? null))
    .join("\n");
  return created.some((id) => text.includes(JSON.stringify(id)));
}

type EndedLeaveRows = readonly { id: string }[];
type StayRow = Record<string, unknown> & { endedLeaves?: EndedLeaveRows };

/**
 * P-296: a return also files the ended leave on its stay. That list only grows, so a stay row is
 * compared without it: recording a return never blocks the Undo of another step on the stay, and a
 * later step on the stay never blocks the Undo of the return. `own` is what the step itself filed;
 * `onlyEnded` is true when that is all it changed on the stay. Undefined for any other change.
 */
function stayChangeWithEndedLeaves(change: StepChange) {
  if (change.slice !== "admissions" || change.mode !== "id" || change.before === null || change.after === null)
    return undefined;
  const { endedLeaves: was = [], ...before } = change.before as StayRow;
  const { endedLeaves: now = [], ...after } = change.after as StayRow;
  const own = now.filter((leave) => !was.some((earlier) => earlier.id === leave.id));
  return { before, after, own, onlyEnded: own.length > 0 && sameRecord(before, after) };
}

/** Rule 2 for a step: whether any record it changed reads differently now. */
export function stepChangedSince(state: object, record: StepUndo): boolean {
  const current = state as Record<string, unknown>;
  return record.changes.some((change) => {
    const value = current[change.slice];
    if (change.mode === "whole") return !sameRecord(value ?? null, change.after);
    const list = Array.isArray(value) ? (value as unknown[]) : [];
    if (change.mode === "append") return appendedRowsAt(list, change) < 0;
    // A notice the step raised may since have been read; the undo withdraws it all the same.
    if (change.slice === "notices" && change.before === null) return false;
    const row = list.find((candidate) => isRow(candidate) && candidate.id === change.id);
    const stay = stayChangeWithEndedLeaves(change);
    if (stay && row !== undefined) {
      const { endedLeaves = [], ...rest } = row as StayRow;
      if (!stay.own.every((leave) => endedLeaves.some((kept) => sameRecord(kept, leave)))) return true;
      return !stay.onlyEnded && !sameRecord(rest, stay.after);
    }
    return change.after === null ? row !== undefined : row === undefined || !sameRecord(row, change.after);
  });
}

/**
 * The state with the step taken back: each changed record returned to what it was, a created one
 * removed, a removed one put back where it stood, appended rows taken off. One deliberate
 * exception to "exactly": a unit's allocatable revision moves one past the current, never back, so
 * a screen still holding the step's revision is refused rather than mistaken for current.
 */
export function applyStepUndo<S extends object>(state: S, record: StepUndo): S {
  const next = { ...(state as Record<string, unknown>) };
  for (const change of [...record.changes].reverse()) {
    const value = next[change.slice];
    if (change.mode === "whole") {
      if (change.before === null) delete next[change.slice];
      else next[change.slice] = structuredClone(change.before);
      continue;
    }
    const list = Array.isArray(value) ? [...(value as unknown[])] : [];
    if (change.mode === "append") {
      const at = appendedRowsAt(list, change);
      const start = at < 0 ? change.start : at;
      if (change.slice === "notices") {
        const kept = list
          .slice(start, start + change.rows.length)
          .flatMap((row) => (isRow(row) ? [withdrawnNotice(row as never)] : []))
          .filter((row) => row !== undefined);
        list.splice(start, change.rows.length, ...kept);
      } else list.splice(start, change.rows.length);
      next[change.slice] = list;
      continue;
    }
    const at = list.findIndex((candidate) => isRow(candidate) && candidate.id === change.id);
    if (change.before === null) {
      if (at >= 0) {
        const kept = change.slice === "notices" ? withdrawnNotice(list[at] as never) : undefined;
        if (kept) list[at] = kept;
        else list.splice(at, 1);
      }
    } else {
      let restored = structuredClone(change.before) as Record<string, unknown>;
      if (change.slice === "units" && at >= 0) restored = withRevisionPast(restored, list[at]);
      const stay = stayChangeWithEndedLeaves(change);
      if (stay && at >= 0) {
        const { endedLeaves = [], ...rest } = list[at] as StayRow;
        const kept = endedLeaves.filter((leave) => !stay.own.some((own) => own.id === leave.id));
        restored = {
          ...(stay.onlyEnded ? rest : structuredClone(stay.before)),
          ...(kept.length > 0 ? { endedLeaves: kept } : {}),
        };
      }
      if (at >= 0) list[at] = restored;
      else list.splice(Math.min(change.index, list.length), 0, restored);
    }
    next[change.slice] = list;
  }
  for (const change of record.changes) {
    const value = next[change.slice];
    if (change.mode !== "whole" && change.createdList && Array.isArray(value) && value.length === 0)
      delete next[change.slice];
  }
  const revisions = next.dischargeRevisions as Record<string, number> | undefined;
  const admissions = next.admissions as { id: string }[] | undefined;
  if (revisions && admissions) {
    const live = new Set(admissions.map((admission) => admission.id));
    next.dischargeRevisions = Object.fromEntries(Object.entries(revisions).filter(([id]) => live.has(id)));
  }
  return next as S;
}

/** What a notice reads when an Undo takes back the step that raised it, after someone had read it. */
export const WITHDRAWN_NOTICE_PREFIX = "Withdrawn: ";

/** R7 (1 Dec audit): said on an Undo toast when the step raised notices, which can send a phone alert. */
export const PHONE_ALERT_NOT_RECALLED = "A phone alert already sent cannot be recalled by Undo.";

/** True when the step or decision for this subject raised notices (so a phone alert may have gone out). */
export function undoRaisedNotices(
  records: readonly UndoRecord[] | undefined,
  undoType: string,
  subjectId: string,
): boolean {
  if (undoType === "UNDO_REFERRAL_DECISION") {
    const record = (records ?? []).find((row) => row.kind === "referral-decision" && row.referralId === subjectId);
    return record?.kind === "referral-decision" && record.noticeIds.length > 0;
  }
  if (!(UNDO_STEP_TYPES as readonly string[]).includes(undoType)) return false;
  const record = stepUndoFor(records, undoType as UndoStepType, subjectId);
  return (record?.changes ?? []).some(
    (change) => change.slice === "notices" && (change.mode !== "append" || change.rows.length > 0),
  );
}

/**
 * R-low: an Undo drops a notice nobody has read, but a notice already read stays, marked withdrawn,
 * so a reader who saw it is not left wondering where it went. Keeps its read stamp, so it adds no
 * new unread count.
 */
export function withdrawnNotice<N extends { sentence: string; readAt?: unknown }>(notice: N): N | undefined {
  if (notice.readAt === undefined) return undefined;
  return notice.sentence.startsWith(WITHDRAWN_NOTICE_PREFIX)
    ? notice
    : { ...notice, sentence: `${WITHDRAWN_NOTICE_PREFIX}${notice.sentence}` };
}

function withRevisionPast(restored: Record<string, unknown>, current: unknown): Record<string, unknown> {
  const allocatable = restored.allocatable as Record<string, unknown> | undefined;
  if (!allocatable) return restored;
  const revision = (current as { allocatable?: { revision?: number } }).allocatable?.revision ?? 0;
  return { ...restored, allocatable: { ...allocatable, revision: revision + 1 } };
}

/** Adds `record`, replacing any earlier record for the same subject: only the newest is undoable. */
export function withUndoRecord(records: readonly UndoRecord[] | undefined, record: UndoRecord): UndoRecord[] {
  const subject = subjectOf(record);
  return [...(records ?? []).filter((existing) => subjectOf(existing) !== subject), record].slice(-UNDO_RECORD_LIMIT);
}

/** `records` without `record`. */
export function withoutUndoRecord(records: readonly UndoRecord[] | undefined, record: UndoRecord): UndoRecord[] {
  return (records ?? []).filter((existing) => existing !== record);
}

export function referralDecisionUndoFor(
  records: readonly UndoRecord[] | undefined,
  referralId: string,
): ReferralDecisionUndo | undefined {
  return (records ?? []).find(
    (record): record is ReferralDecisionUndo => record.kind === "referral-decision" && record.referralId === referralId,
  );
}

export function bedPlacementUndoFor(
  records: readonly UndoRecord[] | undefined,
  admissionId: string,
): BedPlacementUndo | undefined {
  return (records ?? []).find(
    (record): record is BedPlacementUndo => record.kind === "bed-placement" && record.admissionId === admissionId,
  );
}

/** Rule 1. `now` before the decision is refused too: the clock never runs backwards. */
export function undoWindowRefusal(at: Instant, now: Instant): string | null {
  if (!Number.isFinite(now) || now < at) return "Undo is only possible after the decision it reverses";
  // The one clock rule (audit L2): the window closes once the clock is past its last minute.
  return isTimePassed(at + UNDO_WINDOW_MINUTES, now)
    ? `Undo is only possible within ${UNDO_WINDOW_MINUTES} minutes of the decision`
    : null;
}

/** Rule 3. The coordinator may always; otherwise the same role, and a ward only for its own unit. */
export function undoRoleRefusal(
  record: { role: WardFlowRole; unitId: string | null },
  role: WardFlowRole,
  actingUnitId: string | undefined,
): string | null {
  if (role === "coordinator") return null;
  if (role !== record.role) return "Only the role that made this decision, or the coordinator, can undo it";
  if (role === "ward" && record.unitId !== null && actingUnitId !== record.unitId)
    return "Only the ward that made this decision, or the coordinator, can undo it";
  return null;
}

/** JSON reads a non-finite number and an `undefined` array item as `null`. */
function jsonScalar(value: unknown): unknown {
  if (value === undefined) return null;
  return typeof value === "number" && !Number.isFinite(value) ? null : value;
}

/**
 * Rule 2: whether a record still reads exactly as the decision left it (survives a save and
 * restore). Key-order independent, with `undefined` members dropped as JSON drops them. Walks the two values directly and stops at
 * the first difference or shared reference, so diffing a step stays cheap on a full state.
 */
export function sameRecord(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let index = 0; index < a.length; index += 1)
      if (!sameRecord(jsonScalar(a[index]), jsonScalar(b[index]))) return false;
    return true;
  }
  const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object";
  if (isObject(a) && isObject(b)) {
    // A reducer usually changes a plain value, so look for one of those first: cheap, and it spares
    // a deep walk of every nested list before the difference.
    for (const key in a) {
      const item = a[key];
      if (item === undefined || item === b[key] || isObject(item) || !Object.hasOwn(a, key)) continue;
      const other = b[key];
      if (other === undefined || isObject(other) || jsonScalar(item) !== jsonScalar(other)) return false;
    }
    let members = 0;
    for (const key in a) {
      if (!Object.hasOwn(a, key) || a[key] === undefined) continue;
      members += 1;
      if (!Object.hasOwn(b, key) || !sameRecord(a[key], b[key])) return false;
    }
    for (const key in b) if (Object.hasOwn(b, key) && b[key] !== undefined) members -= 1;
    return members === 0;
  }
  if (isObject(a) || isObject(b) || a === undefined || b === undefined) return false;
  return jsonScalar(a) === jsonScalar(b);
}
