import type { AuditDecision } from "./ward-audit";
import type { Instant } from "./ward-clock";
import type { WardFlowEvent } from "./ward-flow-events";
import { roleOfRecordedLabel, WARD_FLOW_ROLE_LABELS } from "./ward-flow-roles";
import type { WardFlowState } from "./ward-flow-reducer";
import type { Movement, Notice } from "./ward-model";
import { currentLegalDueAt } from "./ward-legal-form-progression";
import { awayStayCountsAsOnOrder, leaveReturnPassedApplies } from "./ward-stay-legal";
import { SNOOZE_MAX_MINUTES } from "./ward-operational-defaults";
import { plannedArrivalDueAt } from "./ward-admissions";
import { ARRIVAL_LATE_GRACE_MINUTES, expectedArrival } from "./ward-arrival-timing";
import { declinedByManySince } from "./ward-waitlist";
import { duplicateBedRequestSince } from "./ward-duplicate-bed-requests";
import { heldBedElsewhereOf } from "./ward-held-bed-elsewhere";
import { leaveBedReminderAt, silentWardAskedAt, silentWardReminderWait } from "./ward-timed-reminders";
import { dischargeDatePromptSince, morningNumbersLateSince } from "./ward-own-reminders";
import { homeServiceReturnOf, reviewDayEndsAt } from "./out-of-area/home-service-return";
import {
  BED_MEETING_ACTION_INBOX_PREFIX,
  meetingActionOfInboxId,
  openMeetingAction,
  type BedMeetingAction,
} from "./bed-meeting/bed-meeting-actions";
import {
  activeSnooze,
  currentInboxOwner,
  snoozeAllowed,
  SNOOZE_REASON_IDS,
  type InboxOwnershipEntry,
  type InboxSnoozeEntry,
} from "./ward-inbox-snooze";

type InboxAcknowledgement = {
  at: Instant;
  by: string;
};

export type InboxCompletionEntry = {
  at: Instant;
  by: string;
  kind: "completed" | "reopened";
};

export type InboxItemKind = "fact" | "commitment";

export type RejectFn = (state: WardFlowState, event: WardFlowEvent, reason: string) => WardFlowState;

function findNotice(state: WardFlowState, noticeId: string): Notice | undefined {
  return state.notices.find((candidate: Notice) => candidate.id === noticeId);
}

/**
 * Returns "complete" if the last completion entry is "completed", otherwise "open".
 * No entries (undefined or []) means "never completed".
 */
export function inboxItemCompletionState(entries: readonly InboxCompletionEntry[] | undefined): "complete" | "open" {
  if (!entries || entries.length === 0) return "open";
  return entries[entries.length - 1].kind === "completed" ? "complete" : "open";
}

/**
 * WHAT KIND OF THING AN ACTION-INBOX ROW IS — ward-lead task, 2026-09-06.
 *
 * - "fact" — a live clinical or legal truth the inbox COMPUTES from movements and units.
 *   Leaves the list when the underlying situation changes, and never because somebody ticked it.
 * - "commitment" — a human undertaking. Leaves when the person says they finished.
 */
