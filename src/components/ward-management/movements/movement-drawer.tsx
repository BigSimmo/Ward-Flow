"use client";

import { PatientPeekLink } from "@/components/ward-management/patients/patient-peek-link";
import Link from "next/link";
import { movementStatusLabel } from "@/components/ward-management/ward-stage-copy";
import { useRouter } from "next/navigation";
import { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client-types";
import type { Rejection } from "@/components/ward-management/ward-model";
import { CrewClashLine } from "@/components/ward-management/transport/crew-clash-line";
import { escortText } from "@/components/ward-management/ward-model-movement-parts";
import {
  BedSingle,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  FileText,
  Flag,
  Hospital,
  Lock,
  Ambulance,
  X,
} from "lucide-react";

import { Sheet } from "@/components/wf/sheet";
import { formatInstantWithDay, splitDuration, type Instant } from "@/components/ward-management/ward-clock";
import { confirmationAge } from "@/components/ward-management/ward-confirmation-age";
import { WARD_FLOW_ROLE_LABELS } from "@/components/ward-management/ward-flow-roles";
import {
  isOpen,
  movementHealthService,
  referralForMovement,
  stageCopy,
  transportLeg,
  transportLegWord,
  transportNeedState,
} from "@/components/ward-management/ward-derivations";
import { legalFormName } from "@/components/ward-management/ward-legal-forms";
import { typedTimePhrase } from "@/components/ward-management/legal-forms/legal-time-as-typed";
import { currentLegalDueAt } from "@/components/ward-management/legal-forms/legal-forms-derivations";
import { currentLegalPosition } from "@/components/ward-management/ward-legal-form-progression";
import { standingSuffix, typedTimeStanding } from "@/components/ward-management/legal-forms/legal-forms-view";
import { useDueSoonThresholds, useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { patientDisplayName, type Patient } from "@/components/ward-management/ward-patients";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { edById, siteByCode } from "@/components/ward-management/ward-sites";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { wardLabel } from "@/components/ward-management/ward-absence-labels";
import { movementOriginLabel } from "@/components/ward-management/ward-movement-origin";
import { ED_SEVERE_PRESSURE_WAIT_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import { ED_ARRIVAL_NOT_RECORDED, minutesInEdUntil } from "@/components/ward-management/ward-shared-figures";
import {
  URGENT_MARK_REASONS,
  changeReasonLabels,
  type UrgentMarkReason,
} from "@/components/ward-management/ward-change-reasons";
import { BLOCKERS_MEANING_NOTHING_IS_BLOCKING } from "@/components/ward-management/ward-model";
import type { Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import {
  Badge,
  DrawerPager,
  Menu,
  PhoneSheet,
  StatusGlyph,
  TierTile,
  buttonClass,
  useIsPhone,
  useOptionalToast,
  type DrawerPagerProps,
  type WfTone,
} from "@/components/wf";
import { CAD_TO_FOLLOW, cadNumberToFollow } from "@/components/ward-management/ward-cad-number";

import { movementNextStep, nextStepTarget } from "./movement-next-step";
import { declineReasonLabels } from "./movement-workspace-derivations";
import { PullNowButton } from "@/components/ward-management/alerts/global-alert-panels";
import { WithPullNowItem } from "@/components/ward-management/alerts/alert-more-menu";
import d from "./movement-drawer.module.css";
import { edHref, movementHref } from "@/components/ward-management/shell/ward-facade";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { useRoleGate } from "@/components/ward-management/ward-role-gate";
import { escalationHistory, escalationNextLabel, escalationSentence } from "./escalation-history";
// Closing the loop, package D (24 Oct 2026): cancelled-move checklist and acceptance conditions.
import { MovementLoopChecks } from "@/components/ward-management/loop-checks/loop-checks-lazy";

/** The desks that may check a leg in are those that may open Transport, as the Movements row. */
const CHECK_IN_TRANSPORT_HREF = "/bedchart/transport/officer";

/** The urgent flag's two changes, typed once, for the desktop pop-up and the phone sheet's More menu. */
function flagUrgentEvent(now: Instant, movementId: string, reason: UrgentMarkReason): WardFlowEvent {
  return { type: "FLAG_MOVEMENT_URGENT", role: "coordinator", now, movementId, reason };
}

function clearUrgentEvent(now: Instant, movementId: string): WardFlowEvent {
  return { type: "CLEAR_MOVEMENT_URGENT_FLAG", role: "coordinator", now, movementId };
}

function flagUrgent(
  dispatch: (event: WardFlowEvent) => void,
  now: Instant,
  movementId: string,
  reason: UrgentMarkReason,
) {
  dispatch(flagUrgentEvent(now, movementId, reason));
}

const NO_REJECTIONS: readonly Rejection[] = [];

function clearUrgentFlag(dispatch: (event: WardFlowEvent) => void, now: Instant, movementId: string) {
  dispatch(clearUrgentEvent(now, movementId));
}

/**
 * **The patient pop-up (Movements overhaul, option A, 9 Oct 2026).** Opened from a worklist row,
 * a timeline bar or a Needs you item. It answers four questions in order, from fields the record
 * holds and nothing else: where the patient is in the journey and how long they have waited
 * against the configured ED access target, the route and transport leg, the legal authority with
 * its RECORDED expiry only (D5), and the one next step with who owns it.
 *
 * **It records one thing itself, the urgent flag** (M7, owner ruling 2026-09-12: Chase the ward,
 * Add to a shortlist and Record an override were declined). Pull bed, Refer and Escalate open
 * the Patient page, where those forms and the pull's gate checks and override reason already live. Every other step belongs to
 * ED, the receiving ward or transport, so the pop-up names the owner and offers nothing it is not
 * allowed to record. There is no Call ward desk: the model holds no ward desk number.
 *
 * The record sections below keep four of the five the drawing ships (Movement, Which wards were
 * asked, Escalation, Transport leg); Person went in the simplification mock-up (26 Nov 2026), as the
 * head already names the person, and each shows only when something is recorded. *Watch and flag* is not built (owner, 1 Nov 2026: the foot
 * no longer explains that; it keeps only the one-line synthetic-data notice).
 */

/**
 * 🔴 **THE PERSON SECTION NAMES THE PATIENT — OWNER RULING O-16.3, 2026-09-11: *"Yes show the
 * patient name."*** **It did not, until he ruled.**
 *
 * **What happened, because the sequence is the point:** the drawer originally read
 * `Referral.patientId` and `tests/ward-patient-link-default-deny.test.ts` refused it — *"a ward
 * learning where else a patient has been is exactly what this guard exists to stop. Hand this back
 * to Ward Lead rather than deciding it is fine and widening the allowlist yourself."* ✅ **The read
 * was removed, the conflict was put to the owner, and he decided.** 🔴 **The allowlist entry exists
 * because he overruled the recommendation to keep it denied — not because the guard was found
 * inconvenient.**
 *
 * **So ruling ② — a coordinator sees who the patient is wherever they are SELECTING or ACTING ON
 * that person — wins over archived D-14's default-deny ON THIS SCREEN, and on no other by implication.**
 *
 * ⚠️ **THE GRANULARITY IS THE BOUND THAT KEEPS THIS COMPATIBLE WITH FD-23:** one movement's OWN
 * linked referral and the person it names. **Never a list of a person's referrals, never where else
 * they have been referred, never a count.** FD-23 protects disclosure of WHERE; this discloses no
 * place, no ward and no other episode.
 *
 * 🔴 **AND THIS IS NOT GRANDFATHERED PAST THE SEED. EVERY PATIENT IN THIS APP TODAY IS INVENTED.**
 * ⚠️ **The moment real data reaches it, rendering a name on a coordinator's board is a live privacy
 * decision that needs its own review. This ruling was made about synthetic data and says nothing
 * about real data.** **It will stop being obvious that these are not real people, and this comment
 * is where somebody should find that out.**
 *
 * **The three absences stay, and they are still three different facts.** A movement with no
 * referral, a referral that names nobody, and a referral naming somebody this system does not hold
 * are not the same situation, and a coordinator can act on the difference. **None is a blank and
 * none is the word "unknown".**
 *
 * ⚠️ **Measured on this seed: 24 referrals, 2 carrying a `patientId`, 2 movements carrying a
 * `referralId`, 0 reaching a person** — the two linked referrals are not the two pointed at. **So
 * the NAMED branch is unreachable from the seed and is tested with a hand-built fixture;
 * `RAISE_REFERRAL` links one raised live, so it is unreachable-from-the-seed, not dead.**
 */
export function personLine(movement: Movement, referrals: Referral[], patients: readonly Patient[]): string {
  const referral = referralForMovement(movement, referrals);
  if (referral === undefined) {
    return "No referral recorded.";
  }
  if (referral.patientId === undefined) {
    return "The referral names no person.";
  }
  const patient = patients.find((candidate) => candidate.id === referral.patientId);
  if (patient === undefined) {
    return "Person not held in this system.";
  }
  return patient.umrn ? `${patientDisplayName(patient)} · UMRN: ${patient.umrn}` : patientDisplayName(patient);
}

/** The six steps a coordinator reads, in order. Arrival is the end of the track, not a step. */
const STEPS: { stage: Movement["stage"]; label: string }[] = [
  { stage: "placement_requested", label: "Referred" },
  { stage: "destination_review", label: "Review" },
  { stage: "accepted_awaiting_bed", label: "Accepted" },
  { stage: "pulled", label: "Pulled" },
  { stage: "handover_ready", label: "Ready to move" },
  { stage: "moving", label: "Moving" },
];

const LEG_WORD: Record<string, string> = {
  Requested: "Requested",
  Accepted: "Accepted",
  "On the way to collect": "On the way to collect",
  Collected: "Collected",
  Arrived: "Arrived",
  Cancelled: "Cancelled",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={d.section}>
      <h3 className={d.sectionTitle}>{title}</h3>
      {children}
    </section>
  );
}

/**
 * Simplification mock-up (26 Nov 2026): Waiting opens a person in this drawer instead of its own
 * person panel. The page hands in what only it knows (why the person waits, the wards that could
 * take them) and its Escalate, which then records here rather than on the coordinator screen.
 */
export type MovementDrawerWaiting = {
  /** Why the person waits: shown under the status band. */
  lead: React.ReactNode;
  /** Wards not yet asked that could take the person, under "Wards asked". */
  wards?: React.ReactNode;
  /** Records the escalation from the drawer (Waiting's own write). */
  onEscalate?: () => void;
  /**
   * Audit four item 110: Waiting's foot "More" (Find a bed, Open on Home), so a laptop coordinator
   * reaches Home's Placement for this person as the phone's Waiting sheet does.
   */
  more?: React.ReactNode;
};

export function MovementDrawer({
  movement,
  now,
  units,
  referrals,
  patients,
  edAccessTargetMinutes,
  dispatch,
  onClose,
  onFocusMovement,
  onCheckIn,
  waiting,
  pager,
}: {
  movement: Movement | undefined;
  /** Audit four #31: the kit pager, "2 of 7", when the drawer was opened from a list. */
  pager?: DrawerPagerProps;
  /** Movements only (audit four item 11): opens the page's Check in drawer for a moving leg. */
  onCheckIn?: (movementId: string) => void;
  /** Set by Waiting: its lead, its candidate wards and its Escalate. */
  waiting?: MovementDrawerWaiting;
  /** Focuses this movement on the coordinator screen before its link opens (escalation lives there). */
  onFocusMovement?: (movementId: string) => void;
  now: Instant;
  /** Threaded from the screen for the same reason `units` is — one provider reader per screen. */
  referrals: Referral[];
  patients: readonly Patient[];
  /**
   * The LIVE units, threaded from the screen rather than read from the fixture, so the pop-up and
   * the board behind it name a ward from the same reducer state.
   */
  units: Unit[];
  /**
   * Coordinator-configured ED access target, threaded from the screen's `configuration` rather
   * than the module default (`tests/ward-configuration-read-sites.test.ts`).
   */
  edAccessTargetMinutes: number;
  /** The same store the board behind this pop-up reads from. */
  dispatch: WardCommandDispatch;
  onClose: () => void;
}) {
  // Audit four item 5: the flag is the phone's reason menu on every width; the reason stays
  // mandatory (item 37, 17 Sep 2026) because the menu is the reason. Undo on the toast removes it.
  const toast = useOptionalToast();
  const rejections = useOptionalWardFlowSelect("rejections")?.rejections ?? NO_REJECTIONS;
  const { run: runUrgentStep } = useUndoableStep({
    dispatch,
    requireConfirmation: true,
    rejections,
    now,
    routeRole: "coordinator",
    toast,
  });
  const router = useRouter();
  // Phone only: the tier uses the shared TierTile; desktop keeps its own pill (owner, 2026-10-11).
  const isPhone = useIsPhone();
  // The typed legal time's colour reads the user's own warning settings, as Waiting and Legal forms do.
  const thresholds = useDueSoonThresholds();
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;

  // INV-CM (14 Nov 2026): "Ward board" shows only when this desk may open that board.
  const canOpen = useCanOpenHref();
  const escalationGate = useRoleGate()("RECORD_ESCALATION");
  if (movement === undefined) return null;

  const open = isOpen(movement);
  const closure = movement.closure;
  const originEd = edById(movement.originEdId);
  const originLabel = movementOriginLabel(movement, originEd?.name);
  const originSite = originEd?.siteCode ? siteByCode(originEd.siteCode) : undefined;
  const accepted =
    movement.acceptedUnitId === undefined
      ? undefined
      : units.find((candidate) => candidate.id === movement.acceptedUnitId);
  const acceptedBoard = accepted && canOpen(`/bedchart/ward/${accepted.id}?view=grid`) ? accepted : undefined;
  const acceptedSite = accepted ? siteByCode(accepted.siteCode)?.name : undefined;
  // Owner, 26 Sept 2026: the patient's name, not the WF journey number. D-39: the UMRN.
  const subject = resolveSubjectPatient(movement, { patients, referrals });
  const titleId = `ward-movement-drawer-title-${movement.id}`;
  const recordHref = movementHref(movement.id);

  const step = movementNextStep(movement);
  const blocker = movement.blocker.trim();
  const hasBlocker = blocker !== "" && !BLOCKERS_MEANING_NOTHING_IS_BLOCKING.some((inactive) => inactive === blocker);

  // Wait against the configured access target, with the named 8 hour severe-pressure mark.
  // Item 2c (D-296): undefined when no ED arrival is recorded; the drawer then shows the words and
  // never draws or tones the wait past a limit.
  const waited = minutesInEdUntil(movement, closure ? closure.at : now);
  const waitTone: "danger" | "warning" | undefined =
    closure || waited === undefined
      ? undefined
      : waited >= edAccessTargetMinutes
        ? "danger"
        : waited >= ED_SEVERE_PRESSURE_WAIT_MINUTES
          ? "warning"
          : undefined;
  const waitWord =
    waited === undefined
      ? null
      : closure
        ? "in journey before it ended"
        : waitTone === "danger"
          ? `waited · over the ${splitDuration(edAccessTargetMinutes)} target`
          : waitTone === "warning"
            ? `over ${splitDuration(ED_SEVERE_PRESSURE_WAIT_MINUTES)}`
            : "waited";
  const severeMark = Math.min(100, (ED_SEVERE_PRESSURE_WAIT_MINUTES / edAccessTargetMinutes) * 100);

  // Transport: the leg's latest recorded step and when.
  const leg = movement.transport;
  const legState = transportLegWord(leg);
  // The time of the step the derived state names: a cancel or an arrival, not the step before it.
  const legAt = leg
    ? (leg.cancelledAt ?? leg.arrivedAt ?? leg.diversion?.at ?? leg.collectedAt ?? leg.enRouteAt ?? leg.acceptedAt)
    : undefined;
  const need = transportNeedState(movement);
  const via = leg
    ? `${leg.provider} · ${escortText(leg).toLowerCase()}`
    : need === "not_needed"
      ? "No transport needed"
      : movement.stage === "handover_ready"
        ? "Transport not booked"
        : "Transport not recorded";

  // Legal: the register title plus the typed expiry only, as typed. Never a computed limit (D5)
  // and never a countdown (D-93). The colour comes from the user's warning settings, always with
  // its words ("within 1h", "passed").
  const dueAt = currentLegalDueAt(movement);
  const standing = typedTimeStanding(movement, now, thresholds);
  const legalTone: WfTone | undefined = dueAt === undefined || closure || !standing.word ? undefined : standing.tone;
  const legalTitle = movement.legalForm
    ? legalFormName(movement.legalForm)
    : movement.legalStatus
      ? `${movement.legalStatus} · No legal form recorded`
      : "No legal form recorded";
  // A form a person recorded as ended has history, not a deadline (S-6, A1: never inferred).
  const legalWhen =
    dueAt === undefined
      ? movement.legalForm
        ? currentLegalPosition(movement).typedEndAt !== undefined
          ? "ended"
          : "no end time recorded"
        : ""
      : // Legal times only as typed (D-93): "ended 15:42 · passed", never a count.
        `${typedTimePhrase(dueAt, now, dayZero)}${standingSuffix(standing)}`;

  // Every ward ever asked: live requests, recorded declines and the accepting ward. A decline
  // removes the ward from the live list, so the live list alone would read "None yet".
  const declinedIds = new Set(movement.declines.map((decline) => decline.unitId));
  const askedIds = new Set([...movement.referredUnitIds, ...declinedIds]);
  if (movement.acceptedUnitId) askedIds.add(movement.acceptedUnitId);
  const asked = askedIds.size;
  const pending = movement.referredUnitIds.length;
  const wardsAsked = accepted
    ? asked <= 1
      ? "Accepted"
      : `${asked}, accepted`
    : asked === 0
      ? "None yet"
      : pending === 0
        ? `${asked}, all declined`
        : `${asked}, ${declinedIds.size} declined`;

  const escalations = escalationHistory(movement);
  const unitNameFor = (unitId: string) => wardLabel(unitId, units.find((unit) => unit.id === unitId)?.name);
  const hasRecord =
    movement.stageChanges.length > 0 ||
    askedIds.size > 0 ||
    waiting?.wards !== undefined ||
    escalations.length > 0 ||
    leg !== undefined;

  // Only an arrival completes the track. A movement that did not proceed keeps the stage it held.
  const currentStep =
    closure?.outcome === "arrived" || movement.stage === "arrived"
      ? STEPS.length
      : STEPS.findIndex((s) => s.stage === movement.stage);

  // Waiting's Escalate: offered while the person is not yet escalated, to a desk that may record it.
  const onEscalate = waiting?.onEscalate;
  const canEscalateHere =
    onEscalate !== undefined && open && movement.escalation === undefined && !escalationGate.never;
  const escalateButton = (filled: boolean) => (
    <button
      type="button"
      className={buttonClass({
        variant: filled && escalationGate.allowed ? "pri" : "sec",
        size: filled ? "md" : "sm",
        className: filled ? d.wide : undefined,
      })}
      {...escalationGate.buttonProps}
      onClick={() => {
        if (!escalationGate.allowed) return;
        onEscalate?.();
      }}
      data-testid={`delays-escalate-${movement.id}`}
      title="Escalate to State bed desk"
    >
      <Flag size={14} aria-hidden="true" />
      Escalate
      <span className="sr-only"> to State bed desk</span>
    </button>
  );
  // Simplification mock-up: one filled button in the foot. The next step leads; Escalate is the
  // filled one only when the next step is escalating or is someone else's to take.
  let escalateInRow = false;
  let nextAction: React.ReactNode = null;
  if (step && open) {
    if (step.kind === "escalate" && canEscalateHere) {
      nextAction = escalateButton(true);
    } else if (step.kind !== "wait") {
      const target = nextStepTarget(step, movement.id);
      escalateInRow = canEscalateHere;
      // "Open placement" so the next step never reads like the "Patient record" link beside it.
      const label =
        step.kind === "escalate" ? `${step.label} on ${target.where}` : `Open placement to ${step.label.toLowerCase()}`;
      nextAction = (
        <PatientPeekLink
          movementId={step.kind === "refer" ? movement.id : undefined}
          className={buttonClass({ variant: "pri", className: d.wide })}
          href={target.href}
          onClick={step.kind === "escalate" ? () => onFocusMovement?.(movement.id) : undefined}
        >
          {label}
          <ChevronRight size={14} aria-hidden="true" />
        </PatientPeekLink>
      );
    } else {
      nextAction = (
        <p className={d.waiting}>
          <StatusGlyph tone="neutral" size={9} />
          <span>
            Next: <strong>{step.label}</strong>, waiting on {step.owner}
          </span>
        </p>
      );
      if (canEscalateHere)
        nextAction = (
          <>
            {nextAction}
            {escalateButton(true)}
          </>
        );
    }
  } else if (canEscalateHere) {
    nextAction = escalateButton(true);
  }
  const edBoard =
    waiting && movement.originEdId && canOpen(edHref(movement.originEdId)) ? edHref(movement.originEdId) : undefined;

  // Movements redesign (1 Nov 2026): the useful buttons sit in one band pinned to the foot of the
  // pop-up, the next step first, so they never scroll away. The urgent flag's picker opens above them.
  // Simplification item 10: at most four buttons in the row (record, Escalate, Pull now, Flag); the
  // board links sit under More, or stand alone when only one applies.
  const moreLinks = [
    ...(edBoard ? [{ id: "ed-board", label: "ED board", icon: Hospital, href: edBoard }] : []),
    ...(acceptedBoard
      ? [
          {
            id: "ward-board",
            label: "Open ward",
            icon: BedSingle,
            href: `/bedchart/ward/${acceptedBoard.id}?view=grid`,
          },
        ]
      : []),
  ];
  const footer = (
    <div className={d.footBand}>
      {nextAction}
      {canEscalateHere && !escalationGate.allowed ? escalationGate.note : null}
      <div className={d.footRow}>
        <Link className={buttonClass({ variant: "ghost", size: "sm" })} href={recordHref}>
          <FileText size={14} aria-hidden="true" />
          Patient page
        </Link>
        {escalateInRow ? escalateButton(false) : null}
        {waiting?.more ?? null}
        {open ? <PullNowButton movement={movement} /> : null}
        {open ? (
          <Menu
            className={d.footMenu}
            label={movement.flaggedUrgent ? "Flagged urgent" : "Flag urgent because"}
            items={
              movement.flaggedUrgent
                ? [
                    { kind: "heading" as const, id: "flagged", label: "Leads the queue ahead of every tier" },
                    {
                      id: "unflag",
                      icon: Flag,
                      label: "Remove",
                      onSelect: () => clearUrgentFlag(dispatch, now, movement.id),
                    },
                  ]
                : [
                    { kind: "heading" as const, id: "flag", label: "Flag urgent because" },
                    ...URGENT_MARK_REASONS.map((reason) => ({
                      id: `flag-${reason}`,
                      label: changeReasonLabels[reason],
                      // Codex review (PR #1742): success and Undo show only once the command is accepted;
                      // a refused or unconfirmed flag says so instead of claiming the queue moved.
                      onSelect: () =>
                        runUrgentStep(flagUrgentEvent(now, movement.id, reason), {
                          success: `Flagged urgent: ${changeReasonLabels[reason]}`,
                          who: subject.formalName,
                          undo: (at) => clearUrgentEvent(at, movement.id),
                          undone: "Urgent flag removed",
                        }),
                    })),
                  ]
            }
            trigger={(props) => (
              <button
                type="button"
                {...props}
                className={buttonClass({ variant: "sec", size: "sm" })}
                data-flagged={movement.flaggedUrgent ? "true" : undefined}
                data-testid="ward-movement-drawer-urgent-toggle"
              >
                <Flag size={14} aria-hidden="true" />
                {movement.flaggedUrgent ? "Flagged urgent" : "Flag urgent"}
                <ChevronDown size={14} aria-hidden="true" />
              </button>
            )}
          />
        ) : null}
        {moreLinks.length === 1 ? (
          <Link className={buttonClass({ variant: "ghost", size: "sm" })} href={moreLinks[0].href}>
            {moreLinks[0].label}
          </Link>
        ) : moreLinks.length > 1 ? (
          <Menu
            className={d.footMenu}
            label="More for this movement"
            align="end"
            items={moreLinks.map((link) => ({
              id: link.id,
              label: link.label,
              icon: link.icon,
              onSelect: () => router.push(link.href),
            }))}
            trigger={(props) => (
              <button
                type="button"
                {...props}
                className={buttonClass({ variant: "ghost", size: "sm" })}
                data-testid="ward-movement-drawer-more"
              >
                More
                <ChevronDown size={14} aria-hidden="true" />
              </button>
            )}
          />
        ) : null}
      </div>
    </div>
  );

  if (isPhone) {
    return (
      <MovementPhoneSheet
        movement={movement}
        now={now}
        subject={subject}
        recordHref={recordHref}
        from={originEd ? `${originEd.siteCode} ED` : originLabel}
        to={accepted ? accepted.name : "Destination pending"}
        accepted={accepted}
        waited={waited}
        waitTone={waitTone}
        legalTitle={legalTitle}
        legalWhen={legalWhen}
        legalTone={legalTone}
        hasBlocker={hasBlocker && !closure}
        open={open}
        onClose={onClose}
        onFocusMovement={onFocusMovement}
        onCheckIn={onCheckIn}
        dispatch={dispatch}
        pager={pager}
      />
    );
  }

  return (
    <Sheet
      open
      onClose={onClose}
      labelledBy={titleId}
      placement="responsive-right"
      contentClassName={d.panel}
      bodyClassName={d.body}
      footer={footer}
      footerClassName={d.footer}
    >
      <div className={d.head} data-closed={closure ? "true" : undefined}>
        <div className={d.who}>
          <h2 id={titleId} className={d.name}>
            {subject.formalName} <span className="sr-only">— what is recorded</span>
          </h2>
          <p className={d.subline}>
            <span className={d.mono}>{subject.umrn}</span>
            <span className={d.trunc}>
              {" "}
              · {movement.cohort} · {movement.sex}
            </span>
            {movement.security === "Secure" ? (
              <Lock size={13} className={d.lock} aria-label="Needs a locked bed" />
            ) : null}
          </p>
        </div>
        {/* Audit four #31: the kit pager sits before the tier and Close, as in every kit drawer head. */}
        {pager ? <DrawerPager {...pager} /> : null}
        {isPhone ? (
          <TierTile
            tier={movement.urgency}
            label="Urgency tier"
            className={d.tierTile}
            data-tier={movement.urgency}
            title={`Urgency tier ${movement.urgency}`}
          />
        ) : (
          <span className={d.tier} data-tier={movement.urgency} title={`Urgency tier ${movement.urgency}`}>
            <span className="sr-only">Urgency tier </span>
            <span aria-hidden="true">T</span>
            {movement.urgency}
          </span>
        )}
        <button
          type="button"
          className={buttonClass({ variant: "sec", size: "sm", iconOnly: true })}
          onClick={onClose}
          aria-label="Close"
          data-sheet-autofocus="true"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>

      {closure ? (
        <p className={d.closed}>
          <StatusGlyph tone={closure.outcome === "arrived" ? "success" : "closed"} size={9} />
          <span className={d.trunc}>
            {closure.outcome === "arrived" ? "Arrived" : "Did not proceed"} {formatInstantWithDay(closure.at, now)} ·{" "}
            {closure.reason}
          </span>
        </p>
      ) : (
        <div className={d.status}>
          <p className={d.statusLine}>
            <StatusGlyph tone={movement.flaggedUrgent ? "danger" : "neutral"} size={9} />
            <strong>{movementStatusLabel(movement)}</strong>
            {legState && legAt !== undefined ? (
              <span className={d.trunc}>
                · {LEG_WORD[legState] ?? legState} <span className={d.mono}>{formatInstantWithDay(legAt, now)}</span>
              </span>
            ) : null}
            <span className={d.spacer} />
            {waitTone ? <StatusGlyph tone={waitTone} size={9} /> : null}
            <span className={d.waitValue}>
              {waited === undefined ? ED_ARRIVAL_NOT_RECORDED : splitDuration(waited)}
            </span>
            <span className={d.waitWord} data-tone={waitTone}>
              {waitWord}
            </span>
          </p>
          <span className={d.meter} data-tone={waitTone} aria-hidden="true">
            <i style={{ width: `${Math.min(100, ((waited ?? 0) / edAccessTargetMinutes) * 100).toFixed(0)}%` }} />
            <b style={{ left: `${severeMark.toFixed(1)}%` }} />
          </span>
          <span className={d.ticks} aria-hidden="true">
            <span>Opened {formatInstantWithDay(movement.openedAt, now)}</span>
            <span>{splitDuration(edAccessTargetMinutes)} target</span>
          </span>
        </div>
      )}

      {waiting ? waiting.lead : null}

      <MovementLoopChecks movement={movement} units={units} now={now} />

      <ol className={d.journeySteps} aria-label="Movement stage">
        {STEPS.map((s, index) => (
          <li
            key={s.stage}
            className={d.journeyStep}
            data-state={index < currentStep ? "done" : index === currentStep ? "current" : undefined}
            aria-current={index === currentStep ? "step" : undefined}
          >
            <span className={d.dot} aria-hidden="true" />
            <span className={d.stepLabel}>{s.label}</span>
          </li>
        ))}
      </ol>

      <div className={d.route}>
        <StatusGlyph tone="neutral" size={9} />
        <span className={d.place} title={originLabel}>
          {originEd ? `${originEd.siteCode} ED` : originLabel}
          {originSite ? <small>{originSite.name}</small> : null}
        </span>
        <span className={d.time}>{formatInstantWithDay(movement.openedAt, now)}</span>
        <span className={d.line} aria-hidden="true" />
        <span className={d.via}>
          <Ambulance size={14} aria-hidden="true" />
          <span className={d.trunc}>{via}</span>
        </span>
        <StatusGlyph tone={accepted ? "info" : "closed"} size={9} />
        <span className={d.place}>
          {accepted ? accepted.name : "Destination pending"}
          {acceptedSite ? <small>{acceptedSite}</small> : null}
        </span>
        <span className={d.time}>{closure ? formatInstantWithDay(closure.at, now) : ""}</span>
      </div>

      <div className={d.facts}>
        <p className={d.legal} data-tone={legalTone}>
          {legalTone ? <StatusGlyph tone={legalTone} size={9} /> : <FileText size={14} aria-hidden="true" />}
          <span className={d.legalText}>
            <strong>{legalTitle}</strong>
            {legalWhen ? ` · ${legalWhen}` : ""}
          </span>
        </p>
        <dl className={d.grid}>
          <div>
            <dt>Whose move</dt>
            <dd>{step ? step.owner : "Nobody, closed"}</dd>
          </div>
          <div>
            <dt>Owner</dt>
            <dd>{movement.owner.trim() || "Not recorded"}</dd>
          </div>
          <div>
            <dt>Transport</dt>
            <dd>
              {legState && legAt !== undefined
                ? `${LEG_WORD[legState] ?? legState} ${formatInstantWithDay(legAt, now)}`
                : legState
                  ? (LEG_WORD[legState] ?? legState)
                  : "Not recorded"}
            </dd>
          </div>
          {leg?.diversion ? (
            <div data-testid="ward-movement-drawer-new-destination">
              <dt>New destination</dt>
              <dd>{leg.diversion.newDestination ?? "Not recorded"}</dd>
            </div>
          ) : null}
          <div>
            <dt>CAD</dt>
            <dd className={d.mono} data-testid="ward-movement-drawer-cad">
              {/* CAD to follow (Josh, 27 Oct 2026): booked before the provider gave its number. */}
              {cadNumberToFollow(leg) ? (
                <>
                  <StatusGlyph tone="warning" size={9} /> {CAD_TO_FOLLOW}
                </>
              ) : (
                (leg?.cadNumber ?? "Not recorded")
              )}
            </dd>
          </div>
          <div>
            <dt>Wards asked</dt>
            <dd>{wardsAsked}</dd>
          </div>
          <div>
            <dt>Service</dt>
            <dd>{movementHealthService(movement) ?? "Not identified"}</dd>
          </div>
        </dl>
        <CrewClashLine journey={movement} now={now} className={d.text} testId="ward-movement-drawer-crew-clash" />
        {hasBlocker && !closure ? (
          <p className={d.blocker}>
            <StatusGlyph tone={waitTone === "danger" ? "danger" : "warning"} size={9} />
            <span className={d.trunc} title={movement.blocker}>
              {movement.blocker}
            </span>
          </p>
        ) : null}
      </div>

      {hasRecord ? (
        <div className={d.record}>
          {/* Simplification mock-up: no "Person" section (the head already says it), and a section
              with nothing recorded is left out rather than drawn as "None". */}
          {movement.stageChanges.length > 0 ? (
            <Section title="Movement">
              <ul className={d.list}>
                {[...movement.stageChanges].reverse().map((change) => (
                  <li key={`${change.at} ${change.to}`}>
                    <span className={d.mono}>{formatInstantWithDay(change.at, now)}</span>
                    <span
                      className={d.trunc}
                      title={`${change.from === undefined ? "Opened" : stageCopy[change.from].label} to ${stageCopy[change.to].label} · ${change.by}${change.reason === undefined ? "" : ` · ${change.reason}`}`}
                    >
                      {change.from === undefined ? "Opened" : stageCopy[change.from].label} to{" "}
                      {stageCopy[change.to].label}
                      {` · ${change.by}`}
                      {change.reason === undefined ? "" : ` · ${change.reason}`}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          {askedIds.size > 0 ? (
            <Section title="Wards asked">
              <ul className={d.list}>
                {[...askedIds].map((unitId) => {
                  const unit = units.find((candidate) => candidate.id === unitId);
                  const decline = movement.declines.findLast((entry) => entry.unitId === unitId);
                  const answer =
                    movement.acceptedUnitId === unitId
                      ? "Accepted"
                      : decline
                        ? decline.reason
                          ? `Declined, ${declineReasonLabels[decline.reason] ?? decline.reason}`
                          : "Declined"
                        : "No answer yet";
                  return (
                    <li key={unitId}>
                      <StatusGlyph
                        tone={movement.acceptedUnitId === unitId ? "success" : decline ? "closed" : "neutral"}
                        size={9}
                      />
                      <span className={d.trunc} title={`${wardLabel(unitId, unit?.name)} · ${answer}`}>
                        <strong>{wardLabel(unitId, unit?.name)}</strong> · {answer}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Section>
          ) : null}

          {/* From Waiting: the wards not yet asked that could take the person, and its onward links. */}
          {waiting?.wards ? <Section title="Could take them">{waiting.wards}</Section> : null}

          {escalations.length > 0 ? (
            <Section title="Escalation">
              {/* From Waiting: when, to whom, which wards were tried by name, and each earlier one. */}
              <ul className={d.list} data-testid="ward-movement-drawer-escalations">
                {[...escalations].reverse().map((entry) => (
                  <li key={entry.at}>
                    <span className={d.mono}>{formatInstantWithDay(entry.at, now)}</span>
                    <span>
                      {escalationSentence(entry)}
                      {entry.triedUnitIds.length === 0
                        ? " · no wards recorded as tried"
                        : ` · tried ${entry.triedUnitIds.map((unitId) => unitNameFor(unitId)).join(", ")}`}
                      {` · ${escalationNextLabel(entry.next, unitNameFor, (at) => formatInstantWithDay(at, now)).replace(/^\w/u, (first) => first.toLowerCase())}`}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          {leg !== undefined ? (
            <Section title="Transport leg">
              <p className={d.text}>
                {leg.provider}
                {` · ${escortText(leg).toLowerCase()}`}
                {leg.formRequired ? " · a form is required" : ""}
                {leg.acceptedAt === undefined ? "" : ` · accepted ${formatInstantWithDay(leg.acceptedAt, now)}`}
                {/* Closing-the-loop package B (24 Oct 2026): how long ago the transport was confirmed, and who booked it. */}
                {leg.acceptedAt === undefined ? "" : ` · ${confirmationAge(leg.acceptedAt, now, leg.provider)}`}
                {leg.bookedBy ? ` · booked by ${WARD_FLOW_ROLE_LABELS[leg.bookedBy.role]}` : ""}
              </p>
            </Section>
          ) : null}
        </div>
      ) : null}
    </Sheet>
  );
}

/**
 * v10 phone: the row opens a compact sheet, not the desktop pop-up. Name, UMRN and stage; From,
 * To, Waited and Legal; the barrier; the next step; Open record and the next step pinned in the
 * foot. Everything else lives on the movement record, one tap away.
 */
function MovementPhoneSheet({
  movement,
  now,
  subject,
  recordHref,
  from,
  to,
  accepted,
  waited,
  waitTone,
  legalTitle,
  legalWhen,
  legalTone,
  hasBlocker,
  open,
  onClose,
  onFocusMovement,
  onCheckIn,
  dispatch,
  pager,
}: {
  onCheckIn?: (movementId: string) => void;
  pager?: DrawerPagerProps;
  movement: Movement;
  now: Instant;
  dispatch: (event: WardFlowEvent) => void;
  subject: { formalName: string; umrn: string };
  recordHref: string;
  from: string;
  to: string;
  accepted: Unit | undefined;
  /** Undefined when no ED arrival time is recorded (item 2c). */
  waited: number | undefined;
  waitTone: "danger" | "warning" | undefined;
  legalTitle: string;
  legalWhen: string;
  /** Set when the RECORDED expiry has passed or is near (D5: a typed time, never a computed one). */
  legalTone: WfTone | undefined;
  hasBlocker: boolean;
  open: boolean;
  onClose: () => void;
  onFocusMovement?: (movementId: string) => void;
}) {
  // INV-CM (14 Nov 2026): "Ward board" shows only when this desk may open that board.
  const canOpen = useCanOpenHref();
  const acceptedBoard = accepted && canOpen(`/bedchart/ward/${accepted.id}?view=grid`) ? accepted : undefined;
  const router = useRouter();
  const step = open ? movementNextStep(movement) : undefined;
  const target = step && step.kind !== "wait" ? nextStepTarget(step, movement.id) : undefined;
  // Audit four item 11 (A3-13): a person whose leg is booked, en route or collected gets Check in in
  // the foot, for the same desks as the desktop row (those that may open Transport). It opens the
  // same Check in drawer, which holds Record check-in and its kept confirm; nothing is skipped.
  const leg = open ? transportLeg(movement.transport) : undefined;
  const checksIn =
    onCheckIn !== undefined &&
    canOpen(CHECK_IN_TRANSPORT_HREF) &&
    movement.transport?.acceptedAt !== undefined &&
    movement.transport.diversion === undefined &&
    (leg === "Accepted" || leg === "On the way to collect" || leg === "Collected");
  const closure = movement.closure;
  return (
    <PhoneSheet
      open
      onClose={onClose}
      title={subject.formalName}
      pager={pager}
      data-testid="ward-movement-phone-sheet"
      description={
        <span className={d.phSub}>
          <span className={d.phSubLine}>
            <span className={d.mono}>{subject.umrn}</span>
            {"\u00a0· "}
            {movement.cohort}
            {"\u00a0· "}
            {movement.sex}
          </span>
          <span className={d.phPills}>
            <TierTile tier={movement.urgency} label="Urgency tier" data-tier={movement.urgency} />
            <Badge tone={closure ? "neutral" : "info"} size="sm">
              {closure
                ? closure.outcome === "arrived"
                  ? "Arrived"
                  : "Did not proceed"
                : movementStatusLabel(movement)}
            </Badge>
          </span>
        </span>
      }
      secondary={{ label: "Patient page", onAction: () => router.push(recordHref) }}
      primary={
        checksIn
          ? {
              label:
                leg === "Accepted"
                  ? "On the way to collect"
                  : leg === "On the way to collect"
                    ? "Record collected"
                    : "Check in",
              onAction: () => onCheckIn?.(movement.id),
            }
          : step && target
            ? {
                label: step.label,
                onAction: () => {
                  if (step.kind === "escalate") onFocusMovement?.(movement.id);
                  router.push(target.href);
                },
              }
            : undefined
      }
    >
      <div className={d.phBody}>
        <dl className={d.phGrid}>
          <div>
            <dt>From</dt>
            <dd>{from}</dd>
          </div>
          <div>
            <dt>To</dt>
            <dd>{to}</dd>
          </div>
          <div>
            <dt>Waited</dt>
            <dd className={d.mono}>
              {waitTone ? <StatusGlyph tone={waitTone} size={9} /> : null}
              {waited === undefined ? ED_ARRIVAL_NOT_RECORDED : splitDuration(waited)}
            </dd>
          </div>
          <div>
            <dt>Legal</dt>
            <dd>
              {legalTone ? <StatusGlyph tone={legalTone} size={9} /> : null}
              {legalTitle}
              {/* The typed time sits in the cell, once, with or without a barrier (31 Oct 2026). */}
              {legalWhen ? (
                <span className={d.phLegalWhen} data-testid="ward-movement-phone-legal-expiry">
                  {legalWhen}
                </span>
              ) : null}
            </dd>
          </div>
        </dl>
        {closure ? (
          <div className={d.phBox}>
            <h3 className={d.phLabel}>Ended</h3>
            <p className={d.phLine}>
              <StatusGlyph tone={closure.outcome === "arrived" ? "success" : "closed"} size={9} />
              {formatInstantWithDay(closure.at, now)} · {closure.reason}
            </p>
          </div>
        ) : hasBlocker ? (
          <div className={d.phBox}>
            <h3 className={d.phLabel}>Held up</h3>
            <p className={d.phLine}>
              <StatusGlyph tone={waitTone === "danger" ? "danger" : "warning"} size={9} />
              <strong>{movement.blocker}</strong>
            </p>
            <p className={d.phMeta}>{stageCopy[movement.stage].label}</p>
          </div>
        ) : null}
        {/* Audit four item 5: the Next step box only when the foot has no filled step saying it. */}
        {step && (!target || checksIn) ? (
          <div className={d.phBox}>
            <h3 className={d.phLabel}>Next step</h3>
            <p className={d.phLine}>
              <strong>{step.label}</strong>
              <span className={d.phMetaInline}>· {step.owner}</span>
            </p>
          </div>
        ) : null}
        {open || acceptedBoard ? (
          <div className={d.phActions}>
            {acceptedBoard && !open ? (
              <Link
                href={`/bedchart/ward/${acceptedBoard.id}?view=grid`}
                className={buttonClass({ variant: "sec", size: "sm" })}
                title={`Open ${acceptedBoard.name} Bed board`}
              >
                <BedSingle size={14} aria-hidden="true" />
                Open ward
              </Link>
            ) : null}
            {open ? (
              <WithPullNowItem movement={movement}>
                {(pull) => (
                  <Menu
                    label="More for this movement"
                    align="end"
                    className={d.phMore}
                    items={[
                      ...(pull ? [pull] : []),
                      // Audit four item 5: Open ward sits with the other actions, under More.
                      ...(acceptedBoard
                        ? [
                            {
                              id: "open-ward",
                              icon: BedSingle,
                              label: `Open ${acceptedBoard.name}`,
                              onSelect: () => router.push(`/bedchart/ward/${acceptedBoard.id}?view=grid`),
                            },
                          ]
                        : []),
                      movement.flaggedUrgent
                        ? {
                            id: "unflag",
                            icon: Flag,
                            label: "Remove the urgent flag",
                            onSelect: () => clearUrgentFlag(dispatch, now, movement.id),
                          }
                        : { kind: "heading" as const, id: "flag", label: "Flag urgent because" },
                      ...(movement.flaggedUrgent
                        ? []
                        : URGENT_MARK_REASONS.map((reason) => ({
                            id: `flag-${reason}`,
                            label: changeReasonLabels[reason],
                            onSelect: () => flagUrgent(dispatch, now, movement.id, reason),
                          }))),
                    ]}
                    trigger={(props) => (
                      <button type="button" {...props} className={buttonClass({ variant: "ghost", size: "sm" })}>
                        <Ellipsis size={14} aria-hidden="true" />
                        More
                      </button>
                    )}
                  />
                )}
              </WithPullNowItem>
            ) : null}
          </div>
        ) : null}
      </div>
    </PhoneSheet>
  );
}
