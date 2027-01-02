/**
 * ACT-NOW ITEMS AND TASKS — the one definition of "a row on the coordinator's active list".
 *
 * Pure: no React, no browser API. The open-tab notifier (`shell/ward-act-now-notifier.tsx`) and the
 * shared backend's phone push (`backend/ward-flow/engine.ts`) both read this, so a phone is never
 * told about a different set of alerts than the screen shows. Snoozed rows are off the active
 * list; one that returns after its snooze counts as new.
 *
 * L1 (site review, 12 Oct 2026): the header's Tasks badge counted 11, Alerts "Now" 8 (it dropped
 * the arrival and discharge notification rows) and Home Exceptions counted snoozed rows and missed
 * the decision targets. Every one of those now reads `taskItems` / `activeTaskItems` from here, and
 * act now is the red subset of the same active list, so the figures cannot drift apart again.
 * `tests/ward-shared-figures.test.ts` pins that they agree on the seed.
 */
import { BedSingle, BellRing, CircleAlert, ClipboardList } from "lucide-react";

import { COORDINATOR_TO_PLACE } from "@/components/ward-management/ward-referrals";
import { ESCALATION_RECORDED_ONLY } from "@/components/ward-management/ward-change-reasons";
import { formatInstantWithDay, splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import {
  BED_MEETING_AGENDA_HREF,
  bedMeetingActionLabel,
  meetingActionInboxId,
  type BedMeetingAction,
  type BedMeetingSubject,
} from "@/components/ward-management/bed-meeting/bed-meeting-actions";
import { patientHref } from "@/components/ward-management/shell/ward-patient-href";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import type { WardChromeRole } from "@/components/ward-management/ward-chrome-role";
import { referralBoardHref } from "@/components/ward-management/ed/ed-bed-search-step";
import { encodeRecordAddress } from "@/components/ward-management/shell/ward-record-address";
import { absenceInboxItems, leaveReturnPassedInboxItems } from "@/components/ward-management/ward-absence-tasks";
import {
  homeReturnReviewsPassed,
  homeServiceReturnHref,
  reviewDayEndsAt,
  reviewDayText,
} from "@/components/ward-management/out-of-area/home-service-return";
import { originPlace } from "@/components/ward-management/origin-place";
import { siteByCode } from "@/components/ward-management/ward-sites";
import { isAlertLive } from "@/components/ward-management/alerts/global-alert-view";
import {
  alertAsksDesk,
  broadcastKind,
  deskHasAnswered,
  isPullNowOverdue,
} from "@/components/ward-management/alerts/ward-broadcast-model";
import { decisionTargetInboxItems } from "@/components/ward-management/ward-decision-targets";
import { duplicateBedRequests } from "@/components/ward-management/ward-duplicate-bed-requests";
import { heldBedsElsewhere } from "@/components/ward-management/ward-held-bed-elsewhere";
import {
  buildActionInbox,
  isOpen,
  type ActionInboxRecords,
  type InboxItem,
} from "@/components/ward-management/ward-derivations";
import type { WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import {
  leaveBedReminderAt,
  leaveBedReminderDue,
  silentWardReminderWait,
} from "@/components/ward-management/ward-timed-reminders";
import { SILENT_WARD_ANOTHER_WARD_SUGGESTION } from "@/components/ward-management/ward-operational-defaults";
import {
  ACCEPTED_NO_BED_TITLE,
  ACCEPTED_PULL_TITLE,
  NO_BED_READY_YET,
  acceptedReferralsAwaitingPull,
  movementHasNoBedReady,
} from "@/components/ward-management/referrals/accepted-awaiting-pull";
import { INBOX_CATEGORIES } from "@/components/ward-management/ward-inbox-reducer";
import { deskCanReadRow, withAlertOwners, type AlertDesk } from "@/components/ward-management/ward-alert-owners";
import { searchWait } from "@/components/ward-management/ward-stuck-facts";
import { stuckRowItems } from "@/components/ward-management/ward-stuck-rows";
import { partitionSnoozed } from "@/components/ward-management/ward-inbox-snooze";
import { leaveBedLabels } from "@/components/ward-management/leave/leave-tracker";
import { rememberLastCall } from "@/components/ward-management/ward-last-call";
import { admittedLegalExpiryPassed } from "@/components/ward-management/ward-legal-admitted";
import { legalEndInboxItems } from "@/components/ward-management/ward-legal-end-alerts";
import { RECORDED_END_TIME_PASSED } from "@/components/ward-management/ward-legal-end-time";
import { currentLegalDueAt } from "@/components/ward-management/ward-legal-form-progression";
import { formTimeAsTyped } from "@/components/ward-management/ward-legal-time-as-typed";
import { nurseInChargeItems } from "@/components/ward-management/ward-nurse-in-charge-rows";
import { noReplyPastSecondAsk } from "@/components/ward-management/referrals/referral-no-reply";

/**
 * What the task list reads. The records (admissions, patients, referrals, notifications, planned
 * admissions) are optional so a caller holding only the core state still gets the movement rows;
 * pass them to get the notification and planned-arrival rows too.
 */
export type TaskSource = Pick<WardFlowState, "movements" | "units" | "configuration" | "inboxSnoozes"> &
  Omit<ActionInboxRecords, "movements"> & {
    /** Audit A3-1: leave beds, for the act-now row when a person on an order is absent. */
    leaveBeds?: readonly WardFlowState["leaveBeds"][number][];
    /**
     * Audit M2: the broadcast alerts this desk is sent, for the act-now row when a Pull now goes
     * unanswered past its answer time. A desk's own copy names only its own wards and answers
     * (`scopeBroadcastAlerts`), so a ward desk's row is about its own unanswered ask.
     */
    broadcastAlerts?: readonly WardFlowState["broadcastAlerts"][number][];
    /** REG-31 and BL-31: the wards a ward desk runs, for its own reminders. Left out on every other desk. */
    ownWardIds?: readonly string[];
    morningRollupConfirmations?: WardFlowState["morningRollupConfirmations"];
    /** R2-3-8: the asks to home services, for the row when a review day has ended. Coordinator only. */
    homeServiceReturns?: WardFlowState["homeServiceReturns"];
  };

/**
 * Every task row at `now`, snoozed ones included: the inbox rows plus the decision targets.
 *
 * The header badge, the phone menu, the act-now notifier and Home each build this list, so the last
 * answer is shared until a record or the clock minute changes (`ward-last-call.ts`). Callers must
 * not change the returned list in place. They pass different optional records (the notifier leaves
 * out the warning-only ones), so four answers are kept: one per caller shape, not one shared slot
 * that each caller evicts in turn (production audit PERF-02).
 */
export const taskItems = rememberLastCall(
  deriveTaskItems,
  (source: TaskSource, now: Instant) => [
    source.movements,
    source.units,
    source.configuration,
    source.admissions,
    source.patients,
    source.referrals,
    source.supportNotifications,
    source.plannedAdmissions,
    source.leaveBeds,
    source.broadcastAlerts,
    source.homeServiceReturns,
    source.stuckHandoverMinutes,
    source.dayZero,
    source.ownWardIds,
    source.morningRollupConfirmations,
    now,
  ],
  4,
);

function deriveTaskItems(source: TaskSource, now: Instant): InboxItem[] {
  const open = source.movements.filter(isOpen);
  // SA-24 (Q18, one row per person): the accepted row says a person is waiting for their bed. Its
  // running countdown is not a second row, and once the pull is late the overdue row stands alone.
  const targets = decisionTargetInboxItems(open, now, source.configuration).filter(
    (item) => !item.id.startsWith(INBOX_CATEGORIES.target_pending_transfer_acceptance.idPrefix),
  );
  const latePulls = new Set(
    targets.flatMap((item) =>
      item.id.startsWith(INBOX_CATEGORIES.target_transfer_acceptance.idPrefix) ? [item.movementId] : [],
    ),
  );
  const rows = [
    // Audit A3-1: absent without leave on an order sits first; it is the most urgent row there is.
    ...absenceInboxItems(source, now),
    // Item 3 (30 Nov 2026 rulings): a typed leave return time passed for a person on an order.
    ...leaveReturnPassedInboxItems(source, now),
    ...buildActionInbox(open, now, source.units, {
      movements: source.movements,
      admissions: source.admissions,
      patients: source.patients,
      referrals: source.referrals,
      supportNotifications: source.supportNotifications,
      plannedAdmissions: source.plannedAdmissions,
      stuckHandoverMinutes: source.stuckHandoverMinutes,
      dayZero: source.dayZero,
    }),
    ...admittedLegalInboxItems(source, now),
    // Clinical sitting 26 Dec 2026, Q9 and Q10: a typed end time near, and a replaced form's own line.
    ...legalEndInboxItems(source, now),
    ...targets,
    ...overduePullNowInboxItems(source, now),
    ...bedAgreedPullInboxItems(source).filter((item) => !latePulls.has(item.movementId)),
    ...duplicateBedRequestInboxItems(source),
    ...heldBedElsewhereInboxItems(source),
    ...bedMeetingActionInboxItems(source, now),
    ...silentWardReminderInboxItems(source, now),
    ...leaveBedReminderInboxItems(source, now),
    // Clinical sitting 26 Dec 2026, Q19: no ward asked, no crew accepted, no arrival time.
    ...stuckRowItems(source, now),
    // REG-31, BL-31 and PJ-13: the nurse in charge of the ward's own rows.
    ...nurseInChargeItems(source, now),
    ...homeReturnReviewInboxItems(source, now),
  ];
  // Q18: one owner for each kind of alert, from one table, and one key for each person.
  return withAlertOwners(source, withPersonKeys(source, rows), now);
}

/** Names the person each row is about, by their patient record where one is linked. */
function withPersonKeys(source: TaskSource, rows: readonly InboxItem[]): InboxItem[] {
  const movements = new Map<string, WardFlowState["movements"][number]>(source.movements.map((row) => [row.id, row]));
  return rows.map((item) => {
    const movement = movements.get(item.movementId);
    // Through the one resolver, so a record a desk may not read never joins two rows (D-14).
    const patient = movement && resolveSubjectPatient(movement, source).patient;
    const personKey = item.personKey ?? item.personId ?? patient?.id ?? (item.movementId || undefined);
    return personKey === undefined ? item : { ...item, personKey };
  });
}

/** The ward's own owner words, so `inboxOwnerRoles` places an admitted person's row on the ward too. */
const ADMITTED_LEGAL_OWNER = "Nurse in charge";

/**
 * Audit M1 and D-210 (Josh, 14 Nov 2026), ruling 2: a person already admitted on a form whose typed
 * expiry still in force has passed raises the same act-now row as an open journey (`legal-` plus
 * the journey's id), so the coordinator's alerts count it. Needs the stays; without them, none.
 */
export function admittedLegalInboxItems(
  source: Pick<TaskSource, "movements" | "admissions" | "dayZero">,
  now: Instant,
): InboxItem[] {
  if (!source.admissions) return [];
  return admittedLegalExpiryPassed(source.movements, source.admissions, now).map((movement) => {
    const dueAt = currentLegalDueAt(movement)!;
    return {
      id: `${INBOX_CATEGORIES.legal_timing_breached.idPrefix}${movement.id}`,
      kind: INBOX_CATEGORIES.legal_timing_breached.kind,
      tone: "danger",
      icon: CircleAlert,
      title: RECORDED_END_TIME_PASSED,
      detail: `${movement.id} · admitted · ${formTimeAsTyped(movement.legalForm!, now, source.dayZero)}`,
      owner: ADMITTED_LEGAL_OWNER,
      movementId: movement.id,
      formWords: `Form ${movement.legalForm!.code}`,
      dueAt,
      since: dueAt,
    };
  });
}

/**
 * K9 (Josh, 5 Dec 2026, "Yes, add an Act now row"): a ward's yes to Ask wards is a movement-level
 * answer. One neutral row (clinical sitting 26 Dec 2026, Q16: never Act now, no phone alert) per open movement at "bed agreed" with no bed pulled, for the
 * coordinator, who pulls it (as Home's Flow card says). Not "past limit": there is no time on it. A
 * movement whose referral already has the "Accepted, bed not pulled" row (a pull that was undone)
 * gets no second row. It leaves when the bed is pulled, the journey closes or the ward is changed.
 */
export function bedAgreedPullInboxItems(
  source: Pick<TaskSource, "movements" | "units" | "referrals" | "admissions">,
): InboxItem[] {
  const records = {
    movements: source.movements,
    referrals: source.referrals ?? [],
    admissions: source.admissions ?? [],
  };
  const listedByReferral = new Set(
    acceptedReferralsAwaitingPull(source.referrals ?? [], source.units, source.movements).flatMap((entry) =>
      entry.movementId === undefined ? [] : [entry.movementId],
    ),
  );
  return source.movements
    .filter(
      (movement) =>
        !movement.closure && movement.stage === "accepted_awaiting_bed" && !listedByReferral.has(movement.id),
    )
    .map((movement) => {
      const ward = source.units.find((unit) => unit.id === movement.acceptedUnitId)?.name ?? "The ward";
      // D-809 (R2-7-16): a full ward's yes makes no Pull the bed job. The person is listed as waiting.
      const noBedReady = movementHasNoBedReady(movement, source.units, records);
      return {
        id: `${INBOX_CATEGORIES.bed_agreed_pull.idPrefix}${movement.id}`,
        kind: INBOX_CATEGORIES.bed_agreed_pull.kind,
        tone: "neutral" as const,
        icon: BedSingle,
        title: noBedReady ? ACCEPTED_NO_BED_TITLE : ACCEPTED_PULL_TITLE,
        detail: noBedReady ? `${ward} said yes. ${NO_BED_READY_YET}.` : `${ward} said yes. Pull the bed.`,
        owner: PULL_NOW_OWNER,
        movementId: movement.id,
        ...(noBedReady ? { note: NO_BED_READY_YET, noBedReady: true as const } : {}),
        ...(movement.acceptedAt === undefined
          ? searchWait(movement)
          : { waitClock: "since accepted", waitFrom: movement.acceptedAt }),
        since: movement.acceptedAt ?? movement.stageChanges.at(-1)?.at ?? movement.openedAt,
      };
    });
}

/** The bed coordinator's words for an overdue Pull now: `inboxOwnerRoles` places them on the coordinator. */
const PULL_NOW_OWNER = "Bed coordinator";

/**
 * AN OVERDUE PULL NOW IS ACT NOW (audit M2, D-210 (Josh, 14 Nov 2026)). A Pull now that no asked ward
 * has answered by its answer time (the signed 15 minute rule, `PULL_NOW_ANSWER_MINUTES`) turned the
 * banner red but reached no count. It is now one red row on the shared task list, so Home's Act now
 * figure, the bell, the Tasks dock, the phone menu, the Alerts Act now list and the act-now
 * notifications all count it from here. The test is the banner's own (`isAlertLive` and
 * `isPullNowOverdue`), so the banner and the counts cannot disagree. On a ward desk the alert is the
 * ward's own copy, so the row stands for that ward's unanswered ask. One row per person.
 */
export function overduePullNowInboxItems(
  source: Pick<TaskSource, "movements" | "units" | "broadcastAlerts">,
  now: Instant,
): InboxItem[] {
  const rows = new Map<string, InboxItem>();
  for (const alert of source.broadcastAlerts ?? []) {
    const answerBy = alert.answerBy;
    if (broadcastKind(alert) !== "pull_now" || alert.movementId === undefined || answerBy === undefined) continue;
    if (!isAlertLive(alert, source.movements, now) || !isPullNowOverdue(alert, now)) continue;
    const asked = (alert.targetUnitIds ?? []).map(
      (unitId) => source.units.find((unit) => unit.id === unitId)?.name ?? unitId,
    );
    const by = formatInstantWithDay(answerBy, now);
    const missed =
      asked.length === 1
        ? `${asked[0]} did not answer by ${by}.`
        : `None of the ${asked.length} wards answered by ${by}.`;
    rows.set(alert.movementId, {
      id: `${INBOX_CATEGORIES.pull_now_overdue.idPrefix}${alert.movementId}`,
      kind: INBOX_CATEGORIES.pull_now_overdue.kind,
      tone: "danger",
      icon: BellRing,
      title: "Pull now not answered",
      detail: `${missed} Chase the ward.`,
      owner: PULL_NOW_OWNER,
      movementId: alert.movementId,
      dueAt: answerBy,
      since: answerBy,
    });
  }
  return [...rows.values()];
}

/**
 * The ward desk's own act-now line for each Pull now that asked this ward and that it has not
 * answered by the answer time (audit M2, D-210 (Josh, 14 Nov 2026)), by the same rule as the rows above.
 */
export function overduePullNowActNowForWard(
  source: Pick<TaskSource, "movements" | "broadcastAlerts">,
  unit: TaskSource["units"][number],
  now: Instant,
): { key: string; title: string; detail: string; tone: "danger" }[] {
  const asksThisWard = (source.broadcastAlerts ?? []).filter(
    (alert) => alertAsksDesk(alert, { role: "ward", id: unit.id }) && !deskHasAnswered(alert, unit.id),
  );
  return overduePullNowInboxItems({ ...source, units: [unit], broadcastAlerts: asksThisWard }, now).map((row) => ({
    key: row.id,
    title: row.title,
    detail: `The coordinator asked for an answer by ${formatInstantWithDay(row.dueAt ?? now, now)}`,
    tone: "danger",
  }));
}

/**
 * One bed request's record, as the facade's `movementHref` writes it. Written here because the
 * facade imports this file (the same reason `ward-patient-href.ts` exists).
 */
function duplicateMovementHref(movementId: string): string {
  return `/bedchart/movements/${encodeURIComponent(encodeRecordAddress(movementId))}`;
}

/** The bed coordinator's own owner words: `inboxOwnerRoles` places them on the coordinator alone. */
const DUPLICATE_OWNER = "Bed coordinator";

/**
 * Audit F-19: one amber row per person with more than one active bed request
 * (`ward-duplicate-bed-requests.ts`). Coordinator only: the coordinator may see every referral
 * (FD-23), so naming the requests here tells them nothing a ward screen could not already.
 */
export function duplicateBedRequestInboxItems(
  source: Pick<TaskSource, "movements" | "referrals" | "patients">,
): InboxItem[] {
  const records = { movements: source.movements, referrals: source.referrals ?? [], patients: source.patients ?? [] };
  return duplicateBedRequests(records).map(({ personId, requests, since }) => {
    const ids = requests.map((request) => request.id);
    const named = ids.length === 2 ? ids.join(" and ") : `${ids.slice(0, -1).join(", ")} and ${ids.at(-1)}`;
    // A bed request may already hold a bed, so the wording says "open", never "waiting for an answer".
    const open = ids.length === 2 ? "are both still open" : "are all still open";
    const oldest = requests[0]!;
    return {
      id: `${INBOX_CATEGORIES.duplicate_bed_request.idPrefix}${personId}`,
      kind: INBOX_CATEGORIES.duplicate_bed_request.kind,
      tone: "warning",
      icon: CircleAlert,
      title: "More than one active bed request",
      detail: `${named} ${open}. Check each is still needed.`,
      owner: DUPLICATE_OWNER,
      movementId: "",
      personId,
      // Every list opens the oldest request itself: its bed request, or the referral on the Referrals
      // board. A bed request with no referral is not on that board. Alerts links the person too.
      href: oldest.kind === "movement" ? duplicateMovementHref(oldest.id) : referralBoardHref(oldest.id),
      since,
    };
  });
}

/**
 * M11 and owner question 8 (D-210 (Josh, 14 Nov 2026)): one amber row per bed still held for an
 * accepted referral while the person is pulled into, or occupies, a bed on another journey
 * (`ward-held-bed-elsewhere.ts`). Flagged, never blocked. It opens the referral on the Referrals
 * board, which offers Release held bed. Coordinator only: it names where else the person is.
 */
export function heldBedElsewhereInboxItems(
  source: Pick<TaskSource, "movements" | "units" | "referrals" | "patients" | "admissions">,
): InboxItem[] {
  const records = {
    movements: source.movements,
    referrals: source.referrals ?? [],
    patients: source.patients ?? [],
    admissions: source.admissions ?? [],
  };
  const wardName = (unitId: string) => source.units.find((unit) => unit.id === unitId)?.name ?? "another ward";
  return heldBedsElsewhere(records).map((held) => ({
    id: `${INBOX_CATEGORIES.bed_held_elsewhere.idPrefix}${held.referralId}`,
    kind: INBOX_CATEGORIES.bed_held_elsewhere.kind,
    tone: "warning",
    icon: CircleAlert,
    title: "Bed still held for someone in a bed elsewhere",
    detail: `Bed ${held.bedNumber} at ${wardName(held.unitId)} is held for referral ${held.referralId}, and the person is now in a bed at ${wardName(held.stayUnitId)}. Release it if it is no longer needed.`,
    owner: DUPLICATE_OWNER,
    movementId: "",
    personId: held.personId,
    href: referralBoardHref(held.referralId),
    since: held.since,
  }));
}

/**
 * R-HOME-10: the no-reply reminder as one row per referral (the longest-silent place). Clinical sitting
 * 26 Dec 2026, Q18: act now from the answer target, as for a request the coordinator sent,
 * so it reaches the bell, Home and Alerts as well as the Waiting board. The wording is the board's
 * (`noReplyLine`). Words only: nothing is moved or reallocated. It opens the referral on its board.
 */
export function silentWardReminderInboxItems(
  source: Pick<TaskSource, "units" | "referrals" | "configuration" | "dayZero">,
  now: Instant,
): InboxItem[] {
  const rows: InboxItem[] = [];
  for (const referral of source.referrals ?? []) {
    const wait = silentWardReminderWait(referral, now, source.configuration, source.units, source.dayZero);
    if (!wait) continue;
    const patient = resolveSubjectPatient(referral, source).patient;
    // REG-243: no ward was asked, so no ward owes a reply; the bed coordinator places it.
    const toPlace = wait.place === COORDINATOR_TO_PLACE;
    rows.push({
      id: `${INBOX_CATEGORIES.silent_ward_reminder.idPrefix}${referral.id}`,
      kind: INBOX_CATEGORIES.silent_ward_reminder.kind,
      tone: "warning",
      icon: BellRing,
      // REG-133: the row's own age says how long since asked, so the title carries no second clock.
      title: toPlace ? COORDINATOR_TO_PLACE : `No reply from ${wait.place}`,
      // Q26: a community team's wait counts open hours only, which the row's age does not.
      detail: toPlace
        ? `Asked ${formatInstantWithDay(wait.askedAt, now)}. Clears when a ward's answer is recorded.`
        : `Asked ${formatInstantWithDay(wait.askedAt, now)}. ${
            wait.openHoursOnly ? `${splitDuration(wait.waitedMinutes)} in open hours. ` : ""
          }${noReplyPastSecondAsk(wait) ? `${SILENT_WARD_ANOTHER_WARD_SUGGESTION} ` : ""}Clears when they reply.`,
      waitClock: "since asked",
      waitFrom: wait.askedAt,
      owner: DUPLICATE_OWNER,
      movementId: "",
      // R2-7-02: the row names the person it is about.
      ...(patient ? { personId: patient.id, place: originPlace(referral) } : { personKey: referral.id }),
      href: referralBoardHref(referral.id),
      dueAt: wait.dueAt,
      since: wait.dueAt,
    });
  }
  return rows;
}

/**
 * R-HOME-10: the 24 hour leave bed prompt as one amber row per held leave bed at or past the signed
 * time, so it reaches the bell, Home and Alerts. A person still opens the bed; nothing opens itself.
 * It opens the Leave board. Absence without leave has its own red row and is left out here.
 */
export function leaveBedReminderInboxItems(
  source: Pick<TaskSource, "units" | "leaveBeds"> &
    Partial<Pick<TaskSource, "admissions" | "patients" | "referrals" | "movements">>,
  now: Instant,
): InboxItem[] {
  const admissions = source.admissions ?? [];
  const lookup = {
    patients: source.patients ?? [],
    referrals: source.referrals ?? [],
    movements: source.movements ?? [],
  };
  return (source.leaveBeds ?? [])
    .filter((leaveBed) => leaveBedReminderDue(leaveBed, now))
    .map((leaveBed) => {
      const unit = source.units.find((candidate) => candidate.id === leaveBed.unitId);
      const ward = unit?.name ?? "the ward";
      const at = leaveBedReminderAt(leaveBed);
      // REG-304: the row names its person and bed, from the stay the leave belongs to.
      const stay = admissions.find((candidate) => candidate.id === leaveBed.admissionId);
      const personId = stay ? resolveSubjectPatient(stay, lookup).patient?.id : undefined;
      const bed = unit && stay ? leaveBedLabels(unit, [leaveBed], admissions).get(leaveBed.id) : undefined;
      return {
        id: `${INBOX_CATEGORIES.leave_bed_reminder.idPrefix}${leaveBed.id}`,
        kind: INBOX_CATEGORIES.leave_bed_reminder.kind,
        tone: "warning" as const,
        icon: ClipboardList,
        title: `Leave bed away ${splitDuration(now - leaveBed.confirmedAt)}`,
        ...(personId ? { personId } : {}),
        ...(unit ? { place: [unit.name, bed].filter(Boolean).join(", ") } : {}),
        detail: `${ward} bed held since ${formatInstantWithDay(leaveBed.confirmedAt, now)}. Open it if the person is not coming back soon. Clears when the bed is opened.`,
        owner: "Nurse in charge",
        movementId: "",
        href: "/bedchart/leave", // the leave page (`WARD_LEAVE_HREF`); a literal here keeps ward-nav out of this file (import cycle)
        dueAt: at,
        since: at,
      };
    });
}

/**
 * R2-3-8 (26 Dec 2026): one amber row per person whose home service review day has ended with no answer
 * or new day recorded since. Today is never passed. It opens that person's home service step.
 */
export function homeReturnReviewInboxItems(
  source: Pick<TaskSource, "admissions" | "homeServiceReturns">,
  now: Instant,
): InboxItem[] {
  return homeReturnReviewsPassed(source.homeServiceReturns, source.admissions ?? [], now).map((record) => {
    const endedAt = reviewDayEndsAt(record.nextReviewAt);
    return {
      id: `${INBOX_CATEGORIES.home_return_review.idPrefix}${record.admissionId}`,
      kind: INBOX_CATEGORIES.home_return_review.kind,
      tone: "warning" as const,
      icon: ClipboardList,
      title: "Return home: review date passed",
      detail: `${reviewDayText(record.nextReviewAt, now)}. ${siteByCode(record.homeHospital)?.name ?? record.homeHospital} was asked to take this person back. Clears when an answer or a new review day is recorded.`,
      owner: DUPLICATE_OWNER,
      movementId: "",
      href: homeServiceReturnHref(record.admissionId),
      dueAt: endedAt,
      since: endedAt,
    };
  });
}

/** The owner words for each bed meeting owner, read back to roles by `inboxOwnerRoles`. */
const MEETING_OWNER_WORDS = {
  coordinator: "Bed coordinator",
  ed: "ED team",
  community: "Community team",
} as const;

/**
 * BED MEETING ACTIONS IN THE OWNER'S NEEDS YOU (overall review, 20 Oct 2026; smart features idea
 * 5): one amber row per action the meeting agreed and nobody has marked done yet, owned by the role
 * the chair named (a ward action by that ward's name). Overdue is said, never escalated: the row
 * stays amber and is never an act-now alert. The chair's rows open the agenda, where it is marked
 * done; everyone else's open the record it is about. Listed by due time, as the agenda lists them.
 */
export function bedMeetingActionInboxItems(
  source: Pick<TaskSource, "movements" | "units" | "admissions" | "patients" | "referrals">,
  now: Instant,
): InboxItem[] {
  const lookup = { patients: source.patients ?? [], referrals: source.referrals ?? [], movements: source.movements };
  const unitName = (unitId: string | undefined) => source.units.find((unit) => unit.id === unitId)?.name;
  const rows: { subject: BedMeetingSubject; action: BedMeetingAction; personId?: string }[] = [
    ...source.movements.flatMap((movement) =>
      (movement.meetingActions ?? []).map((action) => ({
        subject: { kind: "movement" as const, id: movement.id },
        action,
      })),
    ),
    ...(source.admissions ?? []).flatMap((admission) => {
      const actions = admission.meetingActions ?? [];
      // The person through the one resolver, only for a stay that has an action.
      const personId = actions.length > 0 ? resolveSubjectPatient(admission, lookup).patient?.id : undefined;
      return actions.map((action) => ({
        subject: { kind: "admission" as const, id: admission.id },
        action,
        ...(personId ? { personId } : {}),
      }));
    }),
  ];
  return rows
    .filter(({ action }) => action.doneAt === undefined)
    .sort((a, b) => a.action.dueAt - b.action.dueAt)
    .map(({ subject, action, personId }) => {
      const owner =
        action.owner === "ward" ? (unitName(action.ownerUnitId) ?? "Ward") : MEETING_OWNER_WORDS[action.owner];
      const due = formatInstantWithDay(action.dueAt, now);
      // R2-7-08: a coordinator's Escalate is a record, not something the meeting agreed.
      const escalated = action.kind === "escalate_ward_answer";
      const agreed = escalated ? ESCALATION_RECORDED_ONLY : "Agreed at the bed meeting.";
      const href =
        action.owner === "coordinator"
          ? BED_MEETING_AGENDA_HREF
          : subject.kind === "movement"
            ? duplicateMovementHref(subject.id)
            : personId
              ? patientHref(personId)
              : undefined;
      return {
        id: meetingActionInboxId(subject, action.kind),
        kind: INBOX_CATEGORIES.bed_meeting_action.kind,
        tone: "warning" as const,
        icon: ClipboardList,
        title: `${escalated ? "" : "Bed meeting action: "}${bedMeetingActionLabel(action.kind)}`,
        detail: `${agreed} ${action.dueAt < now ? "Was due" : "Due"} ${due}.`,
        owner,
        ownerDesk: meetingActionDesk(
          action,
          source.movements.find((movement) => movement.id === subject.id)?.originEdId,
        ),
        movementId: subject.kind === "movement" ? subject.id : "",
        ...(personId ? { personId } : {}),
        ...(href ? { href } : {}),
        dueAt: action.dueAt,
        since: action.recordedAt,
      };
    });
}

/** The desk the bed meeting named, for the shared owner table (Q18). */
function meetingActionDesk(action: BedMeetingAction, edId: string | undefined): AlertDesk {
  if (action.owner === "ward")
    return { role: "ward", ...(action.ownerUnitId ? { unitIds: [action.ownerUnitId] } : {}) };
  if (action.owner === "ed") return { role: "ed", ...(edId ? { edId } : {}) };
  return { role: action.owner };
}

/** The active (not snoozed) task rows at `now`: the header's Tasks badge and Home's Exceptions. */
export function activeTaskItems(source: TaskSource, now: Instant): InboxItem[] {
  return partitionSnoozed(taskItems(source, now), source.inboxSnoozes, now).active;
}

/** The active (not snoozed) act-now rows at `now`: the red subset of `activeTaskItems`. */
export function activeActNowItems(source: TaskSource, now: Instant): InboxItem[] {
  return activeTaskItems(source, now).filter((item) => item.tone === "danger");
}

/** Act-now rows in `current` that were not on the active list last time. */
export function newActNowItems(previousIds: ReadonlySet<string>, current: readonly InboxItem[]): InboxItem[] {
  return current.filter((item) => item.tone === "danger" && !previousIds.has(item.id));
}

/**
 * NEEDS YOU FOR THE SIGNED IN ROLE (Top 25 item 6). A task row's
 * `owner` is the words a person reads ("Sending team", "Nurse in charge", a ward's name), so this
 * names the roles those words mean. An owner it cannot place belongs to the coordinator only,
 * never guessed onto another role. "ED or ward" belongs to both.
 */
export function inboxOwnerRoles(owner: string, wardNames: readonly string[] = []): WardChromeRole[] {
  const roles = new Set<WardChromeRole>();
  if (/coordinator/i.test(owner)) roles.add("coordinator");
  // D-80: a "Bed manager" row is the site bed manager's own, which it can now act on.
  if (/bed manager/i.test(owner)) roles.add("bed_manager");
  if (/\bED\b|emergency|sending team/i.test(owner)) roles.add("ed");
  if (/ward|nurse in charge/i.test(owner) || wardNames.includes(owner)) roles.add("ward");
  if (/transport/i.test(owner)) roles.add("officer");
  if (/community/i.test(owner)) roles.add("community");
  return [...roles];
}

/** The task rows the role owns. The coordinator sees every row; the bed manager desk every row but duplicate bed requests. */
export function inboxItemsForRole(
  items: readonly InboxItem[],
  role: WardChromeRole,
  wardNames: readonly string[] = [],
): InboxItem[] {
  if (role === "coordinator") return [...items];
  // Audit F-19: duplicate bed request rows name other referrals, so they stay with the coordinator.
  // M11: so does a held bed for someone in a bed elsewhere, which names where else they are.
  if (role === "bed_manager")
    return items.filter(
      (item) =>
        !item.id.startsWith(INBOX_CATEGORIES.duplicate_bed_request.idPrefix) &&
        !item.id.startsWith(INBOX_CATEGORIES.bed_held_elsewhere.idPrefix) &&
        // K9: the coordinator pulls the agreed bed, so this row stays with the coordinator.
        !item.id.startsWith(INBOX_CATEGORIES.bed_agreed_pull.idPrefix) &&
        // R2-3-8: only the coordinator can record on a home service return.
        !item.id.startsWith(INBOX_CATEGORIES.home_return_review.idPrefix) &&
        // Its copy does not show the other wards asked (FD-23), so it cannot say nobody was asked.
        deskCanReadRow(item, "bed_manager"),
    );
  // Clinical sitting 26 Dec 2026, Q18: the owner table decides. The words are read only for a row without a desk.
  return items.filter((item) =>
    item.ownerDesk ? item.ownerDesk.role === role : inboxOwnerRoles(item.owner, wardNames).includes(role),
  );
}
