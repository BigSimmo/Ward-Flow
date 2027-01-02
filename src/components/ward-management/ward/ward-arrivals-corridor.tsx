"use client";

import { awaitingAfterExaminationDecision } from "@/components/ward-management/ward-after-examination";
import { EXAMINATION_OUTCOME_LABEL } from "@/components/ward-management/ward-legal-forms";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { patientHref } from "@/components/ward-management/shell/ward-patient-href";
import type { LateEntry } from "@/components/ward-management/ward-entered-late";
import { newDestinationLine } from "@/components/ward-management/ward-diversion-destination";
import { ReleasePulledBedSheet } from "@/components/ward-management/release-pulled-bed-sheet-lazy";

import { arrivalTimingPhrase } from "@/components/ward-management/ward-arrival-timing";
import { formatClockAmPmWithDay } from "@/components/ward-management/ward-clock-am-pm";
import { Clock, ArrowRight } from "lucide-react";
import Link from "next/link";
import React from "react";
import { ignoreUnavailableActivation, Button } from "@/components/wf";
import { MovementStatusSentence } from "@/components/ward-management/movement-status-sentence";
import styles from "./ward-arrivals-corridor.module.css";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { wardSafeRejectionReason } from "./ward-rejection-text";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import type {
  Unit,
  Movement,
  Rejection,
  TransportExceptionGap,
  TransportExceptionReason,
} from "@/components/ward-management/ward-model";
import { legalFormNowWords } from "@/components/ward-management/ward-legal-form-progression";
import { changeReasonLabels, type ReleasePullReason } from "@/components/ward-management/ward-change-reasons";
import {
  formatInstantWithDay,
  formatRemaining,
  minutesUntil,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { restrictionNotice, eligibilityWarning } from "@/components/ward-management/ward-derivations";
import { deliveredAwaitingWard } from "@/components/ward-management/ward-stage-copy";
const WARD_ACTION_REJECTION_LABELS: Record<string, string> = {
  ACCEPT_IN_PRINCIPLE: "Accept",
  PULL_PATIENT: "Pull the bed",
  PATIENT_ARRIVED: "Check-in",
  RELEASE_HELD_BED: "Release pulled bed",
  RELEASE_DIVERTED_BED: "Release pulled bed",
};
import { TransportExceptionDialog } from "@/components/ward-management/transport-exception-dialog";
import { arrivalGaps } from "@/components/ward-management/ward-transport-checks";
import { arrivalTransportFallbackLine, arrivalTransportTag } from "./ward-arrival-transport-words";
import {
  patientIdentityLine,
  resolveSubjectPatient,
  type ResolvedPatientInfo,
} from "@/components/ward-management/ward-patient-resolver";
import { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import { useRoleGate, useRouteRole } from "@/components/ward-management/ward-role-gate";
import { WardArrivalRecordLazy } from "./ward-arrival-record-lazy";
import { pullBlockedReason } from "./ward-pull-blocked";
import { waitingWithNoJourney } from "./ward-waiting-no-journey";
import { arrivalRecordedWords } from "./ward-coming-and-going-rows";
import type { BedItem } from "./ward-bed-tone";
import { ExtendHoldControl } from "@/components/ward-management/ward-extend-hold";
import { PULL_NO_LIMIT_RECORDED, releasePullReasonsFor } from "@/components/ward-management/ward-bed-hold";
import { observationSummary } from "@/components/ward-management/ward-observation";
import { leftOnTransfer } from "@/components/ward-management/ward-left-on-transfer";
import { originPlaceLabel } from "@/components/ward-management/ward-movement-origin";
import { ReadmissionFlag } from "@/components/ward-management/ward-readmission-flag";
import { wardCopyReadmission } from "@/components/ward-management/ward-readmission-copy";
import { WardArrivalCheck } from "./ward-arrival-check";
import type { ArrivalTimes } from "@/components/ward-management/arrival-identity-dialog";
import { crewArrivalTime } from "@/components/ward-management/ward-crew-arrival-time";

export { pullBlockedReason };

/** Audit 24-1 (B-09) / Audit 24-7 (CT-22): a second tap this soon after Pull a bed is the same
 *  double tap, so it never lands on the Release button that appears below. */
export const PULL_SECOND_TAP_GUARD_MS = 600;

/** Wall-clock milliseconds since a tap, read only inside event handlers and refs. */
function msSinceTap(tap: { at: number }): number {
  return Date.now() - tap.at;
}

function tapNow(): number {
  return Date.now();
}

interface WardArrivalsCorridorProps {
  unit: Unit;
  accepted: Movement[];
  /** D-704: every stay and journey, to name people waiting for a bed here with no journey. */
  admissions?: readonly Admission[];
  movements?: readonly Movement[];
  heldAfterStop?: Movement[];
  now: Instant;
  resolvePatientIdentity: (movementOrAdmission: Parameters<typeof resolveSubjectPatient>[0]) => ResolvedPatientInfo;
  releaseOpenFor: string | null | undefined;
  toggleRelease: (id: string) => void;
  releaseReason: ReleasePullReason | null | undefined;
  setReleaseReason:
    | React.Dispatch<React.SetStateAction<ReleasePullReason | undefined>>
    | ((reason: ReleasePullReason | undefined) => void);
  submitRelease: (event: React.FormEvent<HTMLFormElement>, movementId: string) => void;
  lastActionRejection: Rejection | null | undefined;
  dispatch: WardCommandDispatch;
  setCheckToken: React.Dispatch<React.SetStateAction<number>>;
  priorRejectionCountRef: React.MutableRefObject<number>;
  rejections: Rejection[];
  overrideReasonForm: (movementId: string) => React.ReactNode;
  onPullPatient?: (movementId: string, unitId: string) => void;
  /** The ward's beds, so the arrival toast can name the bed (U6). Left out, it names none. */
  beds?: readonly BedItem[];
}

export function WardArrivalsCorridor({
  unit,
  accepted,
  admissions = [],
  movements = [],
  heldAfterStop = [],
  now,
  resolvePatientIdentity,
  releaseOpenFor,
  toggleRelease,
  releaseReason,
  setReleaseReason,
  submitRelease,
  lastActionRejection,
  dispatch,
  setCheckToken,
  priorRejectionCountRef,
  rejections,
  overrideReasonForm,
  onPullPatient,
  beds = [],
}: WardArrivalsCorridorProps) {
  const waitingNoJourney = waitingWithNoJourney(unit.id, admissions, movements, resolvePatientIdentity);
  // Audit r1 item 4: the journey whose arrival is waiting on the fit to travel warning.
  const [arriveCheckId, setArriveCheckId] = React.useState<string | null>(null);
  // Walk-through WT-11: an arrival with nothing open still checks the name and UMRN first.
  const [arriveConfirmId, setArriveConfirmId] = React.useState<string | null>(null);
  const arriveCheckMovement = accepted.find((movement) => movement.id === arriveCheckId);
  const arriveConfirmMovement = accepted.find((movement) => movement.id === arriveConfirmId);
  // Audit 1, Josh 20 Oct (CS-07): releasing a stopped transport's held bed asks first, naming the person.
  const [releaseHeldId, setReleaseHeldId] = React.useState<string | null>(null);
  const releaseHeldMovement = heldAfterStop.find((movement) => movement.id === releaseHeldId);
  // Audit 24-7 (CT-07): releasing a diverted journey's bed ends the journey, so it asks first too.
  const [releaseDivertedId, setReleaseDivertedId] = React.useState<string | null>(null);
  const releaseDivertedMovement = accepted.find((movement) => movement.id === releaseDivertedId);
  // Kept per person, so one failed release never hides another person's. Each remembers the screen's
  // last rejection when the release began, so only a rejection from this attempt replaces it.
  const [releaseFailures] = React.useState<
    Readonly<Record<string, { text: string; priorRejectionId: string | undefined }>>
  >({});
  // Simplification R1 (mock-up): a release now runs in the shared sheet, which says a refusal on
  // its toast, so `releaseFailures` only keeps notes a later save answer may still add.
  const releaseFailureNote = (movementId: string) => {
    const failure = releaseFailures[movementId];
    if (!failure) return null;
    // The card already shows a rejection this attempt raised; an earlier one never hides the new failure.
    const shownByScreen =
      lastActionRejection?.movementId === movementId && lastActionRejection.id !== failure.priorRejectionId;
    return shownByScreen ? null : (
      <p className={styles.rejectionNote} role="alert" data-testid={`ward-release-failure-${movementId}`}>
        {failure.text}
      </p>
    );
  };
  // Audit 24-1 (B-09) / Audit 24-7 (CT-22): after Pull a bed the button goes and a "Bed pulled" status
  // line takes its place (focus stays on the arrival, DA-11), so a second tap within the guard is
  // ignored by Release.
  const pullTapRef = React.useRef<{ movementId: string; at: number } | null>(null);
  const isSecondTapAfterPull = (movementId: string) => {
    const tap = pullTapRef.current;
    return tap !== null && tap.movementId === movementId && msSinceTap(tap) < PULL_SECOND_TAP_GUARD_MS;
  };
  // CS-07: Confirm arrival goes through the undo-offering step, so a mis-tap can be taken back
  // (`UNDO_TRANSPORT_STEP`). A refusal is still said inline by the card, as before.
  const routeRole = useRouteRole();
  const canOpenHref = useCanOpenHref();
  // Untested-537 INV-ACTION-146/147: the two stopped or diverted bed releases follow this desk's own
  // role, so a desk the rules leave out (the site bed manager) is not handed a release it may not make.
  const roleGate = useRoleGate();
  const { run: runStep } = useUndoableStep({ dispatch, rejections, now, routeRole });
  const confirmArrival = (
    movement: Movement,
    exception?: { gaps: TransportExceptionGap[]; reason: TransportExceptionReason },
    /**
     * D-339 item 3: the typed real time of an arrival, when one was typed, or the time the ward
     * confirmed when shown the crew's recorded arrival (R2-7-17).
     */
    late: LateEntry & Pick<ArrivalTimes, "arrivalTime"> = {},
    /** MR-21: the bed chosen for someone with none pulled. */
    bedNumber?: number,
  ) => {
    priorRejectionCountRef.current = rejections.length;
    const unitId = unit.id;
    runStep(
      {
        type: "PATIENT_ARRIVED",
        role: "ward",
        now,
        movementId: movement.id,
        actingUnitId: unitId,
        ...(exception ? { exception } : {}),
        ...late,
        ...(bedNumber === undefined ? {} : { bedNumber }),
      },
      {
        success: arrivalRecordedWords(resolvePatientIdentity(movement).formalName, movement, beds, bedNumber),
        who: resolvePatientIdentity(movement).formalName,
        undo: (at) => ({
          type: "UNDO_TRANSPORT_STEP",
          role: "ward",
          now: at,
          movementId: movement.id,
          actingUnitId: unitId,
        }),
        refusalShownInline: true,
      },
    );
    setCheckToken((t) => t + 1);
  };
  return (
    <section aria-label="Coming in" className={styles.corridorWrap}>
      <div className={styles.panelHead}>
        <div className={styles.headingGroup}>
          <h2 className={styles.title}>Coming in</h2>
        </div>
        <span className={`${styles.statusTag} ${styles.modeTagCompact}`} data-type="mode">
          {accepted.length + waitingNoJourney.length} coming in
        </span>
      </div>

      {accepted.length + waitingNoJourney.length === 0 ? (
        <p className={styles.placeholder}>Nobody accepted, pulled or en route to {unit.name}.</p>
      ) : (
        <div className={styles.inboundStream}>
          {accepted.map((movement) => {
            const patientInfo = resolvePatientIdentity(movement);
            const recordHref = patientInfo.patient ? patientHref(patientInfo.patient.id) : undefined;
            const eta = movement.arrivalDetails?.estimatedArrivalAt;
            const timingPhrase = arrivalTimingPhrase(movement, now);
            const notice = restrictionNotice(movement, unit);
            const eligibilityIssue = eligibilityWarning(movement, unit, now);
            const readmission = wardCopyReadmission(movement);
            const canPull = movement.stage === "accepted_awaiting_bed";
            const blocked = canPull ? pullBlockedReason(movement, unit, patientInfo.displayName) : undefined;
            const canRelease = movement.stage === "pulled" && movement.transport === undefined;
            const liveTransportJob = movement.transport !== undefined && movement.transport.cancelledAt === undefined;
            const noTransportNeeded =
              (movement.transportNeed?.needed ?? movement.transport?.needed) === false &&
              !liveTransportJob &&
              movement.transport?.collectedAt === undefined;
            const canArrive =
              movement.acceptedUnitId === unit.id &&
              (movement.stage === "moving" ||
                movement.transport?.collectedAt !== undefined ||
                (noTransportNeeded && (movement.stage === "pulled" || movement.stage === "handover_ready")));
            const arriveBlocked = movement.transport?.diversion
              ? `${patientInfo.displayName} was diverted; release the pulled bed rather than recording arrival.`
              : leftOnTransfer(movement)
                ? undefined
                : noTransportNeeded
                  ? movement.stage === "pulled" || movement.stage === "handover_ready"
                    ? undefined
                    : `${patientInfo.displayName} needs their bed pulled before an arrival can be recorded.`
                  : movement.stage !== "moving" || movement.transport?.collectedAt === undefined
                    ? `${patientInfo.displayName} cannot be marked arrived before the patient has been collected.`
                    : undefined;
            const canCancel =
              movement.transport !== undefined &&
              movement.transport.cancelledAt === undefined &&
              movement.transport.collectedAt === undefined &&
              movement.transport.arrivedAt === undefined &&
              !leftOnTransfer(movement);
            const releaseOpen = releaseOpenFor === movement.id;

            // Determine Stepper Stage (0 to 3)
            let stepIndex = 0;
            if (movement.stage === "pulled" || movement.stage === "handover_ready") stepIndex = 1;
            if (movement.stage === "moving" || movement.transport?.collectedAt !== undefined) stepIndex = 2;
            if (movement.stage === "arrived" || deliveredAwaitingWard(movement)) stepIndex = 3;

            return (
              <article
                key={movement.id}
                id={`ward-arrival-${movement.id}`}
                className={styles.inboundCard}
                data-state={canPull ? "warn" : canArrive ? "good" : "accent"}
                data-testid={`ward-accepted-${movement.id}`}
                data-held-form={`movement:${movement.id}`}
              >
                {/* Column 1: Patient Demographics & Legal Status */}
                <div className={styles.patientMeta}>
                  <div className={styles.patientHeaderRow}>
                    {/* R2-13-03: the name opens the patient page, as on the ward's Home. */}
                    <span className={styles.patientName}>
                      {/* A-F8: the name opens the record, where transport is booked. */}
                      {recordHref && canOpenHref(recordHref) ? (
                        <Link href={recordHref} className={styles.patientLink}>
                          {patientInfo.formalName}
                        </Link>
                      ) : (
                        patientInfo.formalName
                      )}
                    </span>
                    {patientInfo.umrn ? <span className={styles.patientUmrn}>UMRN: {patientInfo.umrn}</span> : null}
                  </div>
                  <div className={styles.patientOrigin}>
                    <ArrowRight size={13} strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      Origin: <strong>{originPlaceLabel(movement)}</strong>
                    </span>
                  </div>
                  <div className={styles.tagCluster}>
                    {/* 1.1 and 1.7: the one current legal position ("Form 3B", or "Form 3B ended").
                        D-187 item 4 (Q25): the status exactly as recorded. A form on file never
                        makes the person "involuntary"; that word shows only when the recorded
                        status says it. */}
                    {legalFormNowWords(movement) ? (
                      <span className={styles.statusTag} data-type="legal">
                        {legalFormNowWords(movement)}, {movement.legalStatus || "status not recorded"}
                      </span>
                    ) : movement.legalStatus ? (
                      <span className={styles.statusTag} data-type="legal">
                        {movement.legalStatus}
                      </span>
                    ) : null}
                    {awaitingAfterExaminationDecision(movement) ? (
                      <span className={styles.statusTag} data-type="legal">
                        {EXAMINATION_OUTCOME_LABEL.revoked}
                      </span>
                    ) : null}
                    {/* Audit A1-5: only an observation level somebody recorded, never one read from
                        the bed's security. General is the ordinary level, so it carries no tag. */}
                    {movement.observation.level !== "general" ? (
                      <span className={styles.statusTag} data-type="acuity">
                        {observationSummary(movement.observation)}
                      </span>
                    ) : null}
                    {movement.highAcuity ? (
                      <span className={styles.statusTag} data-type="acuity">
                        High-acuity nursing
                      </span>
                    ) : null}
                    <span className={styles.statusTag} data-type="mode">
                      {arrivalTransportTag(movement)}
                    </span>
                    {/* D-80: the ward's copy carries the flag once it has accepted the person. */}
                    {readmission ? (
                      <ReadmissionFlag
                        flag={readmission}
                        wardCopy
                        testId={`ward-accepted-readmission-${movement.id}`}
                      />
                    ) : null}
                  </div>
                  <WardArrivalRecordLazy movement={movement} unit={unit} />
                  {notice ? (
                    <span
                      className={notice.level === "voluntary_on_locked" ? styles.noticeProminent : styles.notice}
                      data-testid={`ward-restriction-notice-${movement.id}`}
                      data-level={notice.level}
                    >
                      {notice.text}
                    </span>
                  ) : null}
                  {eligibilityIssue ? (
                    <span
                      className={styles.noticeProminent}
                      data-testid={`ward-eligibility-warning-${movement.id}`}
                      data-level={eligibilityIssue.level}
                    >
                      {/* U6 (friction review, 30 Nov 2026): when the only unmet check is a free bed,
                          the card says the Pull the bed reason once, in the ward's words. */}
                      {blocked !== undefined &&
                      eligibilityIssue.failedGates.every((gate) => gate.gate === "allocatable_bed")
                        ? blocked
                        : eligibilityIssue.text}
                    </span>
                  ) : null}
                </div>

                {/* Column 2: Corridor Transit Stepper */}
                <div className={styles.stepperWrap}>
                  <div className={styles.stepperLabelRow}>
                    <MovementStatusSentence movement={movement} now={now} />
                    <span className={styles.statusTag} data-type={canPull ? "acuity" : "mode"}>
                      {/* D-221: the one arrival-timing phrase every desk shows. */}
                      {timingPhrase
                        ? timingPhrase
                        : eta !== undefined
                          ? `ETA ${formatClockAmPmWithDay(eta, now)}`
                          : movement.transport?.estimatedAt !== undefined &&
                              movement.transport.cancelledAt === undefined
                            ? // R-MOVE-12: the booking's own time, until the ward sets an ETA.
                              `ETA ${formatClockAmPmWithDay(movement.transport.estimatedAt, now)} (booking)`
                            : canPull
                              ? "Waiting for the ward to pull"
                              : "No arrival time yet"}
                    </span>
                  </div>
                  <div className={styles.corridorTrack}>
                    <div
                      className={styles.trackStep}
                      data-filled={stepIndex >= 0}
                      data-current={stepIndex === 0}
                      title="Accepted, awaiting bed"
                    />
                    <div
                      className={styles.trackStep}
                      data-filled={stepIndex >= 1}
                      data-current={stepIndex === 1}
                      title="Bed pulled or transport booked"
                    />
                    <div
                      className={styles.trackStep}
                      data-filled={stepIndex >= 2}
                      data-current={stepIndex === 2}
                      title="In transit"
                    />
                    <div
                      className={styles.trackStep}
                      data-filled={stepIndex >= 3}
                      data-current={stepIndex === 3}
                      title="At the ward"
                    />
                  </div>
                  <div className={styles.corridorSubtext}>
                    <Clock size={12} strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {movement.stage === "pulled" && movement.pullExpiresAt !== undefined
                        ? `Bed pull ${formatRemaining(minutesUntil(movement.pullExpiresAt, now))}`
                        : movement.stage === "pulled"
                          ? `Bed pull · ${PULL_NO_LIMIT_RECORDED}` // D-187 (F-46)
                          : deliveredAwaitingWard(movement) && movement.transport?.arrivedAt !== undefined
                            ? `Arrived at ward at ${formatInstantWithDay(movement.transport.arrivedAt, now)}, check in`
                            : movement.transport?.diversion !== undefined
                              ? `Diverted at ${formatInstantWithDay(movement.transport.diversion.at, now)}. ${newDestinationLine(movement.transport.diversion)}`
                              : movement.transport?.collectedAt !== undefined
                                ? `Collected from ${movement.originUnitId === undefined ? "ED" : "the sending ward"} at ${formatInstantWithDay(movement.transport.collectedAt, now)}`
                                : movement.sendingWardLeftAt !== undefined
                                  ? `Left the sending ward at ${formatInstantWithDay(movement.sendingWardLeftAt, now)}`
                                  : arrivalTransportFallbackLine(movement)}
                    </span>
                  </div>
                </div>

                {/* Column 3: Bed Assignment & Immediate Intake Actions */}
                <div className={styles.corridorActions}>
                  {canPull ? (
                    <div>
                      <Button
                        variant="pri"
                        size="md"
                        data-placement-action
                        disabledReason={blocked}
                        reasonDisplay="tooltip"
                        type="button"
                        data-testid={`ward-pull-${movement.id}`}
                        className={styles.fullWidth}
                        onClick={
                          blocked
                            ? ignoreUnavailableActivation
                            : () => {
                                pullTapRef.current = { movementId: movement.id, at: tapNow() };
                                if (onPullPatient) {
                                  onPullPatient(movement.id, unit.id);
                                } else {
                                  priorRejectionCountRef.current = rejections.length;
                                  setCheckToken((t) => t + 1);
                                }
                              }
                        }
                      >
                        Pull the bed
                      </Button>
                      {blocked ? (
                        <span id={`ward-pull-unavailable-${movement.id}`} className="sr-only">
                          {blocked}
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  {canArrive ? (
                    <div>
                      <Button
                        variant="pri"
                        size="md"
                        type="button"
                        data-testid={`ward-confirm-arrival-${movement.id}`}
                        disabledReason={arriveBlocked}
                        reasonDisplay="tooltip"
                        className={styles.fullWidth}
                        onClick={
                          arriveBlocked
                            ? ignoreUnavailableActivation
                            : () => {
                                // Audit r1 item 4: no transport leg and fit to travel open warns, never blocks.
                                if (arrivalGaps(movement).length > 0) setArriveCheckId(movement.id);
                                else setArriveConfirmId(movement.id);
                              }
                        }
                      >
                        {/* U6 (friction review, 30 Nov 2026): the dialog's own words. */}
                        Check in
                      </Button>
                      {arriveBlocked ? (
                        <span id={`ward-confirm-arrival-unavailable-${movement.id}`} className="sr-only">
                          {arriveBlocked}
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Feature 11: more time on the hold, beside the hold's countdown. */}
                  {movement.stage === "pulled" ? (
                    <ExtendHoldControl movement={movement} dispatch={dispatch} rejections={rejections} now={now} />
                  ) : null}

                  {canRelease ? (
                    <div>
                      {/* Audit 24-1 (B-09): this line takes Pull a bed's place, so Release sits below it. */}
                      <p role="status" className={styles.cancelNote} data-testid={`ward-pulled-status-${movement.id}`}>
                        Bed pulled for {patientIdentityLine(patientInfo)}.
                      </p>
                      <button
                        type="button"
                        data-testid={`ward-release-pull-toggle-${movement.id}`}
                        aria-expanded={releaseOpen}
                        className={`${styles.btnCorridorPull} ${styles.btnCorridorSec} ${styles.fullWidth}`}
                        onClick={() => {
                          if (isSecondTapAfterPull(movement.id)) return;
                          toggleRelease(movement.id);
                        }}
                      >
                        Release the pulled bed
                      </button>
                    </div>
                  ) : null}

                  {movement.transport?.diversion !== undefined &&
                  movement.admissionId !== undefined &&
                  movement.acceptedUnitId === unit.id
                    ? (() => {
                        const divertedGate = roleGate("RELEASE_DIVERTED_BED", movement.id);
                        return divertedGate.never ? null : (
                          <div>
                            <button
                              type="button"
                              data-testid={`ward-release-diverted-bed-${movement.id}`}
                              className={`${styles.btnCorridorPull} ${styles.btnCorridorSec} ${styles.fullWidth}`}
                              {...divertedGate.buttonProps}
                              onClick={() => {
                                if (divertedGate.allowed) setReleaseDivertedId(movement.id);
                              }}
                            >
                              Release the pulled bed
                            </button>
                            {divertedGate.note}
                          </div>
                        );
                      })()
                    : null}

                  {canRelease && releaseOpen ? (
                    <form
                      onSubmit={(e) => submitRelease(e, movement.id)}
                      data-testid={`ward-release-pull-${movement.id}`}
                      className={styles.releaseForm}
                    >
                      <label className={styles.releaseLabel} htmlFor={`ward-release-pull-reason-${movement.id}`}>
                        Reason for releasing the pulled bed for {patientInfo.displayName}
                      </label>
                      <select
                        id={`ward-release-pull-reason-${movement.id}`}
                        required
                        className={`${styles.selectInput} ${styles.releaseSelect}`}
                        value={releaseReason ?? ""}
                        onChange={(e) => setReleaseReason(e.target.value as ReleasePullReason)}
                      >
                        <option value="" disabled>
                          Choose a reason
                        </option>
                        {releasePullReasonsFor(movement, now).map((reason) => (
                          <option key={reason} value={reason}>
                            {changeReasonLabels[reason]}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        disabled={!releaseReason}
                        title={!releaseReason ? "Choose a reason before confirming release" : undefined}
                        className={`${styles.btnCorridorPull} ${styles.releaseSubmit}`}
                      >
                        Confirm release
                      </button>
                    </form>
                  ) : null}

                  {lastActionRejection?.movementId === movement.id ? (
                    <p
                      className={styles.rejectionNote}
                      role="alert"
                      data-testid={`ward-action-rejection-${movement.id}`}
                    >
                      {WARD_ACTION_REJECTION_LABELS[lastActionRejection.attempted] ?? lastActionRejection.attempted} not
                      recorded: {wardSafeRejectionReason(lastActionRejection.reason)}
                    </p>
                  ) : null}
                  {releaseFailureNote(movement.id)}

                  {overrideReasonForm(movement.id)}

                  {canCancel ? (
                    <p className={styles.cancelNote} data-testid="ward-cancel-transport-unavailable">
                      This ward cannot cancel a transport it did not book. Ask the sending emergency department or the
                      bed coordinator.
                    </p>
                  ) : null}
                </div>
              </article>
            );
          })}
          {waitingNoJourney.map((stay) => {
            const patient = resolvePatientIdentity(stay);
            return (
              <article key={stay.id} className={styles.inboundCard} data-testid={`ward-waiting-no-journey-${stay.id}`}>
                <div className={styles.patientMeta}>
                  <div className={styles.patientHeaderRow}>
                    <span className={styles.patientName}>{patient.formalName}</span>
                    {patient.umrn ? <span className={styles.patientUmrn}>UMRN: {patient.umrn}</span> : null}
                  </div>
                </div>
                <div className={styles.stepperWrap}>
                  <div className={styles.stepperLabelRow}>
                    <span>
                      Stage: <strong>Waiting for a bed</strong>
                    </span>
                  </div>
                  <div className={styles.corridorSubtext}>
                    <Clock size={12} strokeWidth={1.75} aria-hidden="true" />
                    <span>Start time not recorded</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {heldAfterStop.length > 0 ? (
        <section aria-label="Stopped transports awaiting bed release" className={styles.heldSection}>
          <h3>Transport stopped — release pulled bed</h3>
          {heldAfterStop.map((movement) => {
            const patient = resolvePatientIdentity(movement);
            const patientDistinction = patient.umrn ? `(UMRN: ${patient.umrn})` : "(UMRN not recorded)";
            const heldGate = roleGate("RELEASE_HELD_BED", movement.id);
            return (
              <article key={movement.id} className={styles.inboundCard} data-state="warn">
                <div className={styles.patientMeta}>
                  <div>
                    <strong>{patient.displayName}</strong>
                    {patient.umrn ? <span className={styles.patientUmrn}> UMRN: {patient.umrn}</span> : null}
                  </div>
                  <p>Transport stopped after collection. The bed stays pulled until released.</p>
                </div>
                {heldGate.never ? null : (
                  <div className={styles.corridorActions}>
                    <button
                      type="button"
                      aria-label={`Release pulled bed for ${patient.displayName} ${patientDistinction}`}
                      className={`${styles.btnCorridorPull} ${styles.btnCorridorSec}`}
                      data-testid={`ward-release-stopped-bed-${movement.id}`}
                      {...heldGate.buttonProps}
                      onClick={() => {
                        if (heldGate.allowed) setReleaseHeldId(movement.id);
                      }}
                    >
                      Release pulled bed
                    </button>
                    {heldGate.note}
                  </div>
                )}
                {lastActionRejection?.movementId === movement.id ? (
                  <p className={styles.rejectionNote} role="alert" data-testid={`ward-action-rejection-${movement.id}`}>
                    {WARD_ACTION_REJECTION_LABELS[lastActionRejection.attempted] ?? lastActionRejection.attempted} not
                    recorded: {wardSafeRejectionReason(lastActionRejection.reason)}
                  </p>
                ) : null}
                {releaseFailureNote(movement.id)}
              </article>
            );
          })}
        </section>
      ) : null}

      {/* Simplification R1 (mock-up): the one shared "Release pulled bed" sheet, for a stopped
          transport and a diverted move alike. */}
      <ReleasePulledBedSheet
        target={
          releaseHeldMovement
            ? {
                movementId: releaseHeldMovement.id,
                kind: "held",
                displayName: resolvePatientIdentity(releaseHeldMovement).displayName,
                umrn: resolvePatientIdentity(releaseHeldMovement).umrn,
                context: `Bed pulled at ${unit.name}.`,
              }
            : releaseDivertedMovement
              ? {
                  movementId: releaseDivertedMovement.id,
                  kind: "diverted",
                  displayName: resolvePatientIdentity(releaseDivertedMovement).displayName,
                  umrn: resolvePatientIdentity(releaseDivertedMovement).umrn,
                  context: `Bed pulled at ${unit.name}.`,
                }
              : undefined
        }
        role="ward"
        actingUnitId={unit.id}
        onClose={() => {
          setReleaseHeldId(null);
          setReleaseDivertedId(null);
        }}
        testId="ward-release-pulled-bed-sheet"
      />
      <TransportExceptionDialog
        open={arriveCheckMovement !== undefined}
        who={arriveCheckMovement ? resolvePatientIdentity(arriveCheckMovement).formalName : "this patient"}
        identity={arriveCheckMovement ? patientIdentityLine(resolvePatientIdentity(arriveCheckMovement)) : undefined}
        action="Record check-in"
        gaps={arriveCheckMovement ? arrivalGaps(arriveCheckMovement) : []}
        onClose={() => setArriveCheckId(null)}
        enteredLate={arriveCheckMovement}
        crewArrivedAt={crewArrivalTime(arriveCheckMovement)}
        onConfirm={(reason, late) => {
          setArriveCheckId(null);
          if (arriveCheckMovement)
            confirmArrival(arriveCheckMovement, { gaps: arrivalGaps(arriveCheckMovement), reason }, late);
        }}
        testId="ward-arrive-check"
      />
      {arriveConfirmMovement ? (
        <WardArrivalCheck
          key={arriveConfirmMovement.id}
          movement={arriveConfirmMovement}
          unit={unit}
          beds={beds}
          onClose={() => setArriveConfirmId(null)}
          onConfirm={(late, bedNumber) => {
            setArriveConfirmId(null);
            confirmArrival(arriveConfirmMovement, undefined, late, bedNumber);
          }}
        />
      ) : null}
    </section>
  );
}
