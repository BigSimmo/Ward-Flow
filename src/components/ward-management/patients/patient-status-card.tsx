import { ARRIVED_TO_CHECK_IN, deliveredAwaitingWard } from "@/components/ward-management/ward-stage-copy";
import { TRANSPORT_DELAY_LABEL, transportDelay } from "@/components/ward-management/transport-delay";
import { newDestinationLine } from "@/components/ward-management/ward-diversion-destination";
import { acceptedByPhone, withWardRang } from "@/components/ward-management/ward-rang";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { leaveSpanOf, leaveStateWords, leaveTimeLabel } from "@/components/ward-management/ward-model-leave";
import { isOnOrder } from "@/components/ward-management/ward-stay-legal";
import { recordedByWords } from "@/components/ward-management/ward-flow-roles";
import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { BedSingle, Clock, DoorOpen, FileBadge, Send, Stethoscope, Ambulance, UserRound, Users } from "lucide-react";
import { Button, StatusGlyph, useIsPhone, type WfTone } from "@/components/wf";
import type { Admission } from "@/components/ward-management/ward-admissions";
import {
  absenceStepsFor,
  ABSENCE_STEP_BAR_LABELS,
  ABSENCE_STEP_LABELS,
  type AbsenceStep,
  type LeaveBed,
  type Movement,
  type Referral,
} from "@/components/ward-management/ward-model";
import { referralState, referralWithdrawn } from "@/components/ward-management/ward-referrals";
import { isOwnStay } from "./patient-now-adapter";
import type { Patient } from "@/components/ward-management/ward-patients";
import type { EventLogEntry } from "@/components/ward-management/ward-event-log";
import { WARD_FLOW_ROLE_LABELS } from "@/components/ward-management/ward-flow-roles";
import { bedHold, PULL_NO_LIMIT_RECORDED } from "@/components/ward-management/ward-bed-hold";
import { arrivalTiming, arrivalTimingWords } from "@/components/ward-management/ward-arrival-timing";
import { expectReviewDue, expectReviewTag } from "@/components/ward-management/ward-expect-review";
import { formatClockAmPmWithDay } from "@/components/ward-management/ward-clock-am-pm";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import { absenceVoluntary } from "@/components/ward-management/ward-stay-legal";
import { hasCurrentLegalMismatch, LEGAL_MISMATCH_WARNING } from "@/components/ward-management/ward-stay-legal";
import {
  calendarDateOf,
  formatInstantWithDay,
  formatSince,
  perthDayLabel,
  perthIsoDay,
  type DueSoonThresholds,
} from "@/components/ward-management/ward-clock";
import { clock, dur, clockOn } from "./patient-now-records";
import { cadNumberLine } from "@/components/ward-management/ward-cad-number";
import { focusAfterAction } from "../focus-after-action";
import type { PatientMode } from "./patient-mode";
import type { WardFlowEventType } from "@/components/ward-management/ward-role-permissions";
import type { RoleLimit } from "@/components/ward-management/ward-role-gate";
import { recordExtrasFor } from "./patient-record-extras";
import { recordedDayPassed } from "./patient-date-passed";
import { stayProgress } from "./patient-now-ward";
// Loads with the other ward cards, only for a stay (phone script budget).
const PatientStayProgress = dynamic(
  withLoadRetry(() => import("./patient-now-ward-cards").then((m) => m.PatientStayProgress)),
);
// The coordinator-only no-reply timers load on their own (phone script budget, item 1).
const NoReplyTimerList = dynamic(
  withLoadRetry(() => import("../referrals/referral-no-reply-timers").then((m) => m.NoReplyTimerList)),
);
import styles from "./patient-status-card.module.css";
import { useSenderPresentation } from "../ward-sender-presentation";
import { movementPresentation } from "../ward-partial-view-presenters";
import type { SenderMovementPartialView } from "../ward-partial-view-contract";
import { useEffectiveWardAccess } from "../shell/ward-access-store";
import { useRouteRole } from "../ward-role-gate";
import { usePatientNameDisplay } from "../ward-discreet-names";
import { canDispatch } from "../ward-role-permissions";
import { unitInScope } from "../ward-role-access";
import { wardPlaceLookup } from "../ward-access-places";
import { legalFormNowWords } from "../ward-legal-form-progression";
import { useOptionalWardFlowSelect } from "../ward-flow-provider";
import { edById } from "../ward-sites";
import { TRANSPORT_WHEREABOUTS } from "../ward-change-reasons";
import { BLOCKERS_MEANING_NOTHING_IS_BLOCKING } from "../ward-model-vocabulary";
import { awaitingWardAnswer, noBedWithoutPlaceStands, refusalDeclines } from "../ward-waitlist";

/** One gate or fact on the status card: value, who owns it, when it last changed, at most one action. */
interface StatusCell {
  key: string;
  icon: LucideIcon;
  label: string;
  owner: string;
  tone?: WfTone;
  value: string;
  sub: string;
  time?: string;
  /** True when this gate is clear. Counted by the meter, and never given the primary action. */
  clear?: boolean;
  action?: StatusAction;
  /** Decision 2 (site review, 12 Oct 2026): the value opens the record it names (the ward, the job). */
  href?: string;
}

type StatusAction =
  | {
      kind: "button";
      label: string;
      /** Names the button for assistive technology when several share a short label, such as "Record". */
      ariaLabel?: string;
      icon?: LucideIcon;
      onClick: (event: MouseEvent<HTMLButtonElement>) => void;
      /** The event this button dispatches, so the route's role can limit it (feature 11). */
      event?: WardFlowEventType;
      /** A correction to something already recorded (Update booking): never the card's one primary. */
      secondary?: boolean;
      /** The words when pinned in the phone bar, away from its row ("Record search done"). */
      pinnedLabel?: string;
    }
  | {
      kind: "unavailable";
      label: string;
      /** Why not yet, drawn under the button (design parts item 6). A step this desk can never take is
       * left out instead, with no "who does this" line (D-223 item 3). */
      reason: string;
    };

export interface PatientStatus {
  tone: WfTone;
  verdict: string;
  /** Gates clear out of gates counted. Only placement modes count gates. */
  meter?: { clear: number; of: number };
  /** What the meter counts ("clear" for gates, "steps done" for the missing person steps). */
  meterWord?: string;
  meta: string;
  /** R-STRUCT-25: a quiet Change beside the recorded hold-up, opening the existing picker. */
  metaAction?: StatusAction;
  cells: StatusCell[];
  /** A checklist in place of the three cells (absent without leave). */
  rows?: StatusRow[];
  /**
   * Audit A4-9: the next step once every gate is clear (Mark ready to move). It takes the page's
   * one primary only when no gate holds it, and on a phone it is pinned in the action bar.
   */
  next?: StatusAction;
}

/** One checklist row: done or not, when, and at most one action. */
interface StatusRow {
  key: string;
  done: boolean;
  label: string;
  sub?: string;
  time?: string;
  action?: StatusAction;
}