export const INBOX_CATEGORIES = {
  /** An accepted destination that is not authorised to hold this patient's legal status. */
  destination_unlawful: { idPrefix: "destination-unlawful-", kind: "fact" },
  /** Mechanism review (1 Dec 2026), item 6: an accepted or pulled person whose accepting ward has
   *  since closed to admissions. Act now, one row per open journey. Leaves when the ward reopens, the
   *  person is re-placed or they move. Remainder is the movement id. */
  accepted_ward_closed: { idPrefix: "accepted-ward-closed-", kind: "fact" },
  /** A statutory form past its recorded deadline. */
  legal_timing_breached: { idPrefix: "legal-", kind: "fact" },
  /** Clinical sitting 26 Dec 2026, Q9: the typed end time is within the soon warning (amber), then
   *  the urgent one (act now), from `ward-legal-end-alerts.ts`. Each leaves when the time passes, a
   *  later one is typed or the form is recorded as ended. Remainder is the movement id. */
  form_ending_soon: { idPrefix: "form-ending-soon-", kind: "fact" },
  form_ending_now: { idPrefix: "form-ending-now-", kind: "fact" },
  /** Q10 (REG-8): the same three stages for a form a later one replaced, until a person records how
   *  it ended. Remainder is the movement id. */
  earlier_form_ending_soon: { idPrefix: "earlier-form-ending-soon-", kind: "fact" },
  earlier_form_ending_now: { idPrefix: "earlier-form-ending-now-", kind: "fact" },
  earlier_form_end_passed: { idPrefix: "earlier-form-passed-", kind: "fact" },
  /** A bed hold that has lapsed. */
  bed_pull_expired: { idPrefix: "bed-pull-", kind: "fact" },
  /** Destinations declined by units. */
  destinations_declined: { idPrefix: "declines-", kind: "fact" },
  /** Transport accepted and not yet departed. */
  transport_awaiting_departure: { idPrefix: "transport-", kind: "fact" },
  /** P068 (Josh, 27 Oct 2026, 10:02 PM AWST), bounded by D-221 (14 Nov 2026): a journey 10 minutes
   *  or more past its expected time (ward ETA, else booking estimate) and not yet late. Review. */
  transport_booking_estimate_passed: { idPrefix: "eta-passed-", kind: "fact" },
  /** D-221 (Josh, 14 Nov 2026): a journey more than the signed grace past its expected time and not
   *  arrived. Act now, for the coordinator, the accepting ward and the referrer. Leaves on arrival,
   *  diversion or closure. Remainder is the movement id. */
  arrival_late: { idPrefix: "arrival-late-", kind: "fact" },
  /** D-221 (Josh, 14 Nov 2026): a collected journey diverted elsewhere with its bed still pulled. Act
   *  now, for the coordinator and the accepting ward. Leaves on RELEASE_DIVERTED_BED (which closes
   *  the journey). Remainder is the movement id. */
  transport_diverted: { idPrefix: "diverted-", kind: "fact" },
  /** A planned admission whose expected arrival has passed without the arrival being recorded.
   *  Its row's remainder is a planned-admission id, not a movement id (stream D). */
  planned_arrival_overdue: { idPrefix: "planned-arrival-", kind: "fact" },
  /** Stream A, 9 Oct 2026: a referral not answered within its decision target (default, set in Settings). */
  target_referral_decision: { idPrefix: "target-referral-decision-", kind: "fact" },
  /** An accepted transfer whose bed has not been pulled within its target. */
  target_transfer_acceptance: { idPrefix: "target-transfer-acceptance-", kind: "fact" },
  /** A pulled bed with no transport booked within its target. */
  target_transport_booked: { idPrefix: "target-transport-booked-", kind: "fact" },
  /**
   * The same three targets while still running (a countdown, amber). Their own ids, so snoozing a
   * countdown never hides the overdue row that replaces it, and a review-level row for the cap.
   */
  target_pending_referral_decision: { idPrefix: "target-pending-referral-decision-", kind: "fact" },
  target_pending_transfer_acceptance: { idPrefix: "target-pending-transfer-acceptance-", kind: "fact" },
  target_pending_transport_booked: { idPrefix: "target-pending-transport-booked-", kind: "fact" },
  /** An involuntary patient's admission or transfer with a carer, PSP or MHAS notification not yet
   *  recorded (advisory). Leaves when every party has a record. Remainder is the movement id. */
  support_notification_arrival: { idPrefix: "notify-arrival-", kind: "fact" },
  /** The same, for a discharge. Remainder is the discharged stay's admission id (a stay may have
   *  no movement), checked against `state.admissions` by `ACKNOWLEDGE_INBOX_ITEM`. */
  support_notification_discharge: { idPrefix: "notify-discharge-", kind: "fact" },
  /** Audit A3-1 (13 Oct 2026): a person on an order recorded absent without leave. Act now. Leaves
   *  when the return is recorded. Remainder is the stay's admission id (`ward-absence-tasks.ts`). */
  absent_without_leave: { idPrefix: "awol-", kind: "fact" },
  /** Item 3 (30 Nov 2026 rulings): a person on an order (or with no legal status recorded) whose
   *  typed leave return time has passed with no return or absence recorded. Act now. Leaves when the
   *  return or the absence is recorded. Remainder is the stay's admission id (`ward-absence-tasks.ts`). */
  leave_return_passed: { idPrefix: "leave-return-passed-", kind: "fact" },
  /** Clinical owner ruling (14 Oct 2026): an open, unplaced movement with no eligible bed anywhere
   *  in the network. The patient stays on the waitlist with a visible flag and the bed coordinator
   *  is notified; nothing drops or releases them. Act now. Remainder is the movement id. */
  no_eligible_bed: { idPrefix: "no-eligible-bed-", kind: "fact" },
  /** Audit F-19 (19 Oct 2026): one person with more than one active bed request. Coordinator only
   *  (Josh, 19 Oct). Leaves when one is answered or withdrawn. Remainder is the patient id
   *  (`ward-duplicate-bed-requests.ts`). */
  duplicate_bed_request: { idPrefix: "duplicate-bed-request-", kind: "fact" },
  /** M11 and owner question 8 (D-210 (Josh, 14 Nov 2026)): a bed held for an accepted referral
   *  while the person is pulled into, or occupies, a bed on another journey. Flagged with an offer to
   *  release it, never a block. Coordinator only, as it names where else the person is. Leaves when
   *  the bed is released or the stay ends. Remainder is the referral id (`ward-held-bed-elsewhere.ts`). */
  bed_held_elsewhere: { idPrefix: "bed-held-elsewhere-", kind: "fact" },
  /** Overall review (20 Oct 2026): the coordinator's daily "nobody missed" check, ticked off with
   *  "Checked, all accounted for" (`COMPLETE_INBOX_ITEM`), which records the role and the time. A
   *  commitment, never a row on any list. Remainder is `day-` and the demo day (`dailyCheckId`). */
  daily_check: { idPrefix: "daily-check-", kind: "commitment" },
  /** Overall review (20 Oct 2026): an action agreed at the bed meeting, in its owner's Needs you
   *  until the owner or the chair marks it done (`COMPLETE_BED_MEETING_ACTION`). Amber, overdue
   *  included: shown, never escalated. Remainder names the action (`meetingActionInboxId`). */
  bed_meeting_action: { idPrefix: BED_MEETING_ACTION_INBOX_PREFIX, kind: "fact" },
  /** Audit M2, D-210 (Josh, 14 Nov 2026): a Pull now no asked ward answered by its answer time (the
   *  signed 15 minute rule). Act now, from `overduePullNowInboxItems` (`ward-act-now-items.ts`).
   *  Leaves when a ward answers, the bed is pulled or the alert is stood down. Remainder is the
   *  movement id. */
  pull_now_overdue: { idPrefix: "pull-now-overdue-", kind: "fact" },
  /** K9 (Josh, 5 Dec 2026): a ward's yes to Ask wards is a movement-level answer (stage
   *  accepted_awaiting_bed). Act now for the coordinator until the bed is pulled, from
   *  `bedAgreedPullInboxItems` (`ward-act-now-items.ts`). Never a second row for a referral already
   *  listed as "Accepted, bed not pulled". Remainder is the movement id. */
  bed_agreed_pull: { idPrefix: "bed-agreed-pull-", kind: "fact" },
  /** R-HOME-10, clinical sitting 26 Dec 2026 Q18: a direct request not answered by the answer target, act
   *  now, from `silentWardReminderInboxItems`. The ward's to answer, then the coordinator's at 4 h. Remainder is
   *  the referral id. Leaves when the silent place answers or the referral is withdrawn. */
  silent_ward_reminder: { idPrefix: "silent-ward-reminder-", kind: "fact" },
  /** R-HOME-10: the 24 hour leave bed prompt, from `leaveBedReminderInboxItems`. Amber. Remainder is
   *  the leave bed id. Leaves when the bed is opened (the leave ends). */
  leave_bed_reminder: { idPrefix: "leave-bed-reminder-", kind: "fact" },
  /** Clinical sitting 26 Dec 2026, Q19: the three gaps nobody was told about, from `stuckRowItems`
   *  (`ward-stuck-rows.ts`). Amber, never a phone alert. Each remainder is a movement id. */
  no_ward_asked: { idPrefix: "no-ward-asked-", kind: "fact" },
  no_crew_accepted: { idPrefix: "no-crew-accepted-", kind: "fact" },
  no_arrival_time: { idPrefix: "no-arrival-time-", kind: "fact" },
  /** No treatment order was made while a bed is pulled, from `stuckRowItems`. Amber, coordinator's. Leaves
   *  when "Going ahead as voluntary" is recorded or the bed is released. Remainder is the movement id. */
  no_order_bed_held: { idPrefix: "no-order-bed-held-", kind: "fact" },
  /** REG-31, BL-31 and PJ-13 (26 Dec 2026): the nurse in charge's own amber rows, from
   *  `ward-nurse-in-charge-rows.ts`. The first two name a ward (a unit id), the third a movement. */
  morning_numbers_late: { idPrefix: "morning-numbers-late-", kind: "fact" },
  discharge_date_prompt: { idPrefix: "discharge-date-prompt-", kind: "fact" },
  arrived_not_checked_in: { idPrefix: "arrived-not-checked-in-", kind: "fact" },
  /** R2-3-8 (26 Dec 2026): the review day set on a home service return has ended, from
   *  `homeReturnReviewInboxItems`. Amber, coordinator only. Remainder is the stay's id. Leaves when an
   *  answer or a new review day is recorded, or the stay ends. */
  home_return_review: { idPrefix: "home-return-review-", kind: "fact" },
} as const satisfies Record<string, { readonly idPrefix: string; readonly kind: InboxItemKind }>;

