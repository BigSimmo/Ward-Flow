import type { Admission, LeavingDestination } from "./ward-admissions";
import type { Instant } from "./ward-clock";
import { dischargeMovement } from "./ward-discharge-records";
import { isExaminationAwaitingReleaseBlocker } from "./ward-examination-hold-up";
import { endedBedSearch } from "./ward-flow-movement-close";
import type { WardFlowEvent } from "./ward-flow-events";
import { appendNotices, makeNotice } from "./ward-flow-notice-steps";
import type { WardFlowRole } from "./ward-flow-roles";
import type {
  admissionLegalStatus,
  heldUnitGenderRefusal,
  nextReferralId,
  releaseMovementBed,
  WardFlowState,
} from "./ward-flow-reducer";
import { authorisationBlocksPlacement } from "./ward-authorisation";
import { heldUnitAuthorisationRefusal } from "./ward-held-legal-check";
import { classifyLegalStatus } from "./ward-legal-status";
import { recordedMovementMedicalClearance } from "./ward-medical-clearance";
import { isWardTransferJourney } from "./ward-left-on-transfer";
import type { LegalStatus, Movement, Referral, ReferralAddressing, Unit } from "./ward-model";
import { OPEN_BED_REQUEST_REFUSAL } from "./ward-refusal-words";
import { journeyCohort } from "./ward-referrals";
import { acceptedWardArm, reopenedWardArm } from "./referrals/referral-arm-reopen";
import { officerTransportCancellationAbout } from "./ward-transport-cancellation";

/**
 * PJ-02 (26 Dec 2026): the journey of an accepted ward to ward transfer. It starts at the sending
 * stay, as a planned return home does (`Movement.originUnitId` and `sourceAdmissionId`), and it is
 * open only while the receiving ward has a bed pulled for it. A pull that is released ends the
 * journey, so the accepted referral is again the one record waiting for a bed, and taking back the
 * acceptance (D-334) or a discharge elsewhere (D-335) act on that referral as before.
 */

type HoldEvent = Extract<WardFlowEvent, { type: "HOLD_REFERRAL_BED" }>;

/** Runs one event inside another, through all of its own checks. */
type ReduceNested = (state: WardFlowState, event: WardFlowEvent) => WardFlowState;

const TRANSFERRED: LeavingDestination = "transferred-to-another-psychiatric-ward";

/** The occupied stay a ward's referral would move, or undefined when the record does not say. */
export function transferSendingStay(
  state: Pick<WardFlowState, "admissions">,
  referral: Pick<Referral, "source" | "originUnitId" | "patientId">,
): Admission | undefined {
  if (referral.source !== "psychiatric_ward" || !referral.originUnitId || !referral.patientId) return undefined;
  return state.admissions.find(
    (stay) =>
      stay.state === "occupied" && stay.unitId === referral.originUnitId && stay.patientId === referral.patientId,
  );
}

/** The reason of the refusal `next` added to `before`, or undefined when the event was recorded. */
function refusalOf(before: WardFlowState, next: WardFlowState): string | undefined {
  const refusal = next.rejections.at(-1);
  return refusal !== undefined && refusal !== before.rejections.at(-1) ? refusal.reason : undefined;
}

/**
 * Starts the transfer's journey and pulls its bed, once `HOLD_REFERRAL_BED` has passed its own checks
 * and named the bed on the accepted answer. Returns the refusal when the pull is refused.
 */