export interface PatientStatusContext {
  movement?: Movement;
  admission?: Admission;
  /** This desk sees the stay with ward and dates only, so observation and acuity are withheld (H-0096). */
  stayWithheld?: boolean;
  patient?: Patient;
  acceptedUnitName?: string;
  hasBedHold: boolean;
  now: number;
  /** The Settings warnings, for the pull's running-out mark (audit L3, D-210 (Josh, 14 Nov 2026)). */
  thresholds?: DueSoonThresholds;
  dayZero: Date;
  onOpenPlacement: () => void;
  /** R-STRUCT-26: opens the held bed's drawer on its ward (the coordinator decides what happens to the bed). */
  onReviewBed?: () => void;
  onClearance: (event: MouseEvent<HTMLButtonElement>) => void;
  /** Clearance items the referral recorded as to follow or not done, in words. */
  clearanceOutstanding?: string;
  onBookTransport: () => void;
  /** K37 / F-101: takes back a recorded "no transport needed" (records needed), so booking returns. */
  onTransportNeeded?: () => void;
  onArrivalTime: () => void;
  /** F47: the crew's next step, given only when this desk may take it on Movements and it is due. */
  onEnRoute?: () => void;
  /** F47: this desk records the crew's steps, so until collection Update arrival stays plain. */
  takesCrewSteps?: boolean;
  /** Phone: the booking is updated from the Moving to card, as no separate transport block shows. */
  bookingInCard?: boolean;
  /** D-38: the stay's held bed when on leave or absent, and the actions on it. */
  leaveBed?: LeaveBed;
  stayUnitName?: string;
  onRecordReturn: () => void;
  /** Q23: adds the psychiatrist's authority to a leave under way. */
  onRecordLeaveAuthority?: () => void;
  onMarkAbsent: () => void;
  /** Opens the ward's change form at the discharge date, so the date is set where leave is. */
  onDischargeDate?: () => void;
  /** Records the return of a ward patient who went to an emergency department. */
  onReturnFromEd?: () => void;
  /** The engine's reason when it refused the last Record return from ED, shown on the At ED card. */
  edReturnRefusal?: string;
  /** A Record return from ED save is in flight or awaiting Retry: the action waits for it. */
  edReturnPending?: boolean;
  /** Why the last Record return from ED save was not confirmed, said as the shared save sentence. */
  edReturnSaveError?: string;
  onAbsenceStep: (step: AbsenceStep) => void;
  onRecordCto: () => void;
  onEndCto: () => void;
  /** Why the next forward step would be refused (the held ward no longer suits), or undefined. */
  handoverRefusal?: string;
  /** Audit A4-9: records ready to move once every gate is clear. */
  onHandoverReady?: () => void;
  /** Feature 11: why the route's role may not dispatch this event ("Ward only"), or undefined. */
  roleLimit?: RoleLimit;
  /** Decision 2: the accepted ward's page, linked from the Bed cell's value. */
  bedHref?: string;
  /** Decision 2: the movement's own page (its transport job), linked from the Transport cell's value. */
  transportHref?: string;
  /**
   * S-9 (audit 13 Oct 2026): a ward accepted a referral for this person and nothing is open yet
   * (accepting pulls no bed and creates no movement). The card says so, and links the ward board
   * where the bed is held, instead of reading "Not active".
   */
  acceptedReferral?: {
    unitName: string;
    boardHref?: string;
    waiting?: boolean;
    /** REG-274: opens the ward's bed board to pull the bed; left out for a desk that may not pull there. */
    onPull?: () => void;
  };
  /** 16 Nov walk: the desk that recorded the hold-up shown, and when (`holdUpRecorder`). */
  holdUpBy?: { label: string; at: number };
  /**
   * A16-11 (Josh, 13 Nov 2026): the newest referral for this person still awaiting an answer
   * (`openReferralFor`). With nothing else open the card says so instead of "Not currently active".
   */
  openReferral?: { sentTo: string; owner: string; raisedAt: number; everyWardDeclined?: true };
  /** NEW-32: this team's own referral was accepted; its copy names no ward (D-657). */
  acceptedWardNotShown?: boolean;
  /**
   * A9-20(a): a referral for this person is still waiting for triage (`referralWaitingForTriage`).
   * With nothing else open the card says so instead of "Not currently active".
   */
  referralWaitingForTriage?: boolean;
  /** Fault 4 (2 Jan 2027): the last trip ended short and nobody has recorded where the person is now. */
  tripEnded?: { words: string; place?: string };
  /** D-567: how a referral this desk sent was settled, said in place of "Not currently active". */
  sentOutcome?: "declined" | "withdrawn" | "closed";
  /** A16-11: the person's booked planned admission (`bookedPlannedAdmissionFor`), when there is one. */
  plannedAdmission?: { unitName: string; expectedText: string };
  /**
   * Flag `awol-bed-hold-review` (paused by D-65, on everywhere since Josh's 20 Oct 2026 "turn on all
   * features"): with the tracker on, whether it also asks for a review of the held bed past
   * `awolBedHoldWarning`. Off, the tracker shows the time away only.
   */
  awolHoldReview?: boolean;
}

/**
 * Top 25 item 24: time since absent and, past `awolBedHoldWarning`, the bed hold review warning.
 * The bed stays held (the leave bed is the hold); the warning asks a person to review it.
 */
/**
 * A9-20(a): whether a referral for this person is still waiting for triage, read as the Triage
 * page's queue reads it: queued, not marked triaged, and no triage signed for the person at or after
 * it was raised (a signed triage answers every referral raised before it). A withdrawn referral
 * stays "queued" for counts but waits for nothing.
 */
export function referralWaitingForTriage(
  patientId: string | undefined,
  referrals: readonly Referral[],
  triages: readonly { readonly patientId?: string | null; readonly at: number }[] | undefined,
): boolean {
  if (patientId === undefined) return false;
  const lastTriageAt = Math.max(
    -Infinity,
    ...(triages ?? []).filter((triage) => isOwnStay(triage, patientId)).map((triage) => triage.at),
  );
  return referrals.some(
    (referral) =>
      isOwnStay(referral, patientId) &&
      referral.triagedAt === undefined &&
      referralState(referral) === "queued" &&
      !referralWithdrawn(referral) &&
      lastTriageAt < referral.raisedAt,
  );
}

/** The receiving ward cell names the accepted ward, or says none is recorded. */
function receivingWardName(ctx: PatientStatusContext): string {
  return ctx.acceptedUnitName ?? "Not recorded";
}

function awolTrackerMeta(since: number, now: number, stayUnitName?: string, holdReview = false): string {
  const away = Math.max(0, now - since);
  const holdWarning = CLINICAL_VALUES.awolBedHoldWarning.value;
  const base = `Since ${formatInstantWithDay(since, now)}, away ${formatSince(since, now)}, owner nurse in charge`;
  if (!holdReview || away < holdWarning) return base;
  const bed = stayUnitName ? `Bed on ${stayUnitName}` : "Bed";
  return `${base}. ${bed} held over ${holdWarning % 60 === 0 ? `${holdWarning / 60} h` : dur(holdWarning)}, review the hold`;
}

/**
 * Clinical sitting 26 Dec 2026, Q23: on the leave record only, the psychiatrist's authority (for a
 * person on an order) and whether the carer was told, as recorded.
 */
function leaveRecordCells(ctx: PatientStatusContext, bed: LeaveBed): StatusCell[] {
  const onOrder = isOnOrder(ctx.movement?.legalStatus ?? ctx.patient?.legalStatus);
  const authorised = bed.psychiatristAuthorised === true;
  const add = ctx.onRecordLeaveAuthority;
  return [
    ...(onOrder || authorised
      ? [
          {
            key: "authority",
            icon: FileBadge,
            label: "Psychiatrist’s authority",
            owner: "Ward",
            tone: authorised ? ("neutral" as const) : ("warning" as const),
            value: authorised ? "Recorded" : "Authority not recorded",
            sub: bed.authorityAdded
              ? `Added ${clockOn(bed.authorityAdded.at, ctx.now)} by ${bed.authorityAdded.by}`
              : "As recorded by the ward",
            ...(authorised || !add
              ? {}
              : {
                  action: {
                    kind: "button" as const,
                    label: "Add",
                    ariaLabel: "Add psychiatrist’s authority",
                    onClick: () => add(),
                    event: "RECORD_LEAVE_AUTHORITY" as const,
                    secondary: true,
                  },
                }),
          },
        ]
      : []),
    {
      key: "carer",
      icon: DoorOpen,
      label: "Carer told",
      owner: "Ward",
      value: bed.carerTold === true ? "Told" : "Not recorded",
      sub: "As recorded by the ward",
    },
  ];
}

function clearanceCell(
  movement: Movement,
  {
    onClearance,
    now,
    clearanceOutstanding,
  }: Pick<PatientStatusContext, "onClearance" | "now" | "clearanceOutstanding">,
): StatusCell {
  const clearance = movement.medicalClearance;
  return {
    key: "clearance",
    icon: Stethoscope,
    label: "Fit to travel",
    owner: "ED doctor",
    tone: clearance ? (clearance.cleared ? "success" : "danger") : "warning",
    value: clearance
      ? clearance.cleared
        ? `Cleared ${formatInstantWithDay(clearance.at, now)}`
        : "Not cleared"
      : "Not recorded",
    // A9-09 (Audit 9, 13 Nov 2026): the app records clearance and holds nothing back, so the card says
    // only that, until Josh rules whether transport or handover should wait for it.
    // R2-13-09 (26 Dec 2026): what the referral recorded as still owed sits beside the answer.
    sub: [clearance ? "Treating team's stated outcome" : "Not yet stated by the treating team", clearanceOutstanding]
      .filter(Boolean)
      .join(" · "),
    clear: clearance?.cleared === true,
    // Kept once cleared, so focus can return to it when the clearance dialog closes.
    action: {
      kind: "button",
      label: clearance ? "Update clearance" : "Record clearance",
      onClick: onClearance,
      event: "RECORD_MOVEMENT_MEDICAL_CLEARANCE",
    },
  };
}

