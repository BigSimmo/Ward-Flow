/* src/components/ward-management/movements/movement-workspace-cockpit.tsx
 *
 * The elevated, modern Executive Clinical Movement Cockpit.
 * Replaces the outdated wall-of-text layout with a high-density, beautifully structured
 * operational workspace for psychiatric bed coordination in WA health services.
 *
 * Preserves 100% of event reducer dispatches, clinical safety invariants, and automated test hooks.
 */

"use client";
import { ignoreUnavailableActivation } from "@/components/wf";
import { diversionDestinationWords } from "@/components/ward-management/ward-diversion-destination";
import {
  DiversionDestinationEdit,
  DiversionDestinationField,
} from "@/components/ward-management/ward-diversion-destination-field";
import {
  ColleagueEntryLine,
  movementHoldUpEntry,
  REPLACE_LABEL,
  useColleagueEntry,
} from "@/components/ward-management/ward-colleague-entry";
import { ReleasePulledBedSheet } from "@/components/ward-management/release-pulled-bed-sheet-lazy";
import { MovementWorkflowActions } from "./movement-workflow-actions";

import { useId, useState } from "react";
import { useWardFormSave } from "../use-ward-form-save";
import { useHoldOpenForm } from "@/components/ward-management/use-hold-open-form";
import { Activity } from "lucide-react";