export function startTransferJourney(
  state: WardFlowState,
  {
    referral,
    arm,
    stay,
    unit,
    event,
  }: { referral: Referral; arm: ReferralAddressing; stay: Admission; unit: Unit; event: HoldEvent },
  helpers: {
    admissionLegalStatus: typeof admissionLegalStatus;
    nextReferralId: typeof nextReferralId;
    reduceNested: ReduceNested;
  },
): WardFlowState | string {
  if (arm.destination.kind !== "psychiatric_ward")
    return "This ward needs a current accepted referral before pulling a bed";
  if (state.movements.some((row) => row.patientId === stay.patientId && !row.closure && row.stage !== "arrived"))
    return OPEN_BED_REQUEST_REFUSAL;
  let sequence = state.referralSequence + 1;
  while (state.movements.some((row) => row.id === helpers.nextReferralId(sequence))) sequence += 1;
  const openedAt = Math.min(referral.raisedAt, event.now);
  const acceptedAt = Math.max(openedAt, Math.min(arm.decidedAt ?? event.now, event.now));
  // The stay's own recorded status and form, as a planned return carries them. No form is chosen here.
  // Unknown stays "Not recorded" (`classifyLegalStatus` reads it so), never a guessed status.
  const legalStatus = (helpers.admissionLegalStatus(state, stay) ?? "Not recorded") as LegalStatus;
  const legalForm =
    classifyLegalStatus(legalStatus) === "voluntary" ? undefined : dischargeMovement(state, stay)?.legalForm;
  const journey: Movement = {
    id: helpers.nextReferralId(sequence),
    patientId: stay.patientId ?? undefined,
    originUnitId: stay.unitId,
    sourceAdmissionId: stay.id,
    openedAt,
    requestedAt: event.now,
    referralId: referral.id,
    ...(referral.turnaroundPriority === undefined ? {} : { turnaroundPriority: { ...referral.turnaroundPriority } }),
    flaggedUrgent: false,
    urgency: referral.urgency,
    ...(referral.medicalClearance === undefined ? {} : { medicalClearance: { ...referral.medicalClearance } }),
    cohort: journeyCohort(referral.ageBand, unit),
    security: arm.destination.secureBedNeeded ? "Secure" : "Open",
    sex: arm.destination.sex,
    gender: arm.destination.gender,
    tentativeDiagnosis: referral.tentativeDiagnosis ?? stay.tentativeDiagnosis ?? undefined,
    observation: stay.observation,
    ...(stay.observationChanges === undefined ? {} : { observationChanges: [...stay.observationChanges] }),
    highAcuity: arm.destination.highAcuityNursingNeeded === true,
    legalStatus,
    ...(legalForm ? { legalForm } : {}),
    statusChanges: [],
    urgencyChanges: [],
    overrides: [],
    stage: "accepted_awaiting_bed",
    owner: unit.name,
    referredUnitIds: [],
    acceptedUnitId: unit.id,
    acceptedAt,
    genderPlacements: referral.genderPlacements,
    heldBedNumber: event.bedNumber,
    declines: [],
    blocker: "Awaiting bed pull",
    withdrawnReferrals: [],
    unwinds: [],
    stageChanges: [
      { at: openedAt, to: "placement_requested", by: "ward" },
      {
        at: acceptedAt,
        from: "placement_requested",
        to: "accepted_awaiting_bed",
        by: arm.decidedBy ?? event.role,
      },
    ],
    homeRegion: referral.homeRegion ?? stay.homeRegion ?? undefined,
  };
  const started: WardFlowState = {
    ...state,
    movements: [...state.movements, journey],
    referralSequence: sequence,
  };
  const pull = {
    type: "PULL_PATIENT" as const,
    role: event.role,
    now: event.now,
    movementId: journey.id,
    unitId: unit.id,
    ...(event.role === "ward" ? { actingUnitId: event.actingUnitId } : {}),
    ...("desk" in event ? { desk: event.desk } : {}),
    ...(event.overrideReason === undefined ? {} : { overrideReason: event.overrideReason }),
    ...(event.numConsulted === true ? { numConsulted: true as const } : {}),
  };
  const pulled = helpers.reduceNested(started, pull);
  const refusal = refusalOf(started, pulled);
  if (refusal === undefined) return pulled;
  // The reason recorded when the ward accepted answers the suitability checks it was given for, and
  // nothing else. `PULL_PATIENT` asks those checks last ("is not eligible"), so reaching them means
  // every bed, bed kind and staffing check has already passed without a reason.
  if (arm.acceptOverrideReason === undefined || !refusal.startsWith(`${unit.name} is not eligible for movement`))
    return refusal;
  const answered = helpers.reduceNested(started, { ...pull, overrideReason: arm.acceptOverrideReason });
  return refusalOf(started, answered) ?? answered;
}

/** A transfer's journey that no longer has its bed pulled is over; the referral carries on alone. */
export function endedTransferJourney(now: Instant, reason: string): Pick<Movement, "closure" | "blocker"> {
  return {
    blocker: "None — the movement did not proceed",
    closure: { at: now, outcome: "did_not_proceed", reason },
  };
}

/** Puts the accepting ward's answer back to waiting when its journey went back to the search. */
export function withTransferAnswerReopened(state: WardFlowState, movement: Movement, now: Instant): WardFlowState {
  return {
    ...state,
    referrals: state.referrals.map((referral) => {
      const arm = referral.id === movement.referralId ? acceptedWardArm(referral.destinations) : undefined;
      if (!arm) return referral;
      return {
        ...referral,
        destinations: referral.destinations.map((row) => (row === arm ? reopenedWardArm(arm, now) : row)),
      };
    }),
  };
}

/** The open transfer journey leaving this stay. */
function openTransfer(state: WardFlowState, admission: Admission): Movement | undefined {
  return state.movements.find(
    (row) => row.sourceAdmissionId === admission.id && !row.closure && isWardTransferJourney(row, state.referrals),
  );
}