function transportCell(
  movement: Movement,
  ready: boolean,
  onBook: () => void,
  waitingFor = "an accepted bed",
  bookingInCard = false,
  onChangeNeed?: () => void,
  now?: number,
): StatusCell {
  const job = movement.transport && movement.transport.cancelledAt === undefined ? movement.transport : undefined;
  if (job)
    return {
      key: "transport",
      icon: Ambulance,
      label: "Transport",
      owner: "ED nurse in charge",
      tone: "success",
      value: job.provider,
      // Audit round 2, A4-19: a number recorded as "CAD-11111" is not prefixed again.
      sub: [
        // R2-7-12 (26 Dec 2026): the transport desk's own words when no crew has accepted in time.
        now !== undefined && transportDelay(movement, now) === "not_accepted"
          ? TRANSPORT_DELAY_LABEL.not_accepted
          : undefined,
        job.cadNumber ? cadNumberLine(job.cadNumber) : "CAD to follow",
      ]
        .filter(Boolean)
        .join(" · "),
      time: job.estimatedAt !== undefined ? `Booking estimate ${clockOn(job.estimatedAt, now)}` : undefined,
      clear: true,
      action: bookingInCard
        ? {
            kind: "button",
            label: "Update booking",
            secondary: true,
            icon: Ambulance,
            onClick: () => {
              onBook();
            },
            event: "BOOK_TRANSPORT",
          }
        : undefined,
    };
  if (movement.transportNeed?.needed === false)
    return {
      key: "transport",
      icon: Ambulance,
      label: "Transport",
      owner: "ED nurse in charge",
      tone: "success",
      value: "Not needed",
      sub: "Recorded on the movement",
      clear: true,
      // K37 / F-101 (Josh, 13 Nov 2026): Change sits beside the recorded answer, as on the ED row. It
      // records that transport is needed, which brings back Log booking; the toast offers Undo.
      action: onChangeNeed
        ? {
            kind: "button",
            label: "Change",
            ariaLabel: "Change no transport needed",
            secondary: true,
            onClick: () => {
              onChangeNeed();
            },
            event: "RECORD_TRANSPORT_NEED",
          }
        : undefined,
    };
  return {
    key: "transport",
    icon: Ambulance,
    label: "Transport",
    owner: "ED nurse in charge",
    tone: "neutral",
    value: "Not booked",
    // Design parts item 6: the lock line under Log booking says what it waits for, so the row's own
    // line keeps its hint rather than saying it twice.
    sub: "Book by phone, then log it",
    action: ready
      ? {
          kind: "button",
          label: "Record booking",
          icon: Ambulance,
          onClick: () => {
            onBook();
          },
          event: "BOOK_TRANSPORT",
        }
      : // UX review 24 Oct 2026: the Bed cell already holds Ask wards or Pull the bed, so this cell
        // keeps its own action, greyed with the reason, rather than repeating the bed's.
        { kind: "unavailable", label: "Record booking", reason: `Needs ${waitingFor}` },
  };
}

/** A demo instant as a calendar day, "Tue 14 Oct". */
export function dayLabel(instant: number, dayZero: Date): string {
  return perthDayLabel(instant, dayZero);
}

function legalValue(record: Movement | undefined, patient: Patient | undefined): string {
  // A movement that did not proceed is history; an arrival's form stays in force for the stay.
  const movement = record?.closure && record.closure.outcome !== "arrived" ? undefined : record;
  // Audit H4: an ended form is named as ended, never as the form in force.
  const formWords = legalFormNowWords(movement);
  if (formWords) return `${movement?.legalStatus ?? patient?.legalStatus ?? "Legal status not recorded"}, ${formWords}`;
  return movement?.legalStatus ?? patient?.legalStatus ?? "Not recorded";
}

/**
 * D-275: a person not arrived after the signed wait (48 hours voluntary, 7 days not voluntary), or
 * flagged by staff, carries the plan review flag in the head line of every placement mode.
 */
function withExpectReview(mode: PatientMode, ctx: PatientStatusContext, status: PatientStatus): PatientStatus {
  const placing = mode === "find" || mode === "held" || mode === "transit";
  const review = placing && ctx.movement ? expectReviewDue(ctx.movement, ctx.now) : null;
  if (!review || status.verdict === "Progress unavailable") return status;
  return {
    ...status,
    tone: status.tone === "danger" ? "danger" : "warning",
    meta: `${status.meta}. ${expectReviewTag(review)}`,
  };
}

/** Builds the status card for a mode from the live record. Every value comes from shared state. */
/**
 * The status for this mode, with every action the route's role may not take for now shown as
 * unavailable with its reason ("Ward only"). An action this desk can never take is left out (F-54,
 * A9-35; `RoleLimit` gives `null`). The role rule is `ward-role-permissions.ts`.
 */
export function buildPatientStatus(
  mode: PatientMode,
  ctx: PatientStatusContext,
  summary?: SenderMovementPartialView | null,
  acceptedPlacementAllowed = false,
): PatientStatus {
  const status = withExpectReview(mode, ctx, statusFor(mode, ctx, summary));
  const limit = ctx.roleLimit;
  const limited = (action: StatusAction | undefined): StatusAction | undefined => {
    if (summary !== undefined && action?.kind === "button" && action.onClick === ctx.onOpenPlacement) {
      if (mode !== "held" || !acceptedPlacementAllowed) return undefined;
      const reason = limit?.("PULL_PATIENT");
      if (reason === null) return undefined;
      return reason ? { kind: "unavailable", label: action.label, reason } : action;
    }
    if (action?.kind !== "button" || action.event === undefined) return action;
    const reason = limit?.(action.event);
    // F-54 (A9-35): an action this desk can never take is left out (DESIGN-SYSTEM.md, Actions).
    if (reason === null) return undefined;
    return reason ? { kind: "unavailable", label: action.label, reason } : action;
  };
  const cells = status.cells.map((cell) => ({ ...cell, action: limited(cell.action) }));
  const rows = status.rows?.map((row) => ({ ...row, action: limited(row.action) }));
  const next = limited(status.next);
  return {
    ...status,
    cells,
    rows,
    next,
  };
}

/**
 * R-STRUCT-25: the head reads the hold-up the coordinator recorded, in their own picked words, with
 * Change opening the existing picker. With nothing recorded (or a "nothing is blocking" entry) it
 * keeps "Bed is the blocker". Who and when are not stored on the movement; the 16 Nov walk adds them
 * from the step's own log entry (`holdUpBy`) when that is the newest step on the movement.
 */
function holdUpHead(movement: Movement, ctx: PatientStatusContext): Pick<PatientStatus, "meta" | "metaAction"> {
  const recorded = movement.blocker.trim();
  if (recorded === "" || BLOCKERS_MEANING_NOTHING_IS_BLOCKING.some((inactive) => inactive === recorded)) {
    return { meta: "Bed is the blocker" };
  }
  const by = ctx.holdUpBy;
  return {
    meta: by ? `${recorded} · ${by.label}, ${clockOn(by.at, ctx.now)}` : recorded,
    metaAction: { kind: "button", label: "Change hold-up", secondary: true, onClick: ctx.onOpenPlacement },
  };
}

/**
 * Who recorded the hold-up, from this session's log: only when the newest accepted step on the
 * movement is that record, since a later step may have rewritten the hold-up line.
 */
export function holdUpRecorder(
  log: readonly EventLogEntry[],
  movementId: string | undefined,
): { label: string; at: number } | undefined {
  if (movementId === undefined) return undefined;
  const last = log.findLast((entry) => entry.accepted && entry.movementId === movementId);
  return last?.type === "RECORD_MOVEMENT_BLOCKER" && last.role !== undefined && last.now !== undefined
    ? { label: WARD_FLOW_ROLE_LABELS[last.role], at: last.now }
    : undefined;
}

