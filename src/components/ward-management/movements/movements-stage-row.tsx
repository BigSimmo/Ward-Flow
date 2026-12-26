"use client";

// The Movements worklist row (StageRow) and the small pieces the screen draws beside it: the hero
// highlight stat, the phone group heading and the tier pill. Split out of movements-screen.tsx to
// keep that file under the line cap.
import { ageSexText, SameNameTag } from "@/components/ward-management/ward-tell-apart";
import { isEdOriginJourney, recordedEdDeparture } from "@/components/ward-management/ward-ed-presence";
import { PatientPeekLink } from "@/components/ward-management/patients/patient-peek-link";
import { currentLegalPosition, FORM_RECORDED_ENDED } from "@/components/ward-management/ward-legal-form-progression";
import Link from "next/link";
import { usePrintClock } from "@/components/ward-management/use-print-clock";
import { type Instant, splitDuration } from "@/components/ward-management/ward-clock";
import {
  movementHealthService,
  stageCopy,
  transportLeg,
  transportNeedState,
} from "@/components/ward-management/ward-derivations";
import { legalStatusFull, legalStatusShort } from "@/components/ward-management/ward-legal-forms";
import { typedTimePhrase } from "@/components/ward-management/legal-forms/legal-time-as-typed";
import { standingSuffix, typedTimeStanding } from "@/components/ward-management/legal-forms/legal-forms-view";
import {
  LegalMismatchBadge,
  LegalStatusChangedBadge,
  StatusesDifferBadge,
} from "@/components/ward-management/legal-mismatch-badge";
import { useDueSoonThresholds, useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import type { WardChipLevel } from "@/components/ward-management/ward-chip";
import { useEffect, useId, useRef } from "react";
import { edById } from "@/components/ward-management/ward-sites";
import { movementOriginLabel } from "@/components/ward-management/ward-movement-origin";
import type { Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import { escortBadge } from "@/components/ward-management/ward-model-movement-parts";
import type { Patient } from "@/components/ward-management/ward-patients";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { urgencyTierLabel } from "@/components/ward-management/ward-priority";
import { ED_SEVERE_PRESSURE_WAIT_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import { type MovementLegState } from "./movements-derivations";
import { nextStepWord } from "./movements-transport-now";
import { ArrowRight, Check, ChevronRight, Lock, Scale, X } from "lucide-react";
import {
  Badge,
  FormalName,
  SrOnly,
  StatusGlyph,
  TierTile,
  Timer,
  buttonClass,
  cx,
  durMinutes,
  type WfTone,
  useIsPhone,
} from "@/components/wf";
import { expectReviewDue, expectReviewTag } from "@/components/ward-management/ward-expect-review";
import { movementNextStep, nextStepTarget, type MovementNextStep } from "./movement-next-step";
import { useSenderPresentation } from "../ward-sender-presentation";
import { movementPresentation } from "../ward-partial-view-presenters";
import flow from "./movement-flow.module.css";
import legalRow from "./movements-stage-row.module.css";
import { movementHref } from "@/components/ward-management/shell/ward-facade";
import {
  LEG_STATE_LABEL,
  MS_PER_MINUTE,
  meaningfulBlocker,
  transportRouteLabels,
  movementProgressText,
} from "./movements-screen-helpers";
import { isConstantObservation, observationSummary } from "@/components/ward-management/ward-observation";
import { isNotVoluntary } from "@/components/ward-management/ward-legal-meaning";
import { Tooltip } from "@/components/wf/tooltip";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { refusalDeclines } from "@/components/ward-management/ward-waitlist";
import { arrivalTiming } from "@/components/ward-management/ward-arrival-timing";
import { ED_ARRIVAL_NOT_RECORDED, minutesInEdToDeparture } from "@/components/ward-management/ward-shared-figures";

/** The ED wait cue's words on a Movements row (P099): wait time, never a form deadline. */
const WAIT_FLAG_WORDS = { soon: "Long wait", over: "Over target" };

export function HighlightStat({
  label,
  value,
  tone,
  pressed,
  onToggle,
}: {
  label: string;
  value: number;
  tone?: WfTone;
  pressed: boolean;
  onToggle: () => void;
}) {
  // The persistent highlight is spoken too, not only drawn (it is no longer a pressed toggle). The
  // note sits outside the button, so the button's name stays "Tier 1 18".
  const highlightedNoteId = useId();
  return (
    // `data-testid` for D-b/D-f coverage: these whole-network figures must read the same with and
    // without a chosen service. The DOM reads label then value ("Tier 1 18"); CSS draws the number first.
    <>
      <button
        type="button"
        className={flow.highlight}
        aria-haspopup="dialog"
        data-highlighted={pressed ? "true" : undefined}
        aria-describedby={pressed ? highlightedNoteId : undefined}
        onClick={onToggle}
        data-testid="movements-day-metric"
      >
        <span className={flow.highlightFigure}>
          <span className={flow.highlightLabel}>
            {tone && value > 0 ? <StatusGlyph tone={tone} size={9} /> : null}
            {label}
          </span>
          <strong className={flow.highlightValue}>{value}</strong>
        </span>
      </button>
      {pressed ? (
        <span id={highlightedNoteId} className="sr-only">
          Highlighted in worklist
        </span>
      ) : null}
    </>
  );
}

/** Phone group heading: the title with a bare count beside it ("21", not "21 people"), then the longest wait. */
/**
 * Device audit, 11 Oct 2026: the phone worklist opens as stage headers with their counts, and one
 * tap on a header shows that stage's rows. A marked, opened or jumped-to row stays visible.
 */
export function PhoneGroupHeading({
  id,
  title,
  people,
  longestMinutes,
  open,
  onToggle,
}: {
  id: string;
  title: string;
  people: number;
  /** Audit item 10 (9 Nov 2026): the stage's longest wait, so a closed stage still says which needs you. */
  longestMinutes?: number;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className={flow.phGroupHead} data-ward-primitive="group-heading">
      <h3 className={flow.phGroupTitle}>
        <button
          type="button"
          className={flow.phGroupToggle}
          aria-expanded={open}
          data-testid={`movements-group-toggle-${id}`}
          onClick={onToggle}
        >
          <ChevronRight size={14} aria-hidden="true" className={flow.phGroupChevron} data-open={open} />
          <span className={flow.phGroupTitleText}>{title}</span>
          <span className={flow.phGroupCount}>
            {people}
            <span className="sr-only"> {people === 1 ? "person " : "people "}</span>
          </span>
          {longestMinutes !== undefined && Number.isFinite(longestMinutes) && longestMinutes > 0 ? (
            <span className={flow.phGroupLongest}>longest {durMinutes(longestMinutes)}</span>
          ) : null}
        </button>
      </h3>
    </div>
  );
}

/**
 * One patient's worklist row (Movements overhaul, option A): tier, patient, route, barrier and
 * legal, time waited and the one next step, on a single line. The whole record lives in the
 * pop-up the name opens; the chevron opens the Patient page. The tier word is kept for screen
 * readers, so every row still carries the same `urgencyTierLabel` every other screen uses.
 */
export function StageRow({
  movement,
  now,
  units,
  referrals = [],
  patients = [],
  accessTargetMinutes,
  reveal,
  consumeReveal,
  onOpenDetail,
  onFocusMovement,
  marked,
  selected,
  sameName = false,
  outlined = false,
  onCheckIn,
}: {
  movement: Movement;
  now: Instant;
  units: Unit[];
  referrals?: Referral[];
  patients?: readonly Patient[];
  /** The coordinator-configured ED access target, in minutes — Task 6 of the audit-wiring plan
   *  (2026-09-16). Required, not defaulted: the wait meter must never fall back to a bare 24h. */
  accessTargetMinutes: number;
  reveal: { id: string; request: number } | null;
  consumeReveal: (request: number) => boolean;
  onOpenDetail: (id: string) => void;
  /** Focuses a movement on the coordinator screen, where an escalation is recorded. */
  onFocusMovement: (id: string) => void;
  /** Matched by the search or the hero highlight. Marked rows are tinted, never filtered. */
  marked: boolean;
  selected: boolean;
  /** RR-03: somebody else on this list shares the surname. */
  sameName?: boolean;
  /** LE-11: only the first row waiting on the coordinator keeps an outlined button; the rest are quiet text. */
  outlined?: boolean;
  /** Item 77: the transport leg's next step on the row, opening the Check in drawer. */
  onCheckIn: (id: string) => void;
}) {
  const isPhone = useIsPhone();
  const thresholds = useDueSoonThresholds();
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  const { face, clockWithDay } = usePrintClock();
  const sender = useSenderPresentation();
  // INV-CM (14 Nov 2026): the ward name links to its Bed board only when this desk may open it.
  const canOpen = useCanOpenHref();
  const presentation = movementPresentation(movement, sender.movementFor(movement));
  const progressText = movementProgressText(presentation);
  const stepButton = buttonClass({ variant: outlined ? "sec" : "ghost", size: "sm" });
  const rowRef = useRef<HTMLLIElement>(null);
  const revealRequest = reveal?.id === movement.id ? reveal.request : null;
  useEffect(() => {
    // The screen owns consumption so a later grouping remount cannot replay an old jump.
    if (revealRequest === null || !rowRef.current || !consumeReveal(revealRequest)) return;
    rowRef.current?.focus({ preventScroll: true });
    rowRef.current?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  }, [revealRequest, consumeReveal]);
  const originEd = edById(movement.originEdId);
  const originLabel = movementOriginLabel(movement, originEd?.name);
  const { destinationLabel } = transportRouteLabels(movement, units);
  const blocker = meaningfulBlocker(movement);
  const healthService = movementHealthService(movement) ?? "Origin service not identified";

  /*
   * A closed movement is MARKED, never filtered (owner ruling 2026-09-05): the recorded outcome as
   * a chip, the recorded reason as its barrier, and a clock frozen at closure.
   */
  const closure = movement.closure;
  const closureState: { level: WardChipLevel; text: string } | null =
    closure === undefined
      ? null
      : closure.outcome === "arrived"
        ? { level: "routine", text: "Arrived" }
        : { level: "cancelled", text: "Did not proceed" };

  const clockEnd = closure ? closure.at : now;
  const patientInfo = resolveSubjectPatient(movement, { patients, referrals });

  // Legal line: register title plus the typed expiry only, as typed. Never a computed limit (D5)
  // and never a countdown (D-93). Its colour comes from the user's warning settings, always with
  // its words ("within 1h", "within 3h", "passed").
  // 1.1 (K1) and A1: the one current legal position. "Ended" only when a person recorded the end,
  // never guessed from a typed time that is no longer in force.
  const legal = currentLegalPosition(movement);
  const dueAt = legal.dueAt;
  const standing = typedTimeStanding(movement, now, thresholds);
  let legalTagTone: "danger" | "warn" | undefined = undefined;
  let legalText = "";
  // Movements redesign (1 Nov 2026): legal status has its own column. The short status leads
  // ("Form 3B", "Voluntary"); the typed time sits under it as typed, never a countdown (D-93).
  // The full form name is the cell's title.
  const legalShort = legalStatusShort(movement);
  const legalFull = legalStatusFull(movement);
  if (legal.form) {
    if (legal.ended) {
      // A person recorded the form ended: its typed expiry is history, not a deadline.
      legalText = FORM_RECORDED_ENDED;
    } else if (dueAt === undefined) {
      legalText = "No end time recorded";
    } else {
      if (standing.word) legalTagTone = standing.urgent ? "danger" : "warn";
      legalText = `${typedTimePhrase(dueAt, now, dayZero, face)}${standingSuffix(standing)}`;
    }
  } else if (isNotVoluntary(movement.legalStatus)) {
    legalTagTone = "warn";
    legalText = "No form recorded";
  }

  // Route second line: the transport leg when there is one, otherwise where the bed stands.
  const leg = movement.transport;
  const legState = transportLeg(leg);
  const need = transportNeedState(movement);
  let routeSub = "";
  if (leg && legState) {
    const stateLabel =
      legState === "Requested" ? "Requested" : (LEG_STATE_LABEL[legState as MovementLegState] ?? legState);
    routeSub = `${stateLabel}, ${leg.provider}${leg.escortRequired ? ` · ${escortBadge(leg).toLowerCase()}` : ""}`;
  } else if (movement.acceptedUnitId) {
    routeSub =
      movement.stage === "accepted_awaiting_bed"
        ? "Accepted, bed not pulled"
        : need === "not_needed"
          ? "Bed allocated · no transport needed"
          : need === "needed"
            ? "Bed allocated · no transport booked"
            : "Bed allocated";
  } else if (refusalDeclines(movement).length > 0) {
    routeSub = `${refusalDeclines(movement).length} decline${refusalDeclines(movement).length === 1 ? "" : "s"} recorded${
      movement.escalation ? " · escalated to State bed desk" : ""
    }`;
  } else {
    routeSub =
      movement.referredUnitIds.length > 0
        ? `${movement.referredUnitIds.length} ward${movement.referredUnitIds.length === 1 ? "" : "s"} asked`
        : "No ward yet";
  }

  // Item 2c (D-296): undefined when no ED arrival is recorded; the row shows the words, with no
  // timer, tone or meter past a limit.
  // N-10 (26 Dec 2026): it stops at the recorded departure, as the ED board does.
  const edClockEnd = Math.min(clockEnd, recordedEdDeparture(movement) ?? clockEnd);
  const waitedMinutes = minutesInEdToDeparture(movement, clockEnd);
  // N-09: the clock is named. A ward transfer or a community request has no ED clock.
  const clockWords = isEdOriginJourney(movement) ? "in ED" : "since the request";
  if (progressText && !movement.acceptedUnitId && !leg) routeSub = progressText;
  // ED wait cue, not a form deadline (P099, Josh 27 Oct 2026): "Long wait" from the named ED
  // severe-pressure default, "Over target" past the configured ED access target. No tier-specific
  // window is invented here.
  const waitThresholds = { dueSoon: ED_SEVERE_PRESSURE_WAIT_MINUTES, overdue: accessTargetMinutes };
  // Items 21, 25 and 48 (30 Nov 2026 rulings): a wait past the ED target is drawn in strong neutral,
  // as the Wait legend's Over 24h swatch is; red stays for legal-time alerts and expired pulls.
  const waitLength: "over" | "warning" | undefined =
    closure || waitedMinutes === undefined
      ? undefined
      : waitedMinutes >= waitThresholds.overdue
        ? "over"
        : waitedMinutes >= waitThresholds.dueSoon
          ? "warning"
          : undefined;
  const waitWord =
    waitedMinutes === undefined
      ? ""
      : closure
        ? "in journey before it ended"
        : waitLength === "over"
          ? WAIT_FLAG_WORDS.over
          : waitLength === "warning"
            ? WAIT_FLAG_WORDS.soon
            : clockWords;
  const barrierText = closure ? closure.reason : (blocker ?? stageCopy[movement.stage].label);
  const barrierTone: WfTone = closure
    ? "closed"
    : legalTagTone === "danger" || (movement.urgency === 1 && blocker)
      ? "danger"
      : blocker || legalTagTone
        ? "warning"
        : "neutral";
  const detailTitle = [
    healthService,
    `Owner: ${movement.owner.trim() || "Not recorded"}`,
    isConstantObservation(movement.observation) ? observationSummary(movement.observation) : null,
    movement.highAcuity ? "High acuity" : null,
  ]
    .filter(Boolean)
    .join(" · ");
  // Item 77 (Josh, 19 Dec 2026, built from mock-up 77): the step the Transport now panel offered
  // (Mark en route, Record collected, Check in) sits on the row, for those who may open Transport.
  const checkInWord =
    !closure && canOpen("/bedchart/transport/officer") && legState && legState !== "Requested"
      ? nextStepWord(legState as MovementLegState)
      : undefined;
  // Item 77: the booked, collected and arrived times the Transport now panel drew per leg, as a second line.
  const legTimes =
    leg && legState && legState !== "Requested"
      ? [
          leg.acceptedAt !== undefined ? `Booked ${clockWithDay(leg.acceptedAt, now)}` : "",
          leg.collectedAt !== undefined ? `Collected ${clockWithDay(leg.collectedAt, now)}` : "",
          leg.arrivedAt !== undefined ? `Arrived ${clockWithDay(leg.arrivedAt, now)}` : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : "";
  // F21: when the person is due at the ward, from the one arrival rule (`ward-arrival-timing.ts`): the
  // recorded time only, never a guess. "late" waits for the signed grace (60 minutes, D-221), as every
  // other screen does. A diverted person is not on the way, so nothing is said.
  const arrival = arrivalTiming(movement, now);
  const arrivalDue = arrival.state === "none" || arrival.state === "diverted" ? null : arrival.eta;
  const expectsArrival =
    !closure &&
    arrival.state === "none" &&
    leg?.arrivedAt === undefined &&
    (movement.stage === "handover_ready" || movement.stage === "moving");
  const arrivalLine =
    arrivalDue !== null ? (
      <span className={flow.eta}>
        Expected {clockWithDay(arrivalDue, now)}
        {arrival.state === "late" ? ", late" : ""}
      </span>
    ) : expectsArrival ? (
      "No arrival time yet"
    ) : null;
  // D-11: with no hold-up the row can only repeat its stage's own word, so it is small and grey. On a
  // tablet or laptop it sits on the route line, and the row is one line shorter.
  const repeatsStage = !closure && !blocker;
  const barrierLine = (
    <span
      className={closureState ? flow.sub : flow.barrier}
      data-repeat={repeatsStage ? "true" : undefined}
      title={barrierText}
    >
      {closureState ? null : <StatusGlyph tone={barrierTone} size={9} className={flow.barrierGlyph} />}
      <span className="sr-only">{closure ? "Closure note: " : blocker ? "Held up by: " : "Stage: "}</span>
      {barrierText}
      {isPhone && arrivalLine ? (
        repeatsStage ? (
          <> · {arrivalLine}</>
        ) : (
          <span className={flow.arrivalOwnLine}>{arrivalLine}</span>
        )
      ) : null}
    </span>
  );
  // D-275: the Home Flow row's plan-review flag shows here too, for the same people.
  const expectReview = closure ? null : expectReviewDue(movement, now);
  const recordedStep = movementNextStep(movement);
  let step: MovementNextStep | null = presentation.kind === "record" ? recordedStep : null;
  if (presentation.kind === "sender" && presentation.nextStep !== "none") {
    if (recordedStep?.kind === presentation.nextStep) step = recordedStep;
    else if (presentation.nextStep === "wait" || (presentation.nextStep === "pull" && !movement.acceptedUnitId))
      step = { kind: "wait", label: progressText!, owner: "" };
    else
      step = {
        kind: presentation.nextStep,
        label: { refer: "Ask wards", escalate: "Escalate", pull: "Pull the bed" }[presentation.nextStep],
        owner: "Coordinator",
      };
  }

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- the row click is a pointer shortcut, and its own button is the keyboard route
    <li
      ref={rowRef}
      tabIndex={-1}
      className={cx(flow.grid, flow.row)}
      data-ward-primitive="record-row"
      data-record-key={movement.id}
      data-revealed={revealRequest !== null ? "true" : undefined}
      data-highlight={marked ? "true" : undefined}
      data-selected={selected ? "true" : undefined}
      data-closed={closure ? "true" : undefined}
      data-tone={closure ? "neutral" : movement.urgency === 1 ? "danger" : "neutral"}
      aria-label={`Movement for ${patientInfo.formalName}`}
      onClick={(event) => {
        // The row is a large target for the pointer; the name button is the keyboard route.
        if ((event.target as HTMLElement).closest("a, button, input, select")) return;
        onOpenDetail(movement.id);
      }}
    >
      <span>
        <TierTile tier={movement.urgency} data-tier={movement.urgency} />
        <span className="sr-only">{urgencyTierLabel(movement.urgency)}</span>
      </span>
      <span className={flow.cell} title={detailTitle}>
        <span className={flow.line}>
          {movement.flaggedUrgent ? (
            <span title="Flagged urgent">
              <StatusGlyph tone="danger" size={9} />
              <span className="sr-only">Flagged urgent </span>
            </span>
          ) : null}
          <button
            type="button"
            className={flow.name}
            data-ward-primitive="record-id"
            onClick={() => onOpenDetail(movement.id)}
            // U43 (30 Nov 2026): the button's name is the person's name, the words it shows.
            data-movement-name=""
          >
            <FormalName name={patientInfo.formalName} />
          </button>
          <SameNameTag show={sameName} testId={`movement-row-same-name-${movement.id}`} />
          {movement.security === "Secure" ? (
            // FE-71 (26 Dec 2026): pointing at or tapping the padlock says what it means.
            <Tooltip content="Needs a locked bed" placement="top" presentationOnly>
              <button
                type="button"
                className={flow.lockTip}
                aria-label="Needs a locked bed"
                // The tap only opens the tip, never the row behind it.
                onClick={(event) => event.stopPropagation()}
              >
                <Lock size={13} className={flow.lock} aria-hidden="true" />
              </button>
            </Tooltip>
          ) : null}
        </span>
        <span className={flow.sub}>
          <span className="sr-only">UMRN </span>
          <span className={flow.mono}>{patientInfo.umrn}</span>
          {ageSexText(patientInfo.patient, dayZero, now)} · {movement.cohort}
          {!movement.owner.trim() ? " · No owner" : ""}
        </span>
      </span>
      <span className={flow.cell}>
        <span className={cx(flow.main, flow.route)}>
          <span className={flow.routeFrom} title={originLabel}>
            {originEd ? (
              <>
                <span aria-hidden="true">{`${originEd.siteCode} ED`}</span>
                <SrOnly>{originLabel}</SrOnly>
              </>
            ) : (
              originLabel
            )}
          </span>
          {movement.acceptedUnitId ? (
            <span className={flow.routeTo}>
              <ArrowRight size={12} className={flow.routeArrow} aria-hidden="true" />
              <SrOnly> to </SrOnly>
              {canOpen(`/bedchart/ward/${movement.acceptedUnitId}?view=grid`) ? (
                <Link
                  href={`/bedchart/ward/${movement.acceptedUnitId}?view=grid`}
                  className={flow.wardLink}
                  title={`Open ${destinationLabel} Bed board`}
                >
                  {destinationLabel}
                </Link>
              ) : (
                destinationLabel
              )}
            </span>
          ) : (
            <SrOnly>, no destination yet</SrOnly>
          )}
          {repeatsStage && !isPhone ? barrierLine : null}
        </span>
        <span className={flow.sub} title={routeSub}>
          {routeSub}
        </span>
        {legTimes || arrivalLine ? (
          <span
            className={flow.sub}
            title={legTimes || undefined}
            data-testid={`movement-row-leg-times-${movement.id}`}
          >
            {legTimes}
            {legTimes && arrivalLine ? " · " : null}
            {arrivalLine}
          </span>
        ) : null}
        {/* H-30 (5 Dec 2026): legal status changed after the transport was booked, or the bed pulled. */}
        <LegalStatusChangedBadge movement={movement} on={movement.transport ? "transport" : "bed"} />
      </span>
      <span className={flow.cell}>
        {closureState ? (
          <span className={flow.outcomeLine}>
            <span className={flow.outcome} data-outcome={closure?.outcome} data-ward-primitive="chip">
              {closure?.outcome === "arrived" ? (
                <Check size={12} aria-hidden="true" />
              ) : (
                <X size={12} aria-hidden="true" />
              )}
              {closureState.text}
            </span>
            {/* DA-140: a phone row has no Closed column, so the finish time sits beside the outcome. */}
            {isPhone && closure ? <span className={flow.outcomeTime}>{clockWithDay(closure.at, now)}</span> : null}
          </span>
        ) : null}
        {repeatsStage && !isPhone ? null : barrierLine}
        {expectReview ? (
          <Badge size="sm" tone="warning" className={flow.reviewTag}>
            {expectReviewTag(expectReview)}
          </Badge>
        ) : null}
      </span>
      <span className={flow.cell} title={legalFull}>
        <span className={flow.legal}>
          <Scale size={13} className={flow.legalIcon} aria-hidden="true" />
          <span className="sr-only">Legal status: </span>
          {legalShort}
        </span>
        {/* Third visual review (13 Dec 2026): the legal chips share one box, so a phone row places them
            on their own line under the stage, as before V2-50, rather than under the legal status. */}
        <span className={flow.legalFlags}>
          {/* R-LEGAL-4 (Josh, 14 Nov 2026): a recorded legal mismatch as a chip on the list. */}
          <LegalMismatchBadge movement={movement} />
          {/* H-32 (5 Dec 2026): the journey and the patient record hold different legal statuses. */}
          <StatusesDifferBadge movement={movement} patient={patientInfo.patient} />
        </span>
        {legalText ? (
          <span className={cx(flow.sub, legalRow.legalLine)} data-tone={legalTagTone}>
            {dueAt !== undefined && legalTagTone ? (
              <StatusGlyph
                tone={legalTagTone === "danger" ? "danger" : "warning"}
                size={9}
                className={legalRow.legalGlyph}
              />
            ) : null}
            {legalText}
          </span>
        ) : null}
      </span>
      <span className={flow.wait}>
        {waitedMinutes === undefined ? (
          // MOCK-UP FLOW-6: the words wrap inside the Waited column instead of running into Legal.
          <span className={flow.waitNone}>{ED_ARRIVAL_NOT_RECORDED}</span>
        ) : (
          <Timer
            at={movement.openedAt * MS_PER_MINUTE}
            now={edClockEnd * MS_PER_MINUTE}
            wholeMinutes
            direction="waiting"
            thresholds={
              closure
                ? undefined
                : { dueSoon: waitThresholds.dueSoon * MS_PER_MINUTE, overdue: waitThresholds.overdue * MS_PER_MINUTE }
            }
            hideFlagWord
            flagWords={WAIT_FLAG_WORDS}
            hideDirection
            overTone="neutral"
          />
        )}
        {/* Task 6 (2026-09-16): the meter reads the configured ED access target, never 24h. */}
        <span
          className={flow.meter}
          aria-hidden="true"
          title={
            waitedMinutes === undefined
              ? ED_ARRIVAL_NOT_RECORDED
              : `${splitDuration(waitedMinutes)} of ${splitDuration(accessTargetMinutes)}`
          }
        >
          <i style={{ width: `${Math.min(100, ((waitedMinutes ?? 0) / accessTargetMinutes) * 100).toFixed(0)}%` }} />
        </span>
        <span className="sr-only">{waitWord}</span>
        {clockWords === "in ED" ? null : <span className={flow.sub}>{clockWords}</span>}
      </span>
      <span className={flow.next}>
        {checkInWord ? (
          // Item 77: the Transport now panel's step button, now on the row it belongs to.
          <button
            type="button"
            className={stepButton}
            aria-haspopup="dialog"
            aria-label={`${checkInWord}, ${patientInfo.formalName}`}
            data-testid={`movement-row-check-in-${movement.id}`}
            onClick={() => onCheckIn(movement.id)}
          >
            {checkInWord}
          </button>
        ) : presentation.kind === "unavailable" ? (
          <span className={flow.nextOwner}>{progressText}</span>
        ) : step === null ? (
          <span className={flow.nextOwner}>{closure ? clockWithDay(closure.at, now) : ""}</span>
        ) : step.kind !== "wait" ? (
          <PatientPeekLink
            movementId={step.kind === "refer" ? movement.id : undefined}
            className={stepButton}
            href={nextStepTarget(step, movement.id).href}
            title={`${step.label} on ${nextStepTarget(step, movement.id).where}`}
            onClick={step.kind === "escalate" ? () => onFocusMovement(movement.id) : undefined}
          >
            {step.label}
          </PatientPeekLink>
        ) : (
          <>
            <span className={flow.nextLabel}>{step.label}</span>
            <span className={flow.nextOwner}>{step.owner}</span>
          </>
        )}
      </span>
      <Link
        className={buttonClass({ variant: "ghost", size: "sm", iconOnly: true, className: flow.review })}
        href={movementHref(movement.id)}
        aria-label={`Review patient ${patientInfo.formalName}`}
        title="Open the Patient page"
        // U43: the row and its next step are the keyboard's stops; this repeat leaves the tab order.
        tabIndex={-1}
      >
        <ChevronRight size={16} aria-hidden="true" />
      </Link>
    </li>
  );
}