/** Why the patient cannot leave on this transfer yet: the checks Collected asks of an uncollected journey. */
function leavingRefusal(
  state: WardFlowState,
  movement: Movement,
  now: Instant,
  leftAt: Instant,
  genderRefusal: typeof heldUnitGenderRefusal,
): string | null {
  if (movement.stage === "moving" || movement.transport?.collectedAt !== undefined) return null;
  if (movement.stage !== "pulled" && movement.stage !== "handover_ready")
    return "The receiving ward's bed pull was stepped back. Ask them to pull the bed again before the patient leaves";
  if (leftAt < (movement.stageChanges.at(-1)?.at ?? movement.openedAt))
    return "The time they left cannot be before the last recorded step of this transfer";
  const examined = movement.examination?.outcome;
  if (examined === "community_order" || examined === "revoked" || isExaminationAwaitingReleaseBlocker(movement.blocker))
    return "The examination made no order and a bed is still pulled. A coordinator must release the bed first";
  if (recordedMovementMedicalClearance(movement, state.referrals)?.cleared === false)
    return "Medical clearance is explicitly not granted; onward transfer is paused until clinical re-clearance.";
  const unit = state.units.find((candidate) => candidate.id === movement.acceptedUnitId);
  return (
    genderRefusal(state, movement, now) ??
    (unit !== undefined && authorisationBlocksPlacement(unit) ? heldUnitAuthorisationRefusal(state, movement) : null)
  );
}

/**
 * What leaving the sending ward does to the stay's transfer, before the stay itself ends.
 *
 * Left for another psychiatric ward with a bed pulled: the journey is on the way, the bed stays
 * pulled and the receiving ward is told. A transfer saved before journeys existed, with only a bed
 * number on its answer, gets its journey first. Left for anywhere else: the bed is given back, a
 * booked job is cancelled and the journey ends, so D-335 closes the referral as it always has. A
 * patient the crew has already collected is left to the in-transit refusal.
 */
export function transferWhenLeaving(
  state: WardFlowState,
  admission: Admission,
  leaving: { destination: LeavingDestination; leftAt: Instant; now: Instant; role: WardFlowRole },
  helpers: {
    heldUnitGenderRefusal: typeof heldUnitGenderRefusal;
    reduceNested: ReduceNested;
    releaseMovementBed: typeof releaseMovementBed;
  },
): { state: WardFlowState; onTheWay: boolean; bedReleased: boolean } | { refusal: string } {
  const none = { state, onTheWay: false, bedReleased: false };
  const { destination, leftAt, now, role } = leaving;
  let current = state;
  let journey = openTransfer(state, admission);
  if (destination !== TRANSFERRED) {
    if (!journey || journey.stage === "moving" || journey.transport?.collectedAt !== undefined) return none;
    const ended: Movement = {
      ...journey,
      ...endedBedSearch(journey, now, "referrer_withdrew", { reason: "The patient left the sending ward" }),
    };
    const released = helpers.releaseMovementBed(state, journey, now);
    const next = {
      ...released,
      movements: released.movements.map((row) => (row.id === ended.id ? ended : row)),
    };
    const job = journey.transport;
    return {
      state:
        job === undefined || job.cancelledAt !== undefined
          ? next
          : appendNotices(next, [
              makeNotice(
                now,
                next.notices.length,
                "transport_cancelled_officer",
                { role: "officer" },
                officerTransportCancellationAbout(journey, state.admissions, journey.acceptedUnitId),
                `Transport for ${journey.id} was cancelled: the patient left the sending ward for somewhere else.`,
              ),
            ]),
      onTheWay: false,
      bedReleased: true,
    };
  }
  if (!journey) {
    const held = state.referrals.find((referral) => {
      const arm = transferSendingStay(state, referral)?.id === admission.id && acceptedWardArm(referral.destinations);
      return arm !== undefined && arm !== false && arm.heldBedNumber !== undefined;
    });
    const arm = held && acceptedWardArm(held.destinations);
    const unitId =
      arm?.acceptedUnitId ?? (arm?.destination.kind === "psychiatric_ward" ? arm.destination.unitId : undefined);
    if (!held || arm?.heldBedNumber === undefined || unitId === undefined) return none;
    const pulled = helpers.reduceNested(state, {
      type: "HOLD_REFERRAL_BED",
      role,
      now,
      referralId: held.id,
      unitId,
      actingUnitId: unitId,
      bedNumber: arm.heldBedNumber,
    });
    if (refusalOf(state, pulled) !== undefined) return none;
    current = pulled;
    journey = openTransfer(current, admission);
    if (!journey) return none;
  }
  const converted = current !== state;
  const refusal = leavingRefusal(current, journey, now, converted ? now : leftAt, helpers.heldUnitGenderRefusal);
  if (refusal) return { refusal };
  const left: Movement = {
    ...journey,
    stage: "moving",
    sendingWardLeftAt: leftAt,
    blocker: "None — in transit",
    stageChanges:
      journey.stage === "moving"
        ? journey.stageChanges
        : [...journey.stageChanges, { at: converted ? now : leftAt, from: journey.stage, to: "moving", by: role }],
  };
  const from = state.units.find((unit) => unit.id === admission.unitId)?.name ?? "the sending ward";
  return {
    state: appendNotices({ ...current, movements: current.movements.map((row) => (row.id === left.id ? left : row)) }, [
      makeNotice(
        now,
        current.notices.length,
        "transfer_on_the_way_ward",
        { role: "ward", placeId: left.acceptedUnitId },
        { movementId: left.id, unitId: left.acceptedUnitId },
        `The patient for ${left.id} has left ${from} and is on the way to you.`,
      ),
    ]),
    onTheWay: true,
    bedReleased: false,
  };
}