/** R-STRUCT-26: the diversion as the page's headline, from the stored `transport.diversion`. */
function divertedStatus(movement: Movement, ctx: PatientStatusContext): PatientStatus | undefined {
  const diversion = movement.transport?.diversion;
  if (diversion === undefined) return undefined;
  const edName = edById(movement.originEdId)?.name;
  const backAtEd = diversion.place === TRANSPORT_WHEREABOUTS[0];
  const where = backAtEd
    ? `back to ${edName ?? (movement.originUnitId ? "the sending ward" : "the sending ED")}`
    : `to ${diversion.place.toLowerCase()}`;
  const job = movement.transport;
  return {
    tone: "danger",
    verdict: `Diverted ${where}`,
    meta: `${recordedByWords(diversion.by)} · ${clock(diversion.at)} · ${diversion.reason} · ${newDestinationLine(diversion)}`,
    cells: [
      {
        key: "collected",
        icon: Ambulance,
        href: ctx.transportHref,
        label: "Collected",
        owner: "ED nurse in charge",
        tone: "neutral",
        value: job?.collectedAt !== undefined ? clock(job.collectedAt) : "Not yet",
        sub: job ? job.provider : "No transport logged",
      },
      {
        key: "arrival",
        icon: Clock,
        label: "Arrival",
        owner: "Receiving ward",
        tone: "danger",
        value: "Not coming",
        sub: `Diverted ${clock(diversion.at)}`,
      },
      {
        key: "receiving",
        icon: BedSingle,
        label: "Receiving ward",
        owner: "Ward nurse in charge",
        tone: ctx.hasBedHold ? "danger" : "neutral",
        value: receivingWardName(ctx),
        sub: ctx.hasBedHold ? "Bed still held" : "No bed held",
        href: ctx.acceptedUnitName ? ctx.bedHref : undefined,
        action:
          ctx.hasBedHold && ctx.onReviewBed
            ? { kind: "button", label: "Review the bed", onClick: ctx.onReviewBed }
            : undefined,
      },
    ],
  };
}