import { useAbsentFromSendingWard } from "@/components/ward-management/use-absent-from-sending-ward";
import { ABSENT_FROM_SENDING_WARD } from "@/components/ward-management/ward-source-absence";
import { useWardFlowClock, useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { useWardRaise } from "@/components/ward-management/ward-flow-raise";
import { useRoleGate, useRouteRole, type RoleGate } from "@/components/ward-management/ward-role-gate";
import type { WardFlowEventType } from "@/components/ward-management/ward-role-permissions";
import {
  BLOCKERS_MEANING_NOTHING_IS_BLOCKING,
  MOVEMENT_STAGES,
  STEP_BACK_REASONS,
  stepBackReasonLabels,
  type Movement,
  type MovementId,
  type MovementStage,
  type StepBackReason,
} from "@/components/ward-management/ward-model";
import {
  CANCEL_TRANSPORT_REASONS,
  DIVERSION_REASONS,
  STOP_TRANSPORT_REASONS,
  TRANSPORT_WHEREABOUTS,
  URGENT_MARK_REASONS,
  changeReasonLabels,
  type CancelTransportReason,
  type DiversionReason,
  type StopTransportReason,
  type TransportWhereabouts,
  type UrgentMarkReason,
} from "@/components/ward-management/ward-change-reasons";
import {
  examinationRevokedWhileBedHeld,
  examinationBedHeldNotice,
  isOpen,
  isStoppedTransportAwaitingRelease,
  orphanedTransport,
  stageCopy,
} from "@/components/ward-management/ward-derivations";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { communityTeamById } from "@/components/ward-management/community/community-derivations";

import styles from "./movement-workspace-cockpit.module.css";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { deskActingWard } from "@/components/ward-management/ward-desk-acting-ward";

const URGENT_FLAG_UNCHOSEN = "Choose why this patient is being flagged urgent first.";
const CANCEL_TRANSPORT_UNCHOSEN = "Choose why the transport job is being cancelled first.";
const WITHDRAW_REASON_UNCHOSEN = "Choose why the acceptance is being withdrawn first.";
const STEP_BACK_UNCHOSEN = "Choose both the target stage and the reason first.";

export function MovementWorkspaceCockpit({
  movementId,
  role = "coordinator",
}: {
  movementId: MovementId;
  /** Who is acting in this cockpit — ward embeds must not attribute as coordinator. */
  role?: "ward" | "coordinator";
}) {
  const { movements, units, patients, referrals, admissions } = useWardFlowSelect(
    "movements",
    "units",
    "patients",
    "referrals",
    "admissions",
    "dayZero",
  );
  const now = useWardFlowClock();
  const absentFromSendingWard = useAbsentFromSendingWard();
  // A ward embed raises in its own name (CodeAnt on #342), so actions only a coordinator may take
  // show as off with the reason instead of borrowing the coordinator's role.
  const routeRole = useRouteRole();
  const raise = useWardRaise(role === "ward" ? "ward" : routeRole);
  const gate = useRoleGate();
  const deskAccess = useEffectiveWardAccess();
  const baseId = useId();
  const lock = (type: WardFlowEventType): RoleGate => gate(type);

  const patient: Movement | undefined = movements.find((candidate) => candidate.id === movementId);

  const [blockerDraft, setBlockerDraft] = useState("");
  const blockerSave = useWardFormSave(`movement-blocker:${movementId}`);
  // R2-11-2: the note a colleague saved while this one was being typed.
  const { eventLog = [] } = useWardFlowSelect("eventLog");
  const blockerColleague = useColleagueEntry(
    blockerDraft === "" ? null : movementId,
    movementHoldUpEntry(
      movements.find((candidate) => candidate.id === movementId),
      eventLog,
    ),
  );
  const [withdrawReason, setWithdrawReason] = useState<StepBackReason | undefined>(undefined);
  const [stepBackTo, setStepBackTo] = useState<MovementStage | undefined>(undefined);
  const [stepBackReason, setStepBackReason] = useState<StepBackReason | undefined>(undefined);
  const [cancelTransportReason, setCancelTransportReason] = useState<CancelTransportReason | undefined>(undefined);
  const [stopTransportReason, setStopTransportReason] = useState<StopTransportReason | undefined>(undefined);
  const [stopTransportWhereabouts, setStopTransportWhereabouts] = useState<TransportWhereabouts | undefined>(undefined);
  const [diversionReason, setDiversionReason] = useState<DiversionReason | undefined>(undefined);
  const [diversionPlace, setDiversionPlace] = useState<TransportWhereabouts | undefined>(undefined);
  const [diversionDestination, setDiversionDestination] = useState<string | undefined>(undefined);
  const [urgentFlagReason, setUrgentFlagReason] = useState<UrgentMarkReason | undefined>(undefined);
  // Audit 24-7 (CT-07): releasing a pulled bed asks first, naming the person and the ward.
  const [releaseConfirm, setReleaseConfirm] = useState<"held" | "diverted" | null>(null);
  // Audit CS3-01: once a choice or note is under way in any of this page's forms, a save from it is
  // checked against the board as it was then, so another desk's change meanwhile is reported, not
  // overwritten. The whole page is this one movement, so the hold covers the page.
  useHoldOpenForm(
    blockerDraft.trim().length > 0 ||
      [
        withdrawReason,
        stepBackTo,
        stepBackReason,
        cancelTransportReason,
        stopTransportReason,
        stopTransportWhereabouts,
        diversionReason,
        diversionPlace,
        diversionDestination,
        urgentFlagReason,
      ].some((draft) => draft !== undefined) ||
      releaseConfirm !== null,
  );

  if (!patient) {
    return null;
  }

  const destination = patient.acceptedUnitId ? units.find((unit) => unit.id === patient.acceptedUnitId) : undefined;
  const open = isOpen(patient);
  const blockerIsActive = !BLOCKERS_MEANING_NOTHING_IS_BLOCKING.some((inactive) => inactive === patient.blocker.trim());
  const unitName = (unitId: string) => units.find((unit) => unit.id === unitId)?.name ?? unitId;

  return (
    <div className={styles.embeddedActions}>
      <MovementWorkflowActions movement={patient} />
      {renderActions(patient)}
    </div>
  );

  /**
   * Action Command Center rendering function
   */
  function renderActions(movement: Movement) {
    // A ward acts for the ward holding the bed, and cancels transport as the sending ward that booked
    // it, the same claim the patient page makes (`patient-transit-operations.tsx`). M9: it acts for
    // the holding ward only when that ward is one of the desk's own, and otherwise is not offered
    // the bed's release.
    const holdingUnitId = role === "ward" ? deskActingWard(deskAccess, movement.acceptedUnitId) : null;
    const bedElsewhere = role === "ward" && holdingUnitId === null;
    const sendingUnitId =
      movement.originUnitId ??
      admissions.find((admission) => admission.id === movement.sourceAdmissionId)?.unitId ??
      referrals.find((referral) => referral.id === movement.referralId)?.originUnitId;
    const sendingWard = role === "ward" && sendingUnitId ? { actingUnitId: sendingUnitId } : {};
    // A ward may cancel only the job it booked (TR-D6, WLQ-11), so other wards are not offered it.
    const wardCannotCancel =
      role === "ward" &&
      !(
        movement.transport?.bookedBy?.role === "ward" &&
        sendingUnitId !== undefined &&
        movement.transport.bookedBy.unitId === sendingUnitId
      );
    const earlierStages = MOVEMENT_STAGES.slice(0, Math.max(MOVEMENT_STAGES.indexOf(movement.stage), 0));
    const acceptedStageIndex = MOVEMENT_STAGES.indexOf(movement.stage);
    const orphanedJob = orphanedTransport(movement);
    const releaseWho = resolveSubjectPatient(movement, { patients, referrals, movements });
    // Audit 24-7 (CT-19): a risky step names the patient on its final button, so nobody commits it
    // against the wrong person after only picking a reason.
    const commitName = releaseWho.formalName;
    const releaseWardName = units.find((unit) => unit.id === movement.acceptedUnitId)?.name ?? "the accepting ward";

    return (
      <div className={styles.panelCard}>
        {/* Simplification R1 (mock-up): the one shared "Release pulled bed" sheet. */}
        <ReleasePulledBedSheet
          target={
            releaseConfirm === null
              ? undefined
              : {
                  movementId: movement.id,
                  kind: releaseConfirm,
                  displayName: releaseWho.formalName,
                  umrn: releaseWho.umrn,
                  context: `Bed pulled at ${releaseWardName}.`,
                }
          }
          role={role === "ward" ? "ward" : routeRole}
          actingUnitId={holdingUnitId ?? undefined}
          onClose={() => setReleaseConfirm(null)}
          testId="ward-console-release-bed-sheet"
        />
        <div className={styles.panelCardHeader}>
          <div className={styles.panelTitleGroup}>
            <Activity className={styles.readinessCardIcon} size={18} aria-hidden="true" />
            <h2 className={styles.panelCardTitle}>What you can do here</h2>
          </div>
        </div>
        <div className={styles.panelCardBody}>
          <p className={styles.panelBlurb}>
            {open
              ? orphanedJob
                ? "Six controls. Each records immediately."
                : "Five controls. Each records immediately."
              : "Closed: these controls are refused, with the reason."}
          </p>

          <div className={styles.actionStack}>
            {/* 1. URGENT FLAG */}
            <section className={styles.actionSection} data-testid="ward-patient-urgent-flag">
              <h3 className={styles.actionSectionTitle}>Urgent flag</h3>
              <p className={styles.actionSay}>
                {movement.flaggedUrgent
                  ? open
                    ? "Flagged urgent. Leads the queue ahead of every urgency tier."
                    : "Flagged urgent. Closed, so the flag orders nothing."
                  : open
                    ? "Not flagged. Ordered by urgency tier and wait."
                    : "Not flagged. Closed, so not in the queue."}
              </p>
              {!open && !movement.flaggedUrgent ? null : movement.flaggedUrgent ? (
                <>
                  <button
                    type="button"
                    className={styles.controlButton}
                    data-testid="ward-console-urgent-flag-toggle"
                    {...lock("CLEAR_MOVEMENT_URGENT_FLAG").buttonProps}
                    onClick={() =>
                      raise("CLEAR_MOVEMENT_URGENT_FLAG", {
                        movementId: movement.id,
                      })
                    }
                  >
                    Remove the urgent flag
                  </button>
                  {lock("CLEAR_MOVEMENT_URGENT_FLAG").note}
                </>
              ) : (
                <div className={styles.controlRow}>
                  <label className="sr-only" htmlFor="ward-console-urgent-flag-reason">
                    Why is this urgent?
                  </label>
                  <select
                    id="ward-console-urgent-flag-reason"
                    className={styles.controlSelect}
                    data-testid="ward-console-urgent-flag-reason"
                    value={urgentFlagReason ?? ""}
                    onChange={(chosen) => {
                      const value = chosen.target.value;
                      setUrgentFlagReason(
                        URGENT_MARK_REASONS.includes(value as UrgentMarkReason)
                          ? (value as UrgentMarkReason)
                          : undefined,
                      );
                    }}
                  >
                    <option value="">Choose a reason…</option>
                    {URGENT_MARK_REASONS.map((reason: UrgentMarkReason) => (
                      <option key={reason} value={reason}>
                        {changeReasonLabels[reason]}
                      </option>
                    ))}
                  </select>
                  <>
                    <button
                      type="button"
                      className={styles.controlButton}
                      data-testid="ward-console-urgent-flag-toggle"
                      aria-disabled={urgentFlagReason === undefined ? "true" : undefined}
                      aria-describedby={
                        urgentFlagReason === undefined ? `${baseId}-ward-console-urgent-flag-blocked` : undefined
                      }
                      title={urgentFlagReason === undefined ? URGENT_FLAG_UNCHOSEN : undefined}
                      {...lock("FLAG_MOVEMENT_URGENT").buttonProps}
                      onClick={
                        urgentFlagReason === undefined
                          ? ignoreUnavailableActivation
                          : () => {
                              raise("FLAG_MOVEMENT_URGENT", {
                                movementId: movement.id,
                                reason: urgentFlagReason,
                              });
                              setUrgentFlagReason(undefined);
                            }
                      }
                    >
                      Flag this patient as urgent
                    </button>
                    {lock("FLAG_MOVEMENT_URGENT").note}
                  </>
                  {urgentFlagReason === undefined ? (
                    <span id={`${baseId}-ward-console-urgent-flag-blocked`} className="sr-only">
                      {URGENT_FLAG_UNCHOSEN}
                    </span>
                  ) : null}
                </div>
              )}
            </section>

            {/* 2. WHAT IS HOLDING THIS UP (BLOCKER) */}
            <section className={styles.actionSection} data-testid="ward-patient-blocker">
              <h3 className={styles.actionSectionTitle}>What is holding this up</h3>
              <p className={styles.actionSay}>{movement.blocker}</p>
              {absentFromSendingWard(movement) ? (
                <p className={styles.candidateRisk} data-testid="ward-console-absent-flag" data-level="warning">
                  {ABSENT_FROM_SENDING_WARD}
                </p>
              ) : null}
              {examinationRevokedWhileBedHeld(movement) ? (
                <p
                  className={styles.candidateRisk}
                  data-testid="ward-console-examination-revoked-flag"
                  data-level="warning"
                >
                  {examinationBedHeldNotice(movement)}
                </p>
              ) : null}
              {!open ? (
                <p className={styles.actionSay}>
                  No longer running. The note above is what was recorded before it stopped.
                </p>
              ) : (
                <form
                  className={styles.controlRow}
                  onSubmit={(submitted) => {
                    submitted.preventDefault();
                    if (blockerDraft.trim().length === 0 || !lock("RECORD_MOVEMENT_BLOCKER").allowed) return;
                    blockerSave.submit(
                      () =>
                        raise("RECORD_MOVEMENT_BLOCKER", {
                          movementId: movement.id,
                          blocker: blockerDraft,
                        }),
                      () => setBlockerDraft(""),
                    );
                  }}
                >
                  <label className="sr-only" htmlFor={`${baseId}-ward-console-blocker`}>
                    What is holding this up? Wards, roles and jobs only — never a patient&rsquo;s name, details or
                    clinical narrative.
                  </label>
                  <input
                    id={`${baseId}-ward-console-blocker`}
                    type="text"
                    className={styles.blockerInput}
                    data-testid="ward-console-blocker-input"
                    disabled={blockerSave.pending}
                    value={blockerDraft}
                    onChange={(changed) => setBlockerDraft(changed.target.value)}
                    placeholder="Awaiting single-room clean"
                  />
                  <button
                    type="submit"
                    className={styles.controlButton}
                    aria-disabled={blockerSave.pending || blockerDraft.trim().length === 0 ? "true" : undefined}
                    onClick={
                      blockerSave.pending || blockerDraft.trim().length === 0 ? ignoreUnavailableActivation : undefined
                    }
                    aria-describedby={
                      blockerDraft.trim().length === 0 ? `${baseId}-ward-console-blocker-blocked` : undefined
                    }
                    title={
                      blockerDraft.trim().length === 0 ? "Enter what is holding this movement up first." : undefined
                    }
                    {...lock("RECORD_MOVEMENT_BLOCKER").buttonProps}
                  >
                    {blockerColleague ? REPLACE_LABEL : "Record it"}
                  </button>
                  <ColleagueEntryLine entry={blockerColleague} now={now} />
                  {blockerSave.error ? (
                    <p className={styles.actionSay} role="alert">
                      {blockerSave.error}
                    </p>
                  ) : null}
                  {lock("RECORD_MOVEMENT_BLOCKER").note}
                  {blockerDraft.trim().length === 0 ? (
                    <span id={`${baseId}-ward-console-blocker-blocked`} className="sr-only">
                      Enter what is holding this movement up first.
                    </span>
                  ) : null}
                  {blockerIsActive && (
                    <>
                      <button
                        type="button"
                        className={styles.controlButton}
                        data-testid="ward-console-blocker-clear"
                        {...lock("CLEAR_MOVEMENT_BLOCKER").buttonProps}
                        onClick={() =>
                          raise("CLEAR_MOVEMENT_BLOCKER", {
                            movementId: movement.id,
                          })
                        }
                      >
                        Clear — nothing is holding this up
                      </button>
                      {lock("CLEAR_MOVEMENT_BLOCKER").note}
                    </>
                  )}
                </form>
              )}
            </section>

            {/* 4. ORPHANED TRANSPORT JOB */}
            {orphanedJob ? (
              <section className={styles.actionSection} data-testid="ward-patient-orphaned-transport">
                <h3 className={styles.actionSectionTitle}>Transport booked with no bed pulled</h3>
                <p className={styles.actionSay}>
                  {orphanedJob.kind === "pull_released"
                    ? `The bed this job was booked against has been given back to the ward. ${orphanedJob.provider} is still recorded as collecting this patient, and nothing has told them otherwise. A replacement cannot be booked until this job is cancelled.`
                    : `The recorded stage has been moved back behind the booking. Correcting a stage does not release a bed, so the ward may still have a bed pulled — check with them before cancelling ${orphanedJob.provider}.`}
                </p>
                <p className={styles.actionSay}>
                  {movement.transport?.bookedBy?.role === "ward" && movement.transport.bookedBy.unitId
                    ? `A transport job can be cancelled by the bed coordinator, by the referring emergency department, or by ${unitName(movement.transport.bookedBy.unitId)}, which booked it. No other ward — including the ward receiving this patient — can cancel it themselves.`
                    : movement.transport?.bookedBy?.role === "community" && movement.transport.bookedBy.placeId
                      ? `A transport job can be cancelled by the bed coordinator, by the referring emergency department, or by ${communityTeamById(movement.transport.bookedBy.placeId)?.name ?? "the community team"}, which booked it.`
                      : "A transport job can be cancelled by the bed coordinator or by the referring emergency department. Anyone else, including a ward with no recorded booking, cannot cancel it themselves — they have to ask one of those two."}
                </p>
                {wardCannotCancel ? null : (
                  <div className={styles.controlRow}>
                    <label className="sr-only" htmlFor="ward-console-cancel-transport-reason">
                      Why is the job being cancelled?
                    </label>
                    <select
                      id="ward-console-cancel-transport-reason"
                      className={styles.controlSelect}
                      data-testid="ward-console-cancel-transport-reason"
                      value={cancelTransportReason ?? ""}
                      onChange={(chosen) => {
                        const value = chosen.target.value;
                        setCancelTransportReason(
                          CANCEL_TRANSPORT_REASONS.includes(value as CancelTransportReason)
                            ? (value as CancelTransportReason)
                            : undefined,
                        );
                      }}
                    >
                      <option value="">Choose a reason…</option>
                      {CANCEL_TRANSPORT_REASONS.map((reason: CancelTransportReason) => (
                        <option key={reason} value={reason}>
                          {changeReasonLabels[reason]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className={styles.controlButton}
                      data-testid="ward-console-cancel-transport"
                      aria-disabled={cancelTransportReason === undefined ? "true" : undefined}
                      aria-describedby={
                        cancelTransportReason === undefined
                          ? `${baseId}-ward-console-cancel-transport-blocked`
                          : undefined
                      }
                      title={cancelTransportReason === undefined ? CANCEL_TRANSPORT_UNCHOSEN : undefined}
                      {...lock("CANCEL_TRANSPORT").buttonProps}
                      onClick={
                        cancelTransportReason === undefined
                          ? ignoreUnavailableActivation
                          : () => {
                              raise("CANCEL_TRANSPORT", {
                                ...sendingWard,
                                movementId: movement.id,
                                reason: cancelTransportReason,
                              });
                              setCancelTransportReason(undefined);
                            }
                      }
                    >
                      Cancel the transport job for {commitName}
                    </button>
                    {lock("CANCEL_TRANSPORT").note}
                    {cancelTransportReason === undefined ? (
                      <span id={`${baseId}-ward-console-cancel-transport-blocked`} className="sr-only">
                        {CANCEL_TRANSPORT_UNCHOSEN}
                      </span>
                    ) : null}
                  </div>
                )}
              </section>
            ) : null}

            {/* 5. STOP TRANSPORT */}
            {!movement.closure &&
            movement.transport?.collectedAt !== undefined &&
            movement.transport.arrivedAt === undefined &&
            movement.transport.cancelledAt === undefined &&
            movement.transport.diversion === undefined ? (
              <section className={styles.actionSection} data-testid="ward-patient-stop-transport">
                <h3 className={styles.actionSectionTitle}>Stop transport</h3>
                <p className={styles.actionSay}>
                  The patient has already been collected. Stopping the job records where they are now and tells the
                  officer; the bed stays pulled until it is released.
                </p>
                <div className={styles.controlRow}>
                  <label className="sr-only" htmlFor={`${baseId}-ward-console-stop-transport-reason`}>
                    Why is the journey being stopped?
                  </label>
                  <select
                    id={`${baseId}-ward-console-stop-transport-reason`}
                    className={styles.controlSelect}
                    data-testid="ward-console-stop-transport-reason"
                    value={stopTransportReason ?? ""}
                    onChange={(chosen) => {
                      const value = chosen.target.value;
                      setStopTransportReason(
                        STOP_TRANSPORT_REASONS.includes(value as StopTransportReason)
                          ? (value as StopTransportReason)
                          : undefined,
                      );
                    }}
                  >
                    <option value="">Choose a reason…</option>
                    {STOP_TRANSPORT_REASONS.map((reason: StopTransportReason) => (
                      <option key={reason} value={reason}>
                        {reason}
                      </option>
                    ))}
                  </select>
                  <label className="sr-only" htmlFor={`${baseId}-ward-console-stop-transport-whereabouts`}>
                    Where is the patient now?
                  </label>
                  <select
                    id={`${baseId}-ward-console-stop-transport-whereabouts`}
                    className={styles.controlSelect}
                    data-testid="ward-console-stop-transport-whereabouts"
                    value={stopTransportWhereabouts ?? ""}
                    onChange={(chosen) => {
                      const value = chosen.target.value;
                      setStopTransportWhereabouts(
                        TRANSPORT_WHEREABOUTS.includes(value as TransportWhereabouts)
                          ? (value as TransportWhereabouts)
                          : undefined,
                      );
                    }}
                  >
                    <option value="">Choose a place…</option>
                    {TRANSPORT_WHEREABOUTS.map((place: TransportWhereabouts) => (
                      <option key={place} value={place}>
                        {place}
                      </option>
                    ))}
                  </select>
                  <>
                    <button
                      type="button"
                      className={styles.controlButton}
                      data-testid="ward-console-stop-transport"
                      aria-disabled={
                        stopTransportReason === undefined || stopTransportWhereabouts === undefined ? "true" : undefined
                      }
                      aria-describedby={
                        stopTransportReason === undefined || stopTransportWhereabouts === undefined
                          ? `${baseId}-ward-console-stop-transport-blocked`
                          : undefined
                      }
                      title={
                        stopTransportReason === undefined || stopTransportWhereabouts === undefined
                          ? "Choose a reason and where the patient is first."
                          : undefined
                      }
                      {...lock("STOP_TRANSPORT").buttonProps}
                      onClick={
                        stopTransportReason === undefined || stopTransportWhereabouts === undefined
                          ? ignoreUnavailableActivation
                          : () => {
                              raise("STOP_TRANSPORT", {
                                movementId: movement.id,
                                reason: stopTransportReason,
                                whereabouts: stopTransportWhereabouts,
                              });
                              setStopTransportReason(undefined);
                              setStopTransportWhereabouts(undefined);
                            }
                      }
                    >
                      Stop transport for {commitName}
                    </button>
                    {lock("STOP_TRANSPORT").note}
                  </>
                  {stopTransportReason === undefined || stopTransportWhereabouts === undefined ? (
                    <span id={`${baseId}-ward-console-stop-transport-blocked`} className="sr-only">
                      Choose a reason and where the patient is first.
                    </span>
                  ) : null}
                </div>
              </section>
            ) : null}

            {/* 6. RELEASE HELD BED (AFTER STOP TRANSPORT) */}
            {isStoppedTransportAwaitingRelease(movement) && !bedElsewhere ? (
              <section className={styles.actionSection} data-testid="ward-patient-release-held-bed">
                <h3 className={styles.actionSectionTitle}>Release the pulled bed</h3>
                <p className={styles.actionSay}>
                  Transport for this patient was stopped and the bed is still pulled. Releasing it gives the bed back to
                  the ward.
                </p>
                <button
                  type="button"
                  className={styles.controlButton}
                  data-testid="ward-console-release-held-bed"
                  onClick={() => setReleaseConfirm("held")}
                >
                  Release the pulled bed
                </button>
              </section>
            ) : null}

            {/* 7. RECORD DIVERSION */}
            {!movement.closure &&
            movement.transport?.collectedAt !== undefined &&
            movement.transport.arrivedAt === undefined &&
            movement.transport.cancelledAt === undefined &&
            movement.transport.diversion === undefined ? (
              <section className={styles.actionSection} data-testid="ward-patient-record-diversion">
                <h3 className={styles.actionSectionTitle}>Record a diversion</h3>
                <p className={styles.actionSay}>
                  The patient is no longer going to the accepting ward. The bed stays pulled until it is released.
                </p>
                <div className={styles.controlRow}>
                  <label className="sr-only" htmlFor={`${baseId}-ward-console-diversion-reason`}>
                    Why was the journey diverted?
                  </label>
                  <select
                    id={`${baseId}-ward-console-diversion-reason`}
                    className={styles.controlSelect}
                    data-testid="ward-console-diversion-reason"
                    value={diversionReason ?? ""}
                    onChange={(chosen) => {
                      const value = chosen.target.value;
                      setDiversionReason(
                        DIVERSION_REASONS.includes(value as DiversionReason) ? (value as DiversionReason) : undefined,
                      );
                    }}
                  >
                    <option value="">Choose a reason…</option>
                    {DIVERSION_REASONS.map((reason: DiversionReason) => (
                      <option key={reason} value={reason}>
                        {reason}
                      </option>
                    ))}
                  </select>
                  <label className="sr-only" htmlFor={`${baseId}-ward-console-diversion-place`}>
                    Where is the patient now?
                  </label>
                  <select
                    id={`${baseId}-ward-console-diversion-place`}
                    className={styles.controlSelect}
                    data-testid="ward-console-diversion-place"
                    value={diversionPlace ?? ""}
                    onChange={(chosen) => {
                      const value = chosen.target.value;
                      setDiversionPlace(
                        TRANSPORT_WHEREABOUTS.includes(value as TransportWhereabouts)
                          ? (value as TransportWhereabouts)
                          : undefined,
                      );
                    }}
                  >
                    <option value="">Choose a place…</option>
                    {TRANSPORT_WHEREABOUTS.map((place: TransportWhereabouts) => (
                      <option key={place} value={place}>
                        {place}
                      </option>
                    ))}
                  </select>
                  <DiversionDestinationField
                    value={diversionDestination}
                    onChange={setDiversionDestination}
                    originalUnitId={movement.acceptedUnitId}
                    testId="ward-console-diversion-destination"
                  />
                  <>
                    <button
                      type="button"
                      className={styles.controlButton}
                      data-testid="ward-console-record-diversion"
                      aria-disabled={diversionReason === undefined || diversionPlace === undefined ? "true" : undefined}
                      aria-describedby={
                        diversionReason === undefined || diversionPlace === undefined
                          ? `${baseId}-ward-console-diversion-blocked`
                          : undefined
                      }
                      title={
                        diversionReason === undefined || diversionPlace === undefined
                          ? "Choose a reason and where the patient is first."
                          : undefined
                      }
                      {...lock("RECORD_DIVERSION").buttonProps}
                      onClick={
                        diversionReason === undefined || diversionPlace === undefined
                          ? ignoreUnavailableActivation
                          : () => {
                              raise("RECORD_DIVERSION", {
                                movementId: movement.id,
                                reason: diversionReason,
                                place: diversionPlace,
                                ...(diversionDestination === undefined ? {} : { destination: diversionDestination }),
                              });
                              setDiversionDestination(undefined);
                              setDiversionReason(undefined);
                              setDiversionPlace(undefined);
                            }
                      }
                    >
                      Record a diversion
                    </button>
                    {lock("RECORD_DIVERSION").note}
                  </>
                  {diversionReason === undefined || diversionPlace === undefined ? (
                    <span id={`${baseId}-ward-console-diversion-blocked`} className="sr-only">
                      Choose a reason and where the patient is first.
                    </span>
                  ) : null}
                </div>
              </section>
            ) : null}

            {/* FE-02: where the diverted patient is going now, added or changed until the journey closes. */}
            {movement.transport?.diversion !== undefined && !movement.closure ? (
              <section className={styles.actionSection} data-testid="ward-patient-diversion-destination">
                <h3 className={styles.actionSectionTitle}>New destination</h3>
                <p className={styles.actionSay}>{diversionDestinationWords(movement.transport.diversion)}.</p>
                {lock("RECORD_DIVERSION").allowed ? (
                  <DiversionDestinationEdit
                    movement={movement}
                    role={role === "ward" ? "ward" : routeRole}
                    testId="ward-console-destination"
                  />
                ) : null}
              </section>
            ) : null}

            {/* 8. RELEASE DIVERTED BED */}
            {movement.transport?.diversion !== undefined && movement.admissionId !== undefined && !bedElsewhere ? (
              <section className={styles.actionSection} data-testid="ward-patient-release-diverted-bed">
                <h3 className={styles.actionSectionTitle}>Release the pulled bed</h3>
                <p className={styles.actionSay}>
                  This patient was diverted and the bed is still pulled. Releasing it gives the bed back to the ward and
                  ends the journey.
                </p>
                <button
                  type="button"
                  className={styles.controlButton}
                  data-testid="ward-console-release-diverted-bed"
                  // INV-ACTION-146 (14 Nov 2026): locked like its siblings, so a desk that may not
                  // release (the site bed manager) is told why instead of the press doing nothing.
                  {...lock("RELEASE_DIVERTED_BED").buttonProps}
                  onClick={() => setReleaseConfirm("diverted")}
                >
                  Release the pulled bed
                </button>
                {lock("RELEASE_DIVERTED_BED").note}
              </section>
            ) : null}

            {/* 9. CORRECTION 1: WITHDRAW ACCEPTANCE */}
            <section className={styles.actionSection} data-testid="ward-patient-withdraw-acceptance">
              <h3 className={styles.actionSectionTitle}>Withdraw the ward&rsquo;s acceptance</h3>
              {!open ? (
                <p className={styles.actionSay}>
                  No longer running. The acceptance stands and cannot be withdrawn now.
                </p>
              ) : movement.acceptedUnitId === undefined ? (
                <p className={styles.actionSay}>No ward has accepted this patient, so there is nothing to withdraw.</p>
              ) : acceptedStageIndex < MOVEMENT_STAGES.indexOf("accepted_awaiting_bed") &&
                movement.admissionId === undefined ? (
                <p className={styles.actionSay}>
                  {destination ? destination.name : "A ward"} accepted this patient and this page still says so, but the
                  recorded stage has been corrected back to {stageCopy[movement.stage].label}. Withdrawing is only
                  offered while the record says Accepted, awaiting bed — put the stage back to that first, or ring the
                  ward.
                </p>
              ) : acceptedStageIndex > MOVEMENT_STAGES.indexOf("pulled") ? (
                <p className={styles.actionSay}>
                  This patient is past the point where a bed is only pulled. Handover is being prepared or the patient
                  may already be moving, so the acceptance cannot be withdrawn here. Ring the ward.
                </p>
              ) : (
                <>
                  <p className={styles.actionSay}>
                    {destination ? destination.name : "The accepting ward"} said yes and is holding this patient on its
                    list. Withdrawing tells them that no longer stands, and returns this movement to Destination review.
                    It does not re-refer the patient to them — if you want them to consider this patient again, refer
                    again.
                  </p>
                  {movement.stage === "pulled" || movement.admissionId !== undefined ? (
                    <p className={styles.actionSay} data-testid="ward-console-withdraw-releases-bed">
                      A bed is pulled for this patient. Withdrawing also releases that bed in the same step, and the
                      referring emergency department is told.
                    </p>
                  ) : null}
                  <div className={styles.controlRow}>
                    <label className="sr-only" htmlFor="ward-console-withdraw-reason">
                      Why is the acceptance being withdrawn?
                    </label>
                    <select
                      id="ward-console-withdraw-reason"
                      className={styles.controlSelect}
                      data-testid="ward-console-withdraw-reason"
                      value={withdrawReason ?? ""}
                      onChange={(chosen) => {
                        const value = chosen.target.value;
                        setWithdrawReason(
                          STEP_BACK_REASONS.includes(value as StepBackReason) ? (value as StepBackReason) : undefined,
                        );
                      }}
                    >
                      <option value="">Choose a reason…</option>
                      {STEP_BACK_REASONS.map((reason) => (
                        <option key={reason} value={reason}>
                          {stepBackReasonLabels[reason]}
                        </option>
                      ))}
                    </select>
                    <>
                      <button
                        type="button"
                        className={styles.controlButton}
                        data-testid="ward-console-withdraw-acceptance"
                        aria-disabled={withdrawReason === undefined ? "true" : undefined}
                        aria-describedby={
                          withdrawReason === undefined ? `${baseId}-ward-console-withdraw-blocked` : undefined
                        }
                        title={withdrawReason === undefined ? WITHDRAW_REASON_UNCHOSEN : undefined}
                        {...lock("WITHDRAW_ACCEPTANCE").buttonProps}
                        onClick={
                          withdrawReason === undefined
                            ? ignoreUnavailableActivation
                            : () => {
                                raise("WITHDRAW_ACCEPTANCE", {
                                  movementId: movement.id,
                                  reason: withdrawReason,
                                });
                                setWithdrawReason(undefined);
                              }
                        }
                      >
                        Withdraw acceptance for {commitName}
                      </button>
                      {lock("WITHDRAW_ACCEPTANCE").note}
                    </>
                    {withdrawReason === undefined ? (
                      <span id={`${baseId}-ward-console-withdraw-blocked`} className="sr-only">
                        {WITHDRAW_REASON_UNCHOSEN}
                      </span>
                    ) : null}
                  </div>
                </>
              )}
            </section>

            {/* 10. CORRECTION 2: STEP BACK STAGE */}
            <section className={styles.actionSection} data-testid="ward-patient-step-back-stage">
              <h3 className={styles.actionSectionTitle}>Correct the recorded stage</h3>
              {!open ? (
                <p className={styles.actionSay}>No longer running. Its stage record is closed.</p>
              ) : earlierStages.length === 0 ? (
                <p className={styles.actionSay}>
                  This movement is at the first stage, so there is nothing earlier to correct it to.
                </p>
              ) : (
                <>
                  <p className={styles.actionSay}>
                    This corrects what the record says, and nothing else. It does not release a bed, cancel transport or
                    undo a ward&rsquo;s acceptance — use the control above for an acceptance. Use it when the stage on
                    this page is not what actually happened.
                  </p>
                  {movement.admissionId !== undefined ? (
                    <p className={styles.actionSay} data-testid="ward-console-step-back-still-holding">
                      This movement still has a ward bed pulled. Correcting the stage leaves that bed pulled — use{" "}
                      <strong>Release the pulled bed</strong> if the ward should have it back.
                    </p>
                  ) : null}
                  <div className={styles.controlRow}>
                    <label className="sr-only" htmlFor="ward-console-step-back-to">
                      Which stage should the record say?
                    </label>
                    <select
                      id="ward-console-step-back-to"
                      className={styles.controlSelect}
                      data-testid="ward-console-step-back-to"
                      value={stepBackTo ?? ""}
                      onChange={(chosen) => {
                        const value = chosen.target.value;
                        setStepBackTo(
                          earlierStages.includes(value as MovementStage) ? (value as MovementStage) : undefined,
                        );
                      }}
                    >
                      <option value="">Choose a stage…</option>
                      {earlierStages.map((stage) => (
                        <option key={stage} value={stage}>
                          {stageCopy[stage].label}
                        </option>
                      ))}
                    </select>
                    <label className="sr-only" htmlFor="ward-console-step-back-reason">
                      Why is the record being corrected?
                    </label>
                    <select
                      id="ward-console-step-back-reason"
                      className={styles.controlSelect}
                      data-testid="ward-console-step-back-reason"
                      value={stepBackReason ?? ""}
                      onChange={(chosen) => {
                        const value = chosen.target.value;
                        setStepBackReason(
                          STEP_BACK_REASONS.includes(value as StepBackReason) ? (value as StepBackReason) : undefined,
                        );
                      }}
                    >
                      <option value="">Choose a reason…</option>
                      {STEP_BACK_REASONS.map((reason) => (
                        <option key={reason} value={reason}>
                          {stepBackReasonLabels[reason]}
                        </option>
                      ))}
                    </select>
                    <>
                      <button
                        type="button"
                        className={styles.controlButton}
                        data-testid="ward-console-step-back-stage"
                        aria-disabled={stepBackTo === undefined || stepBackReason === undefined ? "true" : undefined}
                        aria-describedby={
                          stepBackTo === undefined || stepBackReason === undefined
                            ? `${baseId}-ward-console-step-back-blocked`
                            : undefined
                        }
                        title={
                          stepBackTo === undefined || stepBackReason === undefined ? STEP_BACK_UNCHOSEN : undefined
                        }
                        {...lock("STEP_BACK_STAGE").buttonProps}
                        onClick={
                          stepBackTo === undefined || stepBackReason === undefined
                            ? ignoreUnavailableActivation
                            : () => {
                                raise("STEP_BACK_STAGE", {
                                  movementId: movement.id,
                                  to: stepBackTo,
                                  reason: stepBackReason,
                                });
                                setStepBackTo(undefined);
                                setStepBackReason(undefined);
                              }
                        }
                      >
                        Correct the record
                      </button>
                      {lock("STEP_BACK_STAGE").note}
                    </>
                    {stepBackTo === undefined || stepBackReason === undefined ? (
                      <span id={`${baseId}-ward-console-step-back-blocked`} className="sr-only">
                        {STEP_BACK_UNCHOSEN}
                      </span>
                    ) : null}
                  </div>
                </>
              )}
            </section>
          </div>
        </div>
      </div>
    );
  }
}