/** D-333 item 1: the one network row counting people who fit a ward that only lacks a free bed. */
export const ALL_WARDS_FULL_INBOX_ID = `${INBOX_CATEGORIES.no_eligible_bed.idPrefix}all-wards-full`;

/**
 * What kind of row an InboxItem.id names, or undefined if nothing in INBOX_CATEGORIES claims it.
 */
export function inboxItemKindOf(inboxItemId: string): InboxItemKind | undefined {
  const category = Object.values(INBOX_CATEGORIES).find((entry) => inboxItemId.startsWith(entry.idPrefix));
  return category?.kind;
}

/**
 * Categories whose rows are review-level (amber) rather than act-now (red). Every other category,
 * including one added later and not listed here, is treated as act-now, so the snooze cap fails
 * safe. `buildActionInbox` and `decisionTargetInboxItems` must agree with this list (pinned in
 * `tests/ward-inbox-snooze.test.ts`).
 */
const INBOX_REVIEW_CATEGORIES: readonly (keyof typeof INBOX_CATEGORIES)[] = [
  // Clinical sitting 26 Dec 2026, Q9: amber at the soon warning, act now at the urgent one.
  "form_ending_soon",
  "earlier_form_ending_soon",
  "transport_awaiting_departure",
  "transport_booking_estimate_passed",
  "target_pending_referral_decision",
  "target_pending_transfer_acceptance",
  "target_pending_transport_booked",
  // Carer, PSP and MHAS notification tasks (9 Oct 2026) are advisory, amber rows.
  "support_notification_arrival",
  "support_notification_discharge",
  // Stream D: an overdue planned arrival is an amber row, so it snoozes like other review rows.
  "planned_arrival_overdue",
  // Audit F-19: a duplicate bed request is something to check, not act on now.
  "duplicate_bed_request",
  // M11: a bed held for someone in a bed elsewhere is to check and release, not an emergency.
  "bed_held_elsewhere",
  // Overall review (20 Oct 2026): a bed meeting action is a task; overdue is shown, not escalated.
  "bed_meeting_action",
  // R-HOME-10: timed reminders are to chase or consider, not act-now rows; the signed times are unchanged.
  // "No reply" stays amber: the 26 Dec 2026 sitting named its owner and timing (D-548), not its colour.
  "silent_ward_reminder",
  "leave_bed_reminder",
  // Clinical sitting 26 Dec 2026, Q15 and Q16: a wait alone is never red. An accepted person whose bed
  // is not pulled is neutral. "No eligible bed" stays red (D-333). D-562 item 3: "Multiple destinations
  // declined" is amber with no phone alert, and stays in Act now, so it is not listed here.
  "bed_agreed_pull",
  // Clinical sitting 26 Dec 2026, Q19.
  "no_ward_asked",
  "no_crew_accepted",
  "no_arrival_time",
  "no_order_bed_held",
  // REG-31, BL-31 and PJ-13: the nurse in charge's own rows are amber.
  "morning_numbers_late",
  "discharge_date_prompt",
  "arrived_not_checked_in",
  // R2-3-8: a passed review day is a return to follow up, not an emergency.
  "home_return_review",
];

/**
 * H-36 (5 Dec 2026): the two timed reminders that chase a ward that has not answered, or a bed left
 * open. They are review level, so they get a shorter snooze cap: at most the end of the shift. The
 * row that stopped being red on 26 Dec 2026 (Q16) and the new stuck rows (Q19) keep that cap.
 */
export function inboxItemSnoozeCapsAtShiftEnd(inboxItemId: string): boolean {
  return (
    [
      "silent_ward_reminder",
      "leave_bed_reminder",
      "bed_agreed_pull",
      "no_ward_asked",
      "no_crew_accepted",
      "no_arrival_time",
      "no_order_bed_held",
      "morning_numbers_late",
      "arrived_not_checked_in",
    ] as const
  ).some((key) => inboxItemId.startsWith(INBOX_CATEGORIES[key].idPrefix));
}