function statusFor(
  mode: PatientMode,
  ctx: PatientStatusContext,
  summary?: SenderMovementPartialView | null,
): PatientStatus {
  const { movement, admission, patient, now } = ctx;
  // Only the placement modes show destination progress; leave, AWOL and ED statuses come from the
  // stay and must stay available when the movement is closed or hidden.
  const placing = mode === "find" || mode === "held" || mode === "transit";
  if (placing && movement && summary !== undefined && movementPresentation(movement, summary).kind === "unavailable") {
    return {
      tone: "warning",
      verdict: "Progress unavailable",
      meta: "Destination progress is unavailable",
      cells: [
        {
          key: "bed",
          icon: BedSingle,
          label: "Bed",
          owner: "Bed coordinator",
          tone: "warning",
          value: "Progress unavailable in this view",
          sub: "Destination details are restricted",
        },
        clearanceCell(movement, ctx),
        withHref(
          transportCell(movement, false, ctx.onBookTransport, undefined, false, ctx.onTransportNeeded, ctx.now),
          ctx.transportHref,
        ),
      ],
    };
  }

  if (mode === "find" && movement) {
    if (summary !== undefined) {
      const presentation = movementPresentation(movement, summary);
      const progress = presentation.kind === "sender" ? presentation.progress : undefined;
      const labels = {
        not_requested: "No ward asked",
        awaiting_answer: "Awaiting answer",
        none_found: "None found",
        withdrawn: "Requests withdrawn",
        accepted: "Accepted",
        escalated: "Escalation recorded only",
      };
      return withMeter({
        tone: "danger",
        verdict: "Cannot move",
        ...holdUpHead(movement, ctx),
        cells: [
          {
            key: "bed",
            icon: BedSingle,
            label: `${movement.security} ${movement.cohort.toLowerCase()} bed`,
            owner: "Bed coordinator",
            tone: "warning",
            value: progress ? labels[progress] : "Progress unavailable",
            sub: "Destination details are restricted",
          },
          clearanceCell(movement, ctx),
          withHref(
            transportCell(movement, false, ctx.onBookTransport, undefined, false, ctx.onTransportNeeded, ctx.now),
            ctx.transportHref,
          ),
        ],
      });
    }
    // `referredUnitIds` holds only live requests: a decline or withdrawal removes its ward.
    // A9-05: a ward that waitlisted ("No suitable bed") keeps its live request but has answered, so it
    // counts as waitlisted, neither awaiting an answer nor declined.
    const pending = movement.referredUnitIds.filter((unitId) => awaitingWardAnswer(movement, unitId)).length;
    const noBedYet = movement.referredUnitIds.filter((unitId) => noBedWithoutPlaceStands(movement, unitId)).length;
    const waitlisted = movement.referredUnitIds.length - pending - noBedYet;
    const refusals = refusalDeclines(movement);
    const declined = refusals.length;
    const lastDecline = refusals.at(-1);
    const noneAsked = movement.referredUnitIds.length === 0 && declined === 0;
    const bed: StatusCell = {
      key: "bed",
      icon: BedSingle,
      label: `${movement.security} ${movement.cohort.toLowerCase()} bed`,
      // D-675: the Movements rule. While a ward owes an answer, it is the ward's step.
      owner: pending > 0 ? "Receiving ward" : "Bed coordinator",
      tone: pending === 0 && waitlisted === 0 && noBedYet === 0 ? "danger" : "warning",
      value: noneAsked
        ? "No ward asked"
        : pending > 0
          ? `${pending} awaiting answer`
          : waitlisted > 0
            ? `Wait-listed by ${waitlisted} ${waitlisted === 1 ? "ward" : "wards"}`
            : noBedYet > 0
              ? `${noBedYet} no bed yet`
              : "None found",
      sub: noneAsked
        ? "Ask wards that fit"
        : [
            `${declined} declined`,
            pending > 0 && waitlisted > 0 ? `${waitlisted} waitlisted` : undefined,
            noBedYet > 0 && pending + waitlisted > 0 ? `${noBedYet} no bed yet` : undefined,
          ]
            .filter(Boolean)
            .join(" · "),
      time: lastDecline ? `Last decline ${clockOn(lastDecline.at, now)}` : undefined,
      // F-108 (A14-14): asking wards is the coordinator's (REFER_TO_UNITS), so the desk's role limits it.
      action: {
        kind: "button",
        label: noneAsked ? "Ask wards" : "Ask more wards",
        onClick: ctx.onOpenPlacement,
        event: "REFER_TO_UNITS",
      },
    };
    return withMeter({
      tone: "danger",
      verdict: "Cannot move",
      ...holdUpHead(movement, ctx),
      cells: [
        bed,
        clearanceCell(movement, ctx),
        withHref(
          transportCell(movement, false, ctx.onBookTransport, undefined, false, ctx.onTransportNeeded, ctx.now),
          ctx.transportHref,
        ),
      ],
    });
  }

  if (mode === "held" && movement) {
    // Audit A4-1: the one bed-hold rule (`ward-bed-hold.ts`). A lapsed hold is act now with
    // "Move or release" as the primary; under an hour left is the amber at-risk dot.
    const hold = ctx.hasBedHold ? bedHold(movement.pullExpiresAt, now, ctx.thresholds) : null;
    const lapsed = hold?.state === "lapsed";
    const bed: StatusCell = {
      key: "bed",
      icon: BedSingle,
      label: "Bed",
      owner: "Bed coordinator",
      tone: !ctx.hasBedHold || hold?.state === "at-risk" ? "warning" : lapsed ? "danger" : "success",
      value: ctx.acceptedUnitName ?? "Accepted ward not recorded",
      sub: ctx.hasBedHold
        ? hold
          ? lapsed
            ? hold.label
            : `Bed pulled, ${hold.short}`
          : `Bed pulled · ${PULL_NO_LIMIT_RECORDED}`
        : "Accepted, no bed pulled yet",
      time:
        movement.acceptedAt !== undefined
          ? withWardRang(`Accepted ${formatInstantWithDay(movement.acceptedAt, now)}`, acceptedByPhone(movement))
          : undefined,
      clear: ctx.hasBedHold && !lapsed,
      action: !ctx.hasBedHold
        ? { kind: "button", label: "Pull the bed", onClick: ctx.onOpenPlacement, event: "PULL_PATIENT" }
        : lapsed
          ? { kind: "button", label: "Move or release", onClick: ctx.onOpenPlacement }
          : undefined,
      href: ctx.acceptedUnitName ? ctx.bedHref : undefined,
    };
    const status = withMeter({
      tone: "info",
      verdict: "Getting ready to move",
      meta: ctx.acceptedUnitName ? `Accepted for ${ctx.acceptedUnitName}` : "Acceptance recorded",
      cells: [
        bed,
        clearanceCell(movement, ctx),
        withHref(
          transportCell(
            movement,
            movement.stage === "pulled",
            ctx.onBookTransport,
            "the bed pulled",
            ctx.bookingInCard,
            ctx.onTransportNeeded,
            ctx.now,
          ),
          ctx.transportHref,
        ),
      ],
    });
    // Master stress test D1a-E-2 (14 Nov 2026): a recorded legal mismatch shows beside Pull the bed.
    // A warning only; the bed can still be pulled (D-16).
    if (hasCurrentLegalMismatch(movement)) {
      status.tone = "warning";
      status.meta = `${status.meta}. ${LEGAL_MISMATCH_WARNING}`;
    }
    if (lapsed && hold) {
      status.tone = "danger";
      status.verdict = "Pull expired, bed still pulled";
      status.meta = `${hold.label}. Move or release the bed.`;
    } else if (ctx.handoverRefusal) {
      // The engine refuses the next forward step, so the three gates are not the whole answer.
      status.tone = "danger";
      status.verdict = "Cannot move";
      status.meta = ctx.handoverRefusal;
    } else if (status.meter && status.meter.clear === status.meter.of) {
      status.verdict = "Ready to move";
      if (movement.stage === "pulled" && ctx.onHandoverReady) {
        const onHandoverReady = ctx.onHandoverReady;
        status.next = {
          kind: "button",
          label: "Mark ready to move",
          onClick: () => onHandoverReady(),
          event: "HANDOVER_READY",
        };
      }
    }
    return status;
  }

  if (mode === "transit" && movement) {
    const diverted = divertedStatus(movement, ctx);
    if (diverted) return diverted;
    const job = movement.transport && movement.transport.cancelledAt === undefined ? movement.transport : undefined;
    const etaAt = movement.arrivalDetails?.estimatedArrivalAt ?? job?.estimatedAt;
    // D-221: the one arrival-timing rule and phrase (B2d-Q-2: am/pm with its day, never "24:59").
    const timing = arrivalTiming(movement, now);
    const timingWords = arrivalTimingWords(timing, now);
    const late = timing.state === "late";
    // F47: the same step Movements offers. A phone keeps Update booking on the row and pins this one.
    const enRoute: StatusAction | undefined = ctx.onEnRoute
      ? { kind: "button", label: "On the way to collect", icon: Ambulance, onClick: ctx.onEnRoute }
      : undefined;
    return {
      ...(enRoute && ctx.bookingInCard ? { next: enRoute } : {}),
      tone: late ? "danger" : "info",
      verdict: ctx.acceptedUnitName ? `Moving to ${ctx.acceptedUnitName}` : "Moving",
      // PJ-13: delivered is not "on the way"; the ward checks them in.
      meta: deliveredAwaitingWard(movement)
        ? ARRIVED_TO_CHECK_IN
        : movement.stage !== "moving"
          ? "Awaiting collection"
          : movement.sendingWardLeftAt !== undefined && job?.collectedAt === undefined
            ? "Left the sending ward and on the way"
            : "Collected and on the way",
      cells: [
        {
          key: "collected",
          icon: Ambulance,
          href: ctx.transportHref,
          label: "Collected",
          owner: movement.originUnitId === undefined ? "ED nurse in charge" : "Sending ward",
          tone: job?.collectedAt !== undefined ? "success" : "warning",
          // Device audit (11 Oct 2026): a ticked cell counts as clear, so the phone's "N of 3 Clear"
          // agrees with the ticks on this card.
          clear: job?.collectedAt !== undefined,
          value: job?.collectedAt !== undefined ? clockOn(job.collectedAt, now) : "Not yet",
          sub: job ? job.provider : "No transport logged",
          action: job
            ? ctx.bookingInCard
              ? {
                  kind: "button",
                  label: "Update booking",
                  secondary: true,
                  icon: Ambulance,
                  onClick: () => {
                    ctx.onBookTransport();
                  },
                  event: "BOOK_TRANSPORT",
                }
              : enRoute
            : movement.stage === "handover_ready"
              ? {
                  kind: "button",
                  label: "Record booking",
                  icon: Ambulance,
                  onClick: () => {
                    ctx.onBookTransport();
                  },
                  event: "BOOK_TRANSPORT",
                }
              : { kind: "unavailable", label: "Record booking", reason: "Not available at this stage" },
        },
        {
          key: "arrival",
          icon: Clock,
          label: "Arrival",
          owner: "Receiving ward",
          tone: late ? "danger" : etaAt !== undefined ? "info" : "warning",
          value:
            etaAt === undefined
              ? "ETA not recorded"
              : (timingWords?.tag ?? `Due ${formatClockAmPmWithDay(etaAt, now)}`),
          sub:
            etaAt === undefined
              ? "Typed by the booker or the ward"
              : timing.state === "due"
                ? `Late at ${formatClockAmPmWithDay(timing.lateAt, now)}`
                : (timingWords?.line ?? `ETA ${formatClockAmPmWithDay(etaAt, now)}`),
          action: {
            kind: "button",
            label: etaAt === undefined ? "Set arrival time" : "Update arrival",
            secondary:
              enRoute !== undefined ||
              (ctx.takesCrewSteps === true && job !== undefined && job.collectedAt === undefined),
            onClick: () => {
              ctx.onArrivalTime();
            },
            event: "SET_ARRIVAL_DETAILS",
          },
        },
        {
          key: "receiving",
          icon: BedSingle,
          label: "Receiving ward",
          owner: "Ward nurse in charge",
          tone: ctx.hasBedHold ? "success" : "warning",
          clear: ctx.hasBedHold,
          value: receivingWardName(ctx),
          sub: ctx.hasBedHold ? "Bed pulled" : "No bed pulled yet",
          href: ctx.acceptedUnitName ? ctx.bedHref : undefined,
        },
        // R2-13-09 (26 Dec 2026): clearance stays in view once the patient is ready to move.
        clearanceCell(movement, ctx),
      ],
    };
  }

  if (mode === "ward") {
    // Josh's approved list (3 Nov 2026): the On ward card holds stay progress and the ward's one
    // action row (Start leave, Away at an ED, Discharge date, Mark absent). The discharge date and its
    // confirmation lead Now as the Next step and in Discharge readiness, so no cells repeat them, and
    // observation leads the band's at a glance row (PT1).
    // The day count shows once, in the progress line under the head.
    return {
      tone: "success",
      verdict: "On ward",
      meta:
        admission?.arrivedAt != null
          ? `Arrived ${dayLabel(admission.arrivedAt, ctx.dayZero)}${admission.arrivedAt >= 0 ? ` ${clock(admission.arrivedAt % 1440)}` : ""}`
          : "Stay recorded",
      cells: [],
    };
  }

  if (mode === "leave" && ctx.leaveBed) {
    const bed = ctx.leaveBed;
    const overdue = now > bed.expectedReturn;
    return {
      tone: overdue ? "warning" : "neutral",
      // MR-05: the one leave rule's words, as every ward list says them.
      verdict: leaveStateWords(bed, now),
      meta: ctx.stayUnitName ? `Bed held on ${ctx.stayUnitName}` : "Bed held",
      cells: [
        {
          key: "leave",
          icon: DoorOpen,
          label: "Leave",
          owner: "Ward",
          // MOCK-UP CARE-5: an overnight leave says so, as recorded.
          value:
            (bed.kind === "medical_trip" ? "Medical trip" : "Off ward leave") +
            (leaveSpanOf(bed) === "overnight" ? " · Overnight" : ""),
          sub: "Bed held while away",
          time: `Left ${clockOn(bed.confirmedAt, now)}`,
        },
        {
          key: "due-back",
          icon: Clock,
          label: leaveTimeLabel(bed),
          owner: "Nurse in charge",
          tone: overdue ? "warning" : "neutral",
          value: formatInstantWithDay(bed.expectedReturn, now),
          // D-139: leave times follow D-93, the typed time only, never a running "Overdue by" figure.
          sub: overdue ? "Typed by the ward. That time has passed." : "Typed by the ward",
          action: {
            kind: "button",
            label: "Record return",
            onClick: () => {
              ctx.onRecordReturn();
            },
            event: "END_LEAVE_BED",
          },
        },
        {
          key: "legal",
          icon: FileBadge,
          label: "Legal status",
          owner: "Treating team",
          value: legalValue(movement, patient),
          sub: "As recorded, no lapse time shown",
        },
        ...leaveRecordCells(ctx, bed),
      ],
    };
  }

  if (mode === "ed" && admission?.awayAtEmergencyDepartmentSince != null) {
    const since = admission.awayAtEmergencyDepartmentSince;
    return {
      tone: "warning",
      verdict: "At ED, bed kept",
      meta: ctx.stayUnitName ? `Bed held on ${ctx.stayUnitName}` : "Bed held",
      cells: [
        {
          key: "ed",
          icon: Stethoscope,
          label: "At ED",
          owner: "Ward",
          tone: "warning",
          value: `Since ${formatInstantWithDay(since, now)}`,
          sub: `Away ${formatSince(since, now)}, recorded by the ward`,
        },
        {
          key: "bed",
          icon: BedSingle,
          label: "Bed",
          owner: "Nurse in charge",
          value: ctx.stayUnitName ? `Held on ${ctx.stayUnitName}` : "Held",
          sub: "Not offered to anyone else while they are away",
          clear: true,
        },
        {
          key: "return",
          icon: DoorOpen,
          label: "Return",
          owner: "Ward",
          value: "Not back yet",
          sub:
            ctx.edReturnSaveError ??
            (ctx.edReturnRefusal ? `Not recorded: ${ctx.edReturnRefusal}` : "Record it when they are back on the ward"),
          action: ctx.edReturnPending
            ? { kind: "unavailable", label: "Record return", reason: "Saving change…" }
            : {
                kind: "button",
                label: "Record return",
                ariaLabel: "Record return from ED",
                onClick: () => {
                  ctx.onReturnFromEd?.();
                },
                event: "RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT",
              },
        },
      ],
    };
  }

  if (mode === "awol" && ctx.leaveBed?.absentWithoutLeave) {
    const absence = ctx.leaveBed.absentWithoutLeave;
    // A3-13: a voluntary patient is not on an order, so no return order is asked for (A3-2's step
    // is for a person on one); the other missing person steps are the same.
    // Either source reading involuntary wins, as in the reducer's guards.
    const voluntary = absenceVoluntary(movement, patient);
    const steps = absenceStepsFor(voluntary);
    const rows: StatusRow[] = steps.map((step) => {
      const at = absence.steps.find((done) => done.step === step)?.at;
      return {
        key: step,
        done: at !== undefined,
        label: ABSENCE_STEP_LABELS[step],
        time: at !== undefined ? clockOn(at, now) : undefined,
        action:
          at === undefined
            ? {
                kind: "button",
                label: "Record",
                ariaLabel: `Record ${ABSENCE_STEP_LABELS[step]}`,
                // Audit A3-11: pinned alone in the phone bar, the button names its step.
                pinnedLabel: ABSENCE_STEP_BAR_LABELS[step],
                onClick: () => {
                  ctx.onAbsenceStep(step);
                },
                event: "RECORD_ABSENCE_STEP",
              }
            : undefined,
      };
    });
    return {
      tone: voluntary ? "warning" : "danger",
      // A3-13: absent without leave is for a person on an order; a voluntary patient is not back.
      verdict: voluntary ? "Not back from leave" : "Absent without leave",
      meter: { clear: rows.filter((r) => r.done).length, of: rows.length },
      meterWord: "steps done",
      meta: awolTrackerMeta(absence.since, now, ctx.stayUnitName, ctx.awolHoldReview),
      cells: [],
      rows,
    };
  }

  // An accepted ward referral with no bed held. On a CTO it sits beside the order (Qodo review,
  // 13 Oct 2026), so the order's form details and "Record ended" stay on the card.
  const acceptedBedCell: StatusCell | undefined = ctx.acceptedReferral
    ? {
        key: "bed",
        icon: BedSingle,
        label: "Bed",
        owner: "Ward",
        value: ctx.acceptedReferral.waiting
          ? `Waiting on ${ctx.acceptedReferral.unitName}`
          : `Accepted on ${ctx.acceptedReferral.unitName}`,
        sub: ctx.acceptedReferral.waiting ? "On the wait-list, no bed yet" : "Accepted referral, no bed pulled yet",
        href: ctx.acceptedReferral.boardHref,
        action: ctx.acceptedReferral.onPull
          ? { kind: "button", label: "Pull the bed", onClick: ctx.acceptedReferral.onPull }
          : undefined,
      }
    : undefined;

  // A16-11: a referral awaiting an answer and a booked planned admission are open records too.
  const everyWardDeclined = ctx.openReferral?.everyWardDeclined;
  const openReferralCell: StatusCell | undefined = ctx.openReferral
    ? {
        key: "referral",
        icon: Send,
        label: "Referral",
        owner: ctx.openReferral.owner,
        tone: "info",
        value: ctx.openReferral.sentTo,
        sub: `${everyWardDeclined ? "Every ward declined" : "Awaiting answer"}. Raised ${formatInstantWithDay(ctx.openReferral.raisedAt, now)}`,
      }
    : undefined;
  const plannedCell: StatusCell | undefined = ctx.plannedAdmission
    ? {
        key: "planned",
        icon: BedSingle,
        label: "Planned admission",
        owner: "Ward",
        tone: "info",
        value: `Booked on ${ctx.plannedAdmission.unitName}`,
        sub: `Expected ${ctx.plannedAdmission.expectedText}`,
      }
    : undefined;
  const openCells = [acceptedBedCell ?? openReferralCell, plannedCell].filter(
    (cell): cell is StatusCell => cell !== undefined,
  );

  const ctoOrder = mode === "cto" ? patient?.communityTreatmentOrder : undefined;
  if (mode === "idle" || (mode === "cto" && !ctoOrder)) {
    if (ctx.tripEnded) {
      return {
        tone: "warning",
        verdict: ctx.tripEnded.words,
        meta: `${ctx.tripEnded.place ? `Last recorded: ${ctx.tripEnded.place}. ` : ""}Where they are now is not recorded.`,
        cells: openCells,
      };
    }
    if (ctx.acceptedWardNotShown) {
      return {
        tone: "info",
        verdict: "Referral accepted",
        meta: "Not yet admitted. The ward is not shown to community teams.",
        cells: [
          ...openCells,
          {
            key: "catchment",
            icon: Users,
            label: "Community team",
            owner: "Community",
            value: patient?.catchmentCommunityTeam ?? "Not recorded",
            sub: "Recorded catchment",
          },
        ],
      };
    }
    if (!ctx.acceptedReferral && openCells.length > 0) {
      return {
        tone: "info",
        verdict: everyWardDeclined
          ? "Every ward declined"
          : openReferralCell
            ? "Referred, awaiting answer"
            : "Planned admission booked",
        meta: everyWardDeclined
          ? "No placement or ward stay yet."
          : openReferralCell
            ? "A referral is awaiting an answer. No placement or ward stay yet."
            : "A planned admission is booked. No placement or ward stay yet.",
        cells: [
          ...openCells,
          {
            key: "catchment",
            icon: Users,
            label: "Community team",
            owner: "Community",
            value: patient?.catchmentCommunityTeam ?? "Not recorded",
            sub: "Recorded catchment",
          },
        ],
      };
    }
    if (ctx.acceptedReferral && acceptedBedCell) {
      return {
        tone: "info",
        verdict: ctx.acceptedReferral.waiting ? "Waiting for a bed" : "Accepted, no bed pulled",
        meta: ctx.acceptedReferral.waiting
          ? ctx.acceptedReferral.unitName
          : `Accepted at ${ctx.acceptedReferral.unitName}. Next: pull the bed`,
        cells: [
          acceptedBedCell,
          {
            key: "catchment",
            icon: Users,
            label: "Community team",
            owner: "Community",
            value: patient?.catchmentCommunityTeam ?? "Not recorded",
            sub: "Recorded catchment",
          },
        ],
      };
    }
  }

  if (mode === "cto" && patient && ctoOrder) {
    const order = ctoOrder;
    return {
      tone: openCells.length > 0 ? "info" : "neutral",
      verdict:
        acceptedBedCell || ctx.acceptedWardNotShown
          ? "Accepted, on a CTO"
          : openReferralCell
            ? "Referred, on a CTO"
            : plannedCell
              ? "Planned admission, on a CTO"
              : "Not currently active, on a CTO",
      meta: ctx.acceptedReferral
        ? `Accepted at ${ctx.acceptedReferral.unitName}. Next: pull the bed`
        : ctx.acceptedWardNotShown
          ? "Referral accepted, not yet admitted. The ward is not shown to community teams."
          : openReferralCell
            ? everyWardDeclined
              ? "Every ward asked has declined. The order below is in force."
              : "A referral is awaiting an answer. The order below is in force."
            : plannedCell
              ? "A planned admission is booked. The order below is in force."
              : "No open referral, placement or ward stay. The order below is in force.",
      cells: [
        ...openCells,
        {
          key: "cto",
          icon: FileBadge,
          label: "Community treatment order",
          owner: "Community team",
          tone: "success",
          value: `Form ${order.form} in force`,
          sub: `Recorded ${dayLabel(order.recordedAt, ctx.dayZero)} by ${order.recordedBy}`,
          time: "No lapse time shown",
          // Nothing blocks here, so this action never takes the page's primary.
          clear: true,
          action: {
            kind: "button",
            label: "Record ended",
            onClick: () => {
              ctx.onEndCto();
            },
            event: "END_COMMUNITY_TREATMENT_ORDER",
          },
        },
        // PT1 (Josh, 3 Nov 2026): community team and GP sit in the band's at a glance row, once.
      ],
    };
  }

  // A record with nothing open. Where else they have stayed is not read here (archived D-14): the screen
  // shows only what the patient record itself holds.
  const activeEngagement = recordExtrasFor(patient?.id)?.community?.find((item) => item.status === "active");
  const waitingForTriage = ctx.referralWaitingForTriage === true;
  // Root cause 2.3: a next contact whose day has passed is not shown as all good. Unreadable text
  // and "Not booked" stay neutral, as nothing is known either way.
  const nextContactPassed = recordedDayPassed(
    activeEngagement?.nextContact,
    perthIsoDay(calendarDateOf(now, ctx.dayZero)),
  );
  return {
    tone: "neutral",
    // Redesign (Josh, 1 Nov 2026): Now is for a current presentation only, so a record with nothing
    // open says so plainly and points to the tabs that still hold the record.
    // PT1 (Josh, 3 Nov 2026): a community team caring for the person makes the record Community
    // active. Team, care coordinator and GP sit in the band's at a glance row, so this card keeps
    // only what it adds: the next contact and the CTO action.
    // A9-20(a) (Audit 9): a person whose referral waits for triage has an open referral, so the
    // card says so before "Not currently active".
    verdict: waitingForTriage
      ? "Referral waiting for triage"
      : activeEngagement
        ? "Community active"
        : ctx.sentOutcome
          ? `Referral ${ctx.sentOutcome}`
          : "Not currently active",
    meta: waitingForTriage
      ? "A referral is waiting for triage. No placement or ward stay yet."
      : activeEngagement
        ? "No open referral, placement or ward stay. A community team is caring for this person."
        : "No open referral, placement or ward stay. The record is in the tabs above.",
    cells: [
      ...(activeEngagement
        ? [
            {
              key: "catchment",
              icon: Users,
              label: "Next community contact",
              owner: "Community",
              tone:
                nextContactPassed === true
                  ? ("warning" as const)
                  : nextContactPassed === false
                    ? ("success" as const)
                    : ("neutral" as const),
              value: activeEngagement.nextContact?.split(",")[0] ?? "Not booked",
              sub: `${activeEngagement.program}, ${activeEngagement.team}`,
              ...(nextContactPassed ? { time: "Date passed" } : {}),
            },
          ]
        : []),
      // PT1 round 2: the band's Legal tile says no order is in force, and Record CTO sits beside New
      // referral in the band, so a record with nothing open carries no repeated cells.
    ],
  };
}

function withHref(cell: StatusCell, href: string | undefined): StatusCell {
  return href ? { ...cell, href } : cell;
}

function withMeter(status: PatientStatus): PatientStatus {
  const clear = status.cells.filter((c) => c.clear).length;
  return { ...status, meter: { clear, of: status.cells.length } };
}

/**
 * F-57 (A5-18): where focus goes on the status card once the control pressed has gone: the card's
 * Transport (or Collected) action, then any action the card still offers (on a phone, the pinned
 * bar's), then the card's verdict line.
 */
export function statusCardFocusTargets(card: HTMLElement | null): HTMLElement[] {
  if (typeof document === "undefined") return [];
  const root = card ?? document.querySelector<HTMLElement>('[data-testid="ward-patient-status-card"]');
  if (!root) return [];
  const usable = 'button:not([disabled]):not([aria-disabled="true"])';
  const within = (selector: string) => Array.from(root.querySelectorAll<HTMLElement>(selector));
  return [
    ...within(`[data-testid="ward-patient-gate-transport"] ${usable}`),
    ...within(`[data-testid="ward-patient-gate-collected"] ${usable}`),
    ...Array.from(document.querySelectorAll<HTMLElement>(`[data-testid="ward-patient-phone-action-bar"] ${usable}`)),
    ...within(usable),
    ...within('[data-testid="ward-patient-status-verdict"]'),
  ];
}