/** Whether a row is act-now (red), read from its id alone so the reducer can enforce the snooze cap. */
export function inboxItemIsActNow(inboxItemId: string): boolean {
  // D-333 item 1: the one "All wards full" network row is a capacity wait, not an act-now alert,
  // though it shares the no-eligible-bed prefix whose per-person rows stay act-now.
  if (inboxItemId === ALL_WARDS_FULL_INBOX_ID) return false;
  return !INBOX_REVIEW_CATEGORIES.some((key) => inboxItemId.startsWith(INBOX_CATEGORIES[key].idPrefix));
}

/**
 * Whether an id names a real inbox row: a known category prefix and an existing movement after
 * it, or for a discharge notification row an existing stay (its remainder is an admission id).
 * Used by the ownership and snooze events; the same test `ACKNOWLEDGE_INBOX_ITEM` applies.
 */
export function inboxRowExists(state: WardFlowState, inboxItemId: string): boolean {
  // D-333 item 1: the network row names no movement. It exists while any open journey has no ward
  // accepted, the only time the inbox can show it. The per-person rows of the same category accept
  // any movement id, so this is no looser than they are.
  if (inboxItemId === ALL_WARDS_FULL_INBOX_ID) {
    return state.movements.some(
      (movement: Movement) =>
        !movement.closure && movement.stage !== "arrived" && movement.acceptedUnitId === undefined,
    );
  }
  const dischargePrefix = INBOX_CATEGORIES.support_notification_discharge.idPrefix;
  if (inboxItemId.startsWith(dischargePrefix)) {
    const admissionId = inboxItemId.slice(dischargePrefix.length);
    return state.admissions.some((admission) => admission.id === admissionId);
  }
  // Match absentOnOrder: only a live stay on an order, or with no status recorded, can produce an
  // absence row. D-332 item 2: fail-safe, so only a recorded Voluntary is left out.
  const absencePrefix = INBOX_CATEGORIES.absent_without_leave.idPrefix;
  if (inboxItemId.startsWith(absencePrefix)) {
    const admissionId = inboxItemId.slice(absencePrefix.length);
    const admission = state.admissions.find((stay) => stay.id === admissionId);
    if (!admission || admission.state === "departed" || !awayStayCountsAsOnOrder(admission, state)) return false;
    return state.leaveBeds.some((bed) => bed.admissionId === admissionId && Boolean(bed.absentWithoutLeave));
  }
  // Item 3 (30 Nov 2026 rulings): a return-passed row exists while its leave bed is held for a stay
  // the row applies to (`leaveReturnPassedApplies`).
  if (inboxItemId.startsWith(INBOX_CATEGORIES.leave_return_passed.idPrefix)) {
    return leaveReturnPassedBed(state, inboxItemId) !== undefined;
  }
  // Audit F-19: a duplicate row names a person, and exists while they still have two active requests.
  const duplicatePrefix = INBOX_CATEGORIES.duplicate_bed_request.idPrefix;
  if (inboxItemId.startsWith(duplicatePrefix)) {
    return duplicateBedRequestSince(state, inboxItemId.slice(duplicatePrefix.length)) !== undefined;
  }
  // M11: a held-bed row names a referral, and exists while its bed is held for someone in a bed elsewhere.
  const heldElsewherePrefix = INBOX_CATEGORIES.bed_held_elsewhere.idPrefix;
  if (inboxItemId.startsWith(heldElsewherePrefix)) {
    return heldBedElsewhereOf(state, inboxItemId.slice(heldElsewherePrefix.length)) !== undefined;
  }
  // Overall review (20 Oct 2026): a bed meeting action row exists while that action is still open.
  if (inboxItemId.startsWith(INBOX_CATEGORIES.bed_meeting_action.idPrefix)) {
    return openMeetingActionOfRow(state, inboxItemId) !== undefined;
  }
  // R-HOME-10: a timed reminder row exists while its record is still past the signed time.
  if (inboxItemId.startsWith(INBOX_CATEGORIES.silent_ward_reminder.idPrefix)) {
    return silentReminderAskedAt(state, inboxItemId) !== undefined;
  }
  if (inboxItemId.startsWith(INBOX_CATEGORIES.leave_bed_reminder.idPrefix)) {
    return leaveBedOfReminderRow(state, inboxItemId) !== undefined;
  }
  // REG-31 and BL-31: a ward reminder names a ward.
  if (wardReminderUnitId(inboxItemId) !== undefined) {
    return state.units.some((unit) => unit.id === wardReminderUnitId(inboxItemId));
  }
  if (inboxItemId.startsWith(INBOX_CATEGORIES.home_return_review.idPrefix)) {
    return homeReturnReviewAt(state, inboxItemId) !== undefined;
  }
  // Stream D: a planned arrival row names its booking, not a movement.
  if (plannedRowBooking(state, inboxItemId) !== undefined) return true;
  // D-562 item 2: a referral every ward declined, with no bed journey, is named by its referral id.
  const unaskedPrefix = INBOX_CATEGORIES.no_ward_asked.idPrefix;
  if (inboxItemId.startsWith(unaskedPrefix)) {
    const referralId = inboxItemId.slice(unaskedPrefix.length);
    if ((state.referrals ?? []).some((referral) => referral.id === referralId)) return true;
  }
  return inboxRowMovementId(state.movements, inboxItemId) !== undefined;
}

/** The ward a morning numbers or discharge date row names. Undefined for every other row. */
export function wardReminderUnitId(inboxItemId: string): string | undefined {
  const prefix = [INBOX_CATEGORIES.morning_numbers_late.idPrefix, INBOX_CATEGORIES.discharge_date_prompt.idPrefix].find(
    (candidate) => inboxItemId.startsWith(candidate),
  );
  return prefix === undefined ? undefined : inboxItemId.slice(prefix.length);
}

/** When the silent place a reminder row id names was asked, while the reply is still owed. */
function silentReminderAskedAt(state: WardFlowState, inboxItemId: string): Instant | undefined {
  const referralId = inboxItemId.slice(INBOX_CATEGORIES.silent_ward_reminder.idPrefix.length);
  const referral = (state.referrals ?? []).find((candidate) => candidate.id === referralId);
  return referral ? silentWardAskedAt(referral, state.configuration, state.units) : undefined;
}

/** The leave bed a return-passed row names (by its stay), while the row applies (item 3, 30 Nov 2026 rulings). */
function leaveReturnPassedBed(state: WardFlowState, inboxItemId: string) {
  const admissionId = inboxItemId.slice(INBOX_CATEGORIES.leave_return_passed.idPrefix.length);
  const admission = state.admissions.find((stay) => stay.id === admissionId);
  const bed = state.leaveBeds.find((candidate) => candidate.admissionId === admissionId);
  return bed && leaveReturnPassedApplies(bed, admission, state) ? bed : undefined;
}

/** The leave bed a reminder row id names, while it is held and not an absence. */
function leaveBedOfReminderRow(state: WardFlowState, inboxItemId: string) {
  const leaveBedId = inboxItemId.slice(INBOX_CATEGORIES.leave_bed_reminder.idPrefix.length);
  return state.leaveBeds.find((bed) => bed.id === leaveBedId && bed.absentWithoutLeave === undefined);
}

/** The review day a home service return row names, while its stay is current and a day is set. */
function homeReturnReviewAt(state: WardFlowState, inboxItemId: string): Instant | undefined {
  const admissionId = inboxItemId.slice(INBOX_CATEGORIES.home_return_review.idPrefix.length);
  const current = state.admissions.some((stay) => stay.id === admissionId && stay.state !== "departed");
  return current ? homeServiceReturnOf(state.homeServiceReturns, admissionId)?.nextReviewAt : undefined;
}

/** The open bed meeting action a row id names, when its record exists and the action is not done. */
function openMeetingActionOfRow(state: WardFlowState, inboxItemId: string): BedMeetingAction | undefined {
  const named = meetingActionOfInboxId(inboxItemId);
  if (!named) return undefined;
  const { subject, kind } = named;
  const record =
    subject.kind === "movement"
      ? state.movements.find((movement) => movement.id === subject.id)
      : state.admissions.find((admission) => admission.id === subject.id);
  return openMeetingAction(record?.meetingActions, kind);
}

/** The booking a planned-arrival row id names (stream D), when that booking exists. */
function plannedRowBooking(state: WardFlowState, inboxItemId: string) {
  const plannedPrefix = INBOX_CATEGORIES.planned_arrival_overdue.idPrefix;
  if (!inboxItemId.startsWith(plannedPrefix)) return undefined;
  const plannedAdmissionId = inboxItemId.slice(plannedPrefix.length);
  return (state.plannedAdmissions ?? []).find((planned) => planned.id === plannedAdmissionId);
}

/** The movement an inbox row id names (longest matching category prefix), when that movement exists. */
export function inboxRowMovementId(movements: readonly Movement[], inboxItemId: string): string | undefined {
  const category = Object.values(INBOX_CATEGORIES)
    .filter((entry) => inboxItemId.startsWith(entry.idPrefix))
    .sort((a, b) => b.idPrefix.length - a.idPrefix.length)[0];
  if (!category) return undefined;
  const movementId = inboxItemId.slice(category.idPrefix.length);
  return movements.some((movement) => movement.id === movementId) ? movementId : undefined;
}

function lastPulledAt(movement: Movement): Instant | undefined {
  let pulledAt: Instant | undefined;
  for (const change of movement.stageChanges) {
    if (change.to === "pulled") pulledAt = change.at;
  }
  return pulledAt;
}

/**
 * L17-7: when the "Accepted destination no longer suitable" row began, from recorded times only: the
 * later of the acceptance and the last change into the movement's current legal status (both must
 * hold for the row to exist). Absent when the acceptance carries no recorded time, so it is never a guess.
 */
export function unlawfulDestinationSince(movement: Movement): Instant | undefined {
  if (movement.acceptedAt === undefined) return undefined;
  const changedAt = movement.statusChanges.filter((change) => change.to === movement.legalStatus).at(-1)?.at;
  return changedAt === undefined ? movement.acceptedAt : Math.max(movement.acceptedAt, changedAt);
}

/**
 * When the current occurrence of a row began, read from the movement alone (stream A, 9 Oct 2026).
 * Row ids are category plus movement, so a condition that ends and starts again on one movement
 * reuses the id; snoozes and ownership written before this instant belong to the earlier
 * occurrence. Undefined for a category with no recorded start (its entries then always apply).
 * `buildActionInbox` and `decisionTargetInboxItems` set `InboxItem.since` to the same instant
 * (pinned in `tests/ward-inbox-snooze.test.ts`).
 */
export function inboxOccurrenceSince(movement: Movement, inboxItemId: string): Instant | undefined {
  const startsWith = (key: keyof typeof INBOX_CATEGORIES) => inboxItemId.startsWith(INBOX_CATEGORIES[key].idPrefix);
  if (startsWith("legal_timing_breached")) return currentLegalDueAt(movement);
  if (startsWith("bed_pull_expired")) return movement.pullExpiresAt;
  if (startsWith("transport_awaiting_departure") || startsWith("no_arrival_time"))
    return movement.transport?.acceptedAt;
  if (startsWith("no_crew_accepted")) return movement.transport?.bookedAt;
  if (startsWith("no_order_bed_held")) return movement.examination?.at;
  if (startsWith("arrived_not_checked_in")) return movement.transport?.arrivedAt;
  // D-221: the Past ETA and Late arrival rows start from the expected time (ward ETA, else booking).
  if (startsWith("transport_booking_estimate_passed")) return expectedArrival(movement)?.at;
  if (startsWith("arrival_late")) {
    const expected = expectedArrival(movement);
    return expected === undefined ? undefined : expected.at + ARRIVAL_LATE_GRACE_MINUTES;
  }
  if (startsWith("transport_diverted")) return movement.transport?.diversion?.at;
  // L17-7: the later of the acceptance and the last change into the current legal status.
  if (startsWith("destination_unlawful")) return unlawfulDestinationSince(movement);
  // L17-7: the refusal that took the declines to the cap. No-eligible-bed rows have no recorded start
  // (the network's capacity, not the movement, decides when a person stopped fitting), so they stay without one.
  if (startsWith("destinations_declined")) return declinedByManySince(movement);
  if (startsWith("target_referral_decision") || startsWith("target_pending_referral_decision")) {
    return movement.referralDecisionOpenedAt ?? movement.referredAt;
  }
  if (startsWith("target_transfer_acceptance") || startsWith("target_pending_transfer_acceptance")) {
    return movement.acceptedAt;
  }
  if (startsWith("target_transport_booked") || startsWith("target_pending_transport_booked")) {
    return lastPulledAt(movement);
  }
  return undefined;
}