function CellAction({ action, primary }: { action: StatusAction; primary: boolean }): ReactNode {
  if (action.kind === "unavailable")
    return (
      <Button size="sm" disabledReason={action.reason}>
        {action.label}
      </Button>
    );
  return (
    <Button
      size="sm"
      variant={primary ? "pri" : "sec"}
      icon={action.icon}
      aria-label={action.ariaLabel}
      onClick={action.onClick}
    >
      {action.label}
    </Button>
  );
}

/**
 * The gate board status card: the verdict and how many gates are clear, then three cells. Each
 * cell names its owner and carries at most one action. The first gate that is not clear holds
 * the page's one primary action.
 */
export function PatientStatusCard({
  mode,
  context,
  barLead,
  barMain,
  phoneFoot,
  quietActions = false,
  children,
}: {
  mode: PatientMode;
  context: PatientStatusContext;
  /**
   * Josh, 3 Nov 2026: when the Next step card leads Now it holds the page's one filled button, so on
   * desktop and tablet this card's actions are all secondary. The phone's pinned bar is unchanged.
   */
  quietActions?: boolean;
  /** The ward's action row (Start leave, Away at an ED, Discharge date), shown inside the card. */
  children?: ReactNode;
  /** v10 phone: a quiet control at the start of the pinned bar (Copy summary). Phone only. */
  barLead?: ReactNode;
  /** v10 phone: the bar's main control when no gate holds the primary (New referral). Phone only. */
  barMain?: ReactNode;
  /** v10 phone: the quiet line at the foot of the card ("Arrived Mon 5 Oct 09:12"). Phone only. */
  phoneFoot?: string;
}) {
  const sender = useSenderPresentation();
  const access = useEffectiveWardAccess();
  const routeRole = useRouteRole();
  const nameFor = usePatientNameDisplay();
  const records = useOptionalWardFlowSelect("units");
  const acceptingUnitId = context.movement?.acceptedUnitId;
  // The real accepting unit and the desk's existing permission/scope keep its receiving action.
  // Display summaries never supply this evidence or change the operation's command checks.
  const acceptedPlacementAllowed =
    typeof acceptingUnitId === "string" &&
    (routeRole === "ward" || routeRole === "coordinator") &&
    canDispatch(routeRole, "PULL_PATIENT") &&
    unitInScope(access.scope, acceptingUnitId, wardPlaceLookup(records?.units ?? []));
  const status = buildPatientStatus(
    mode,
    context,
    context.movement ? sender.movementFor(context.movement) : undefined,
    acceptedPlacementAllowed,
  );
  // F-57 (A5-18): Mark ready to move takes its own button away (the card moves on to the journey),
  // which dropped focus to the start of the page. Once the card has changed, focus goes to the control
  // that took its place, else the card's verdict.
  const cardRef = useRef<HTMLElement>(null);
  const cardStep = `${mode}:${status.verdict}`;
  // The card's step when Mark ready to move was pressed; a refused step keeps the card, and focus.
  const [handoverFrom, setHandoverFrom] = useState<string | null>(null);
  if (status.next?.kind === "button" && status.next.event === "HANDOVER_READY") {
    const markReady = status.next.onClick;
    status.next = {
      ...status.next,
      onClick: (event) => {
        setHandoverFrom(cardStep);
        markReady(event);
      },
    };
  }
  useEffect(() => {
    if (handoverFrom === null || handoverFrom === cardStep) return;
    focusAfterAction(() => statusCardFocusTargets(cardRef.current));
    const frame = window.requestAnimationFrame(() => setHandoverFrom(null));
    return () => window.cancelAnimationFrame(frame);
  }, [handoverFrom, cardStep]);
  const primaryKey =
    status.rows?.find((r) => !r.done && r.action?.kind === "button")?.key ??
    status.cells.find((c) => !c.clear && c.action?.kind === "button" && !c.action.secondary)?.key;
  const progress = mode === "ward" ? stayProgress(context.admission, context.now) : null;
  const word = status.meterWord ?? "clear";
  /*
   * v10 Patient, Phone: "Its one primary is pinned in a sticky action bar and is not repeated in
   * the list." On a phone the primary leaves its row or cell and sits in the bar below the card.
   */
  const isPhone = useIsPhone();
  const pinned = isPhone
    ? (status.rows?.find((r) => r.key === primaryKey)?.action ??
      status.cells.find((c) => c.key === primaryKey)?.action ??
      (primaryKey === undefined ? status.next : undefined))
    : undefined;
  const inList = (key: string) => !(pinned && key === primaryKey);
  const isPrimary = (key: string) => key === primaryKey && !(quietActions && !isPhone);
  /* v10 Patient, phone: outside a placement the card has no verdict row unless it counts steps
   * (absent without leave); the mode is already the hero's eyebrow, and the meta moves to a foot. */
  const placing = mode === "find" || mode === "held" || mode === "transit";
  // Redesign (1 Nov 2026): a record with nothing open keeps its "Not currently active" head on a
  // phone too, so the state is said plainly at the top of Now.
  const phoneQuiet = isPhone && !placing && !status.meter && mode !== "idle" && mode !== "cto";
  return (
    <>
      <section
        ref={cardRef}
        className={styles.card}
        aria-label="Status"
        data-tone={status.tone}
        data-ph-placing={(isPhone && placing) || undefined}
        // Redesign (12 Nov 2026): on tablet and desktop the gates read as rows, one under the other,
        // with every action on the right edge, so the card sits in the Now grid's main column.
        data-rows={!isPhone || undefined}
        data-testid="ward-patient-status-card"
      >
        <div className={styles.head} hidden={phoneQuiet}>
          <span className={styles.headText}>
            <span className={styles.verdict} data-testid="ward-patient-status-verdict">
              <StatusGlyph tone={status.tone} size={12} />
              {status.verdict}
            </span>
            <span className={styles.meta} data-hold={status.metaAction ? "" : undefined}>
              {status.meta}
              {status.metaAction ? (
                <>
                  {" "}
                  <CellAction action={status.metaAction} primary={false} />
                </>
              ) : null}
            </span>
          </span>
          {status.meter ? (
            <span className={styles.meterGroup}>
              <span className={styles.meterText} aria-hidden="true">
                <strong>{status.meter.clear}</strong> of {status.meter.of} {word}
              </span>
              <span
                className={styles.meter}
                role="img"
                aria-label={`${status.meter.clear} of ${status.meter.of} ${word}`}
              >
                {Array.from({ length: status.meter.of }, (_, i) => (
                  <i key={i} data-on={i < (status.meter?.clear ?? 0)} />
                ))}
              </span>
            </span>
          ) : null}
          {/* Qodo review (13 Oct 2026): with every gate clear, the next step (Mark ready to move)
              is the card's one primary on desktop too; on a phone it is pinned in the bar. */}
          {!isPhone && primaryKey === undefined && status.next && !quietActions ? (
            <span className={styles.headAction} data-testid="ward-patient-status-next">
              <CellAction action={status.next} primary />
            </span>
          ) : null}
        </div>
        {status.rows ? (
          <ul className={styles.rows} aria-label="Missing person steps">
            {status.rows.map((row) => (
              <li key={row.key} className={styles.row} data-testid={`ward-patient-step-${row.key}`}>
                <StatusGlyph tone={row.done ? "success" : "warning"} size={11} />
                <span className={styles.rowText}>
                  <strong>{row.label}</strong>
                  {row.sub ? <span>{row.sub}</span> : null}
                </span>
                {row.time ? (
                  <span className={styles.time}>{row.time}</span>
                ) : (
                  <span className={styles.nr}>Not yet</span>
                )}
                {row.action && inList(row.key) ? (
                  <CellAction action={row.action} primary={isPrimary(row.key)} />
                ) : (
                  <span />
                )}
              </li>
            ))}
          </ul>
        ) : null}
        <div className={styles.cells} hidden={status.cells.length === 0} data-count={status.cells.length}>
          {status.cells.map((cell) => (
            <div
              key={cell.key}
              className={styles.cell}
              data-testid={`ward-patient-gate-${cell.key}`}
              data-ph-quiet={isPhone || undefined}
              data-clear={cell.clear || undefined}
              // Redesign (1 Nov 2026): the one most urgent gate takes a soft tint over its whole
              // tile, in place of the card's old red side edge (no coloured side edges, Josh 31 Oct).
              data-hot={((cell.key === primaryKey || cell.key === "arrival") && cell.tone === "danger") || undefined}
            >
              {isPhone ? (
                <>
                  <div className={styles.label}>
                    <cell.icon size={14} aria-hidden="true" />
                    <span>{cell.label}</span>
                    <span className={styles.owner}>{cell.owner}</span>
                  </div>
                  <div className={styles.value}>
                    {cell.tone ? <StatusGlyph tone={cell.tone} size={11} /> : null}
                    {cell.href ? (
                      <Link className={styles.valueLink} href={cell.href}>
                        {cell.value}
                      </Link>
                    ) : (
                      <span>{cell.value}</span>
                    )}
                  </div>
                  <div className={styles.sub}>{cell.sub}</div>
                  {cell.time ? <div className={styles.time}>{cell.time}</div> : null}
                  {cell.action && inList(cell.key) ? (
                    <div className={styles.action}>
                      <CellAction action={cell.action} primary={isPrimary(cell.key)} />
                    </div>
                  ) : null}
                </>
              ) : (
                /* Round 2 (Josh, 1 Nov 2026: "more condensed, not so large"): three lines per gate.
                   The label and owner, then the value with its one action beside it, then the why. */
                <>
                  <span className={styles.iconChip} aria-hidden="true">
                    <cell.icon size={15} aria-hidden="true" />
                  </span>
                  <div className={styles.cellBody}>
                    <div className={styles.label}>
                      <span>{cell.label}</span>
                      <span className={styles.ownerFoot}>
                        <UserRound size={12} aria-hidden="true" />
                        {cell.owner}
                      </span>
                    </div>
                    <div className={styles.cellLine}>
                      <div className={styles.value}>
                        {cell.tone ? <StatusGlyph tone={cell.tone} size={10} /> : null}
                        {cell.href ? (
                          <Link className={styles.valueLink} href={cell.href}>
                            {cell.value}
                          </Link>
                        ) : (
                          <span>{cell.value}</span>
                        )}
                      </div>
                      {cell.action && inList(cell.key) ? (
                        <CellAction action={cell.action} primary={isPrimary(cell.key)} />
                      ) : null}
                    </div>
                    {cell.sub || cell.time ? (
                      <div className={styles.sub}>
                        {cell.sub}
                        {cell.time ? <span className={styles.time}>{cell.time}</span> : null}
                      </div>
                    ) : null}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
        {/* Referral response timer (Josh, 9 Nov 2026): each ward still to answer, with its time left. */}
        {mode === "find" &&
        routeRole === "coordinator" &&
        context.movement &&
        sender.movementFor(context.movement) === undefined ? (
          <NoReplyTimerList
            movement={context.movement}
            now={context.now}
            canEscalate={records !== null}
            personName={
              context.patient
                ? nameFor(`${context.patient.familyName}, ${context.patient.givenName}`, context.patient.umrn)
                : "this person"
            }
          />
        ) : null}
        {progress ? <PatientStayProgress progress={progress} /> : null}
        {children}
        {phoneQuiet ? <p className={styles.phFoot}>{phoneFoot ?? status.meta}</p> : null}
      </section>
      {isPhone && (pinned || barLead || barMain) ? (
        <div className={styles.phBar} data-testid="ward-patient-phone-action-bar" data-wf-phone-action-bar="">
          {barLead ? <span className={styles.phLead}>{barLead}</span> : null}
          {pinned ? (
            <CellAction
              action={
                pinned.kind === "button" && pinned.pinnedLabel ? { ...pinned, label: pinned.pinnedLabel } : pinned
              }
              primary
            />
          ) : (
            barMain
          )}
        </div>
      ) : null}
    </>
  );
}