function inboxRowSince(
  state: WardFlowState,
  inboxItemId: string,
  now: Instant,
  dayZeroMs?: number,
): Instant | undefined {
  // A planned arrival row's occurrence starts at its expected arrival, so moving the booking starts
  // a new one and an earlier snooze or owner no longer applies.
  const planned = plannedRowBooking(state, inboxItemId);
  if (planned) return plannedArrivalDueAt(planned) ?? undefined;
  // Audit A3-1: an absence row's occurrence starts when the absence was recorded.
  const absencePrefix = INBOX_CATEGORIES.absent_without_leave.idPrefix;
  if (inboxItemId.startsWith(absencePrefix)) {
    const admissionId = inboxItemId.slice(absencePrefix.length);
    return state.leaveBeds.find((bed) => bed.admissionId === admissionId)?.absentWithoutLeave?.since;
  }
  // Item 3: a return-passed row's occurrence starts at the typed return time, so a new typed time
  // starts a new occurrence and an earlier snooze or owner no longer applies.
  if (inboxItemId.startsWith(INBOX_CATEGORIES.leave_return_passed.idPrefix)) {
    return leaveReturnPassedBed(state, inboxItemId)?.expectedReturn;
  }
  // Audit F-19: a duplicate row's occurrence starts when the second active request was raised.
  const duplicatePrefix = INBOX_CATEGORIES.duplicate_bed_request.idPrefix;
  if (inboxItemId.startsWith(duplicatePrefix)) {
    return duplicateBedRequestSince(state, inboxItemId.slice(duplicatePrefix.length));
  }
  // M11: a held-bed row's occurrence starts when the hold and the stay elsewhere were both true.
  const heldElsewherePrefix = INBOX_CATEGORIES.bed_held_elsewhere.idPrefix;
  if (inboxItemId.startsWith(heldElsewherePrefix)) {
    return heldBedElsewhereOf(state, inboxItemId.slice(heldElsewherePrefix.length))?.since;
  }
  // R-HOME-10: a reminder's occurrence starts when it reached its signed time.
  if (inboxItemId.startsWith(INBOX_CATEGORIES.silent_ward_reminder.idPrefix)) {
    const referralId = inboxItemId.slice(INBOX_CATEGORIES.silent_ward_reminder.idPrefix.length);
    const referral = state.referrals.find((candidate) => candidate.id === referralId);
    const anchor = dayZeroMs === undefined ? undefined : new Date(dayZeroMs);
    const dayZero = anchor && Number.isFinite(anchor.getTime()) ? anchor : undefined;
    return referral
      ? silentWardReminderWait(referral, now, state.configuration, state.units, dayZero)?.dueAt
      : undefined;
  }
  if (inboxItemId.startsWith(INBOX_CATEGORIES.leave_bed_reminder.idPrefix)) {
    const leaveBed = leaveBedOfReminderRow(state, inboxItemId);
    return leaveBed ? leaveBedReminderAt(leaveBed) : undefined;
  }
  // REG-31 and BL-31: a ward reminder's occurrence starts at its due time, so a new day is a new row.
  const wardId = wardReminderUnitId(inboxItemId);
  if (wardId !== undefined) {
    return inboxItemId.startsWith(INBOX_CATEGORIES.morning_numbers_late.idPrefix)
      ? morningNumbersLateSince(state, wardId, now)
      : dischargeDatePromptSince(state.admissions, wardId, now)?.since;
  }
  // R2-3-8: a review day row's occurrence starts when that day ended, so a new day starts a new one.
  if (inboxItemId.startsWith(INBOX_CATEGORIES.home_return_review.idPrefix)) {
    const reviewAt = homeReturnReviewAt(state, inboxItemId);
    return reviewAt === undefined ? undefined : reviewDayEndsAt(reviewAt);
  }
  // A bed meeting action row's occurrence starts when the meeting recorded that action.
  if (inboxItemId.startsWith(INBOX_CATEGORIES.bed_meeting_action.idPrefix)) {
    return openMeetingActionOfRow(state, inboxItemId)?.recordedAt;
  }
  // Audit M2: an overdue Pull now row's occurrence starts at its latest Pull now's answer time, so a
  // fresh Pull now for the same person starts a new one and an earlier snooze no longer applies.
  const pullNowPrefix = INBOX_CATEGORIES.pull_now_overdue.idPrefix;
  if (inboxItemId.startsWith(pullNowPrefix)) {
    const movementId = inboxItemId.slice(pullNowPrefix.length);
    return (state.broadcastAlerts ?? [])
      .filter((alert) => alert.kind === "pull_now" && alert.movementId === movementId)
      .at(-1)?.answerBy;
  }
  const movementId = inboxRowMovementId(state.movements, inboxItemId);
  const movement = state.movements.find((candidate) => candidate.id === movementId);
  return movement ? inboxOccurrenceSince(movement, inboxItemId) : undefined;
}

/**
 * Handles inbox and notices events:
 * - MARK_NOTICE_READ
 * - ACKNOWLEDGE_INBOX_ITEM
 * - COMPLETE_INBOX_ITEM
 * - REOPEN_INBOX_ITEM
 * - TAKE_INBOX_ITEM_OWNERSHIP, SNOOZE_INBOX_ITEM, UNSNOOZE_INBOX_ITEM (stream A, 9 Oct 2026)
 * - RELEASE_INBOX_ITEM_OWNERSHIP (P019, 27 Oct 2026)
 */
export function reduceInboxEvent(
  state: WardFlowState,
  event: WardFlowEvent,
  decision: AuditDecision,
  reject: RejectFn,
): WardFlowState | null {
  switch (event.type) {
    case "MARK_NOTICE_READ": {
      const notice = findNotice(state, event.noticeId);
      if (!notice) return reject(state, event, `no notice found for id ${event.noticeId}`);
      if (notice.to.role !== event.role || notice.to.placeId !== event.actingPlaceId) {
        return reject(
          state,
          event,
          `MARK_NOTICE_READ role/actingPlaceId (${event.role}/${event.actingPlaceId ?? "none"}) must match notice ${event.noticeId}'s own addressee (${notice.to.role}/${notice.to.placeId ?? "none"})`,
        );
      }
      if (notice.readAt !== undefined) {
        return reject(state, event, `notice ${event.noticeId} is already marked read`);
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const updated: Notice = { ...notice, readAt: event.now, readBy: event.role };
      return {
        ...state,
        notices: state.notices.map((candidate: Notice) => (candidate.id === notice.id ? updated : candidate)),
      };
    }

    case "ACKNOWLEDGE_INBOX_ITEM": {
      // A missing or non-text id is refused like a blank one, never thrown (performance audit WF-50).
      const inboxItemId = typeof event.inboxItemId === "string" ? event.inboxItemId.trim() : "";
      if (inboxItemId.length === 0) {
        return reject(state, event, "ACKNOWLEDGE_INBOX_ITEM inboxItemId must name a row — a blank names nothing");
      }
      const inboxCategory = Object.values(INBOX_CATEGORIES).find((entry) => inboxItemId.startsWith(entry.idPrefix));
      const inboxMovementId = inboxCategory ? inboxItemId.slice(inboxCategory.idPrefix.length) : undefined;
      // Absence and discharge rows name stays; planned-arrival rows name bookings; duplicate bed
      // request rows name a person (audit F-19). Keep these category-specific checks so a movement
      // id cannot impersonate a booking.
      const namesRecord =
        inboxItemId === ALL_WARDS_FULL_INBOX_ID ||
        inboxCategory === INBOX_CATEGORIES.absent_without_leave ||
        inboxCategory === INBOX_CATEGORIES.leave_return_passed ||
        inboxCategory === INBOX_CATEGORIES.duplicate_bed_request ||
        inboxCategory === INBOX_CATEGORIES.bed_held_elsewhere ||
        inboxCategory === INBOX_CATEGORIES.bed_meeting_action ||
        inboxCategory === INBOX_CATEGORIES.silent_ward_reminder ||
        inboxCategory === INBOX_CATEGORIES.leave_bed_reminder ||
        inboxCategory === INBOX_CATEGORIES.home_return_review
          ? inboxRowExists(state, inboxItemId)
          : inboxCategory === INBOX_CATEGORIES.support_notification_discharge
            ? state.admissions.some((admission) => admission.id === inboxMovementId)
            : inboxCategory === INBOX_CATEGORIES.planned_arrival_overdue
              ? (state.plannedAdmissions ?? []).some((planned) => planned.id === inboxMovementId)
              : state.movements.some((movement: Movement) => movement.id === inboxMovementId);
      if (!inboxCategory || !namesRecord) {
        return reject(
          state,
          event,
          `ACKNOWLEDGE_INBOX_ITEM inboxItemId ${inboxItemId} does not name a real inbox row — its prefix must be one of INBOX_CATEGORIES and its remainder an existing record for that category`,
        );
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const acknowledgement: InboxAcknowledgement = { at: event.now, by: WARD_FLOW_ROLE_LABELS[event.role] };
      const existing = state.inboxAcknowledgements[inboxItemId] ?? [];
      // B7: idempotent per role within the row's current occurrence. `by` is a role, never a person,
      // so a repeat by the same role (a double click, a retried save) adds nothing a reader can tell
      // apart; the first entry wins, as RECORD_ARRIVED_IN_DEPARTMENT keeps its first recording. Any
      // earlier entry by that role counts, not only the latest, so A, B, A still reads as two roles.
      // Entries from before `inboxRowSince` belong to an earlier occurrence of a reused row id, so a
      // new occurrence can be acknowledged again. Stored labels are read through
      // `roleOfRecordedLabel` (Q66). Accepted, not refused: the role's acknowledgement is on record,
      // and a refusal would tell the drawer (and a held sign-out, D-125) that it failed.
      const since = inboxRowSince(state, inboxItemId, event.now, event.dayZeroMs);
      const alreadyByRole = existing.some(
        (entry) => roleOfRecordedLabel(entry.by) === event.role && (since === undefined || entry.at >= since),
      );
      if (alreadyByRole) {
        return state;
      }
      return {
        ...state,
        inboxAcknowledgements: { ...state.inboxAcknowledgements, [inboxItemId]: [...existing, acknowledgement] },
      };
    }

    case "COMPLETE_INBOX_ITEM": {
      const inboxItemId = typeof event.inboxItemId === "string" ? event.inboxItemId.trim() : "";
      if (inboxItemId.length === 0) {
        return reject(state, event, "COMPLETE_INBOX_ITEM inboxItemId must name a row — a blank names nothing");
      }
      const kind = inboxItemKindOf(inboxItemId);
      if (kind !== "commitment") {
        return reject(
          state,
          event,
          kind === "fact"
            ? `inbox row ${inboxItemId} states a live fact, not a commitment — a fact leaves this list when it stops being true, never because it was ticked off`
            : `inbox row ${inboxItemId} is not a classified inbox category, so it cannot be ticked off`,
        );
      }
      // The daily check names one day, never anything else.
      if (
        inboxItemId.startsWith(INBOX_CATEGORIES.daily_check.idPrefix) &&
        !/^day-(?:0|-?[1-9]\d*)$/.test(inboxItemId.slice(INBOX_CATEGORIES.daily_check.idPrefix.length))
      ) {
        return reject(state, event, `inbox row ${inboxItemId} does not name a day for the daily check`);
      }
      const history = state.inboxCompletions[inboxItemId];
      if (inboxItemCompletionState(history) === "complete") {
        return reject(state, event, `inbox row ${inboxItemId} is already complete`);
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const entry: InboxCompletionEntry = { at: event.now, by: WARD_FLOW_ROLE_LABELS[event.role], kind: "completed" };
      return {
        ...state,
        inboxCompletions: { ...state.inboxCompletions, [inboxItemId]: [...(history ?? []), entry] },
      };
    }

    case "REOPEN_INBOX_ITEM": {
      const inboxItemId = typeof event.inboxItemId === "string" ? event.inboxItemId.trim() : "";
      if (inboxItemId.length === 0) {
        return reject(state, event, "REOPEN_INBOX_ITEM inboxItemId must name a row — a blank names nothing");
      }
      const history = state.inboxCompletions[inboxItemId];
      if (inboxItemCompletionState(history) !== "complete") {
        return reject(state, event, `inbox row ${inboxItemId} is not complete, so there is nothing to reopen`);
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const entry: InboxCompletionEntry = { at: event.now, by: WARD_FLOW_ROLE_LABELS[event.role], kind: "reopened" };
      return {
        ...state,
        inboxCompletions: { ...state.inboxCompletions, [inboxItemId]: [...(history ?? []), entry] },
      };
    }

    case "TAKE_INBOX_ITEM_OWNERSHIP": {
      const inboxItemId = typeof event.inboxItemId === "string" ? event.inboxItemId.trim() : "";
      if (!inboxRowExists(state, inboxItemId)) {
        return reject(
          state,
          event,
          `TAKE_INBOX_ITEM_OWNERSHIP inboxItemId ${inboxItemId} does not name a real inbox row`,
        );
      }
      const by = WARD_FLOW_ROLE_LABELS[event.role];
      const history = state.inboxOwnership[inboxItemId] ?? [];
      if (currentInboxOwner(history, inboxRowSince(state, inboxItemId, event.now, event.dayZeroMs))?.by === by) {
        return reject(state, event, `inbox row ${inboxItemId} is already owned by ${by}`);
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const entry: InboxOwnershipEntry = { at: event.now, by };
      return { ...state, inboxOwnership: { ...state.inboxOwnership, [inboxItemId]: [...history, entry] } };
    }

    case "RELEASE_INBOX_ITEM_OWNERSHIP": {
      const inboxItemId = typeof event.inboxItemId === "string" ? event.inboxItemId.trim() : "";
      if (inboxItemId.length === 0) {
        return reject(state, event, "RELEASE_INBOX_ITEM_OWNERSHIP inboxItemId must name a row — a blank names nothing");
      }
      const by = WARD_FLOW_ROLE_LABELS[event.role];
      const history = state.inboxOwnership[inboxItemId] ?? [];
      if (currentInboxOwner(history, inboxRowSince(state, inboxItemId, event.now, event.dayZeroMs))?.by !== by) {
        return reject(state, event, `inbox row ${inboxItemId} is not owned by ${by}, so there is nothing to release`);
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const entry: InboxOwnershipEntry = { at: event.now, by, kind: "released" };
      return { ...state, inboxOwnership: { ...state.inboxOwnership, [inboxItemId]: [...history, entry] } };
    }

    case "SNOOZE_INBOX_ITEM": {
      const inboxItemId = typeof event.inboxItemId === "string" ? event.inboxItemId.trim() : "";
      if (!inboxRowExists(state, inboxItemId)) {
        return reject(state, event, `SNOOZE_INBOX_ITEM inboxItemId ${inboxItemId} does not name a real inbox row`);
      }
      if (!SNOOZE_REASON_IDS.includes(event.reason)) {
        return reject(state, event, "SNOOZE_INBOX_ITEM reason must be one of SNOOZE_REASON_IDS");
      }
      if (typeof event.until !== "number" || !Number.isFinite(event.until) || event.until <= event.now) {
        return reject(state, event, "SNOOZE_INBOX_ITEM until must be a time after now");
      }
      if (event.until - event.now > SNOOZE_MAX_MINUTES) {
        return reject(state, event, `SNOOZE_INBOX_ITEM until must be within ${SNOOZE_MAX_MINUTES} minutes`);
      }
      if (
        !snoozeAllowed(
          event.until,
          event.now,
          inboxItemIsActNow(inboxItemId),
          inboxItemSnoozeCapsAtShiftEnd(inboxItemId),
        )
      ) {
        return reject(
          state,
          event,
          inboxItemSnoozeCapsAtShiftEnd(inboxItemId)
            ? `inbox row ${inboxItemId} is a reminder: it can be snoozed to the end of the shift at most`
            : `inbox row ${inboxItemId} is act now: it can be acknowledged but not snoozed past the act-now snooze cap`,
        );
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const entry: InboxSnoozeEntry = {
        at: event.now,
        by: WARD_FLOW_ROLE_LABELS[event.role],
        kind: "snoozed",
        until: event.until,
        reason: event.reason,
      };
      const history = state.inboxSnoozes[inboxItemId] ?? [];
      return { ...state, inboxSnoozes: { ...state.inboxSnoozes, [inboxItemId]: [...history, entry] } };
    }

    case "UNSNOOZE_INBOX_ITEM": {
      const inboxItemId = typeof event.inboxItemId === "string" ? event.inboxItemId.trim() : "";
      if (inboxItemId.length === 0) {
        return reject(state, event, "UNSNOOZE_INBOX_ITEM inboxItemId must name a row — a blank names nothing");
      }
      const history = state.inboxSnoozes[inboxItemId];
      if (
        !history ||
        !activeSnooze(history, event.now, inboxRowSince(state, inboxItemId, event.now, event.dayZeroMs))
      ) {
        return reject(state, event, `inbox row ${inboxItemId} is not snoozed, so there is nothing to return`);
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const entry: InboxSnoozeEntry = { at: event.now, by: WARD_FLOW_ROLE_LABELS[event.role], kind: "returned" };
      return { ...state, inboxSnoozes: { ...state.inboxSnoozes, [inboxItemId]: [...history, entry] } };
    }

    default:
      return null;
  }
}
