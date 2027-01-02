// The RECORD_* events about a person's stay on the ward: leaving, trips to an emergency department,
// discharge blockers, leave, absence, handover, repatriation, clinical contact and support
// notifications. Moved out of `ward-flow-record-events.ts` unchanged, which hands these events here.
import { voluntaryAbsence } from "./ward-absence-words";
import { heldBedLabel } from "./ward-model-leave";
import { isClinicalFollowUp } from "./ward-clinical-follow-up";
import {
  plannedAdmissionLegalStatus,
  readAlreadyLeftReason,
  stayLegalStatusIsInvoluntary,
  receivingWardRefusal,
} from "./ward-discharge-records";
import { classifyLegalStatus } from "./ward-legal-status";
import { leaveStoppedByRestrictivePractice, restrictivePracticeInUse } from "./seclusion-in-use";
import { openRestrictivePracticeRefusal } from "./restrictive-practice/ward-restrictive-practice";
import { ALREADY_LEFT_REASONS } from "./ward-clinical-reasons";
import { enteredLateRefusal, happenedAtOr, lateReasonToKeep, type LateEntry } from "./ward-entered-late";
import { type Admission, isLeavingDestination } from "./ward-admissions";
import { stayBedKind } from "./ward-bed-numbers";
import { dischargeStillOpen } from "./ward-discharge-still-open";
import { leftWardRefusal } from "./ward-left-ward";
import { isWardTransferJourney, leftOnTransfer } from "./ward-left-on-transfer";
import { transferWhenLeaving } from "./ward-transfer-journey";
import { withStayHoldUp } from "./ward-stay-hold-up";
import { reopenedWardArm } from "./referrals/referral-arm-reopen";
import type { Instant } from "@/components/ward-management/ward-clock";
import {
  appendNotices,
  makeNotice,
  withTransferAbsenceNotices,
} from "@/components/ward-management/ward-flow-notice-steps";
import { WARD_FLOW_ROLE_LABELS, type WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import { type AuditDecision, finiteInstant } from "./ward-audit";
import { applyCareChange, recordedCommunityTransition } from "./ward-care-journey";
import type {
  ClinicalContactRecord,
  HandoverSignOffRecord,
  RepatriationRecord,
  WardFlowState,
} from "./ward-flow-reducer";
import type { RecordedFactEvent, RecordedFactEventHelpers } from "./ward-flow-record-events";
import { communityTeamById } from "@/components/ward-management/community/community-derivations";
import { cadNumberProblem } from "@/components/ward-management/ward-cad-number";
import { BED_RELEASE_BLOCKERS } from "@/components/ward-management/ward-change-reasons";
import { REPATRIATION_MODES } from "@/components/ward-management/ward-flow-events";
import {
  ABSENCE_STEPS,
  type LeaveBed,
  type Movement,
  type Notice,
  type Referral,
  TRANSPORT_LEGAL_STATUSES,
  TRANSPORT_PROVIDERS,
} from "@/components/ward-management/ward-model";
import { nextRuntimeIdNumber } from "@/components/ward-management/ward-runtime-ids";
import { scenarioHasSite, scenarioSite } from "@/components/ward-management/ward-scenarios";
import {
  SUPPORT_NOTIFICATION_OCCASIONS,
  SUPPORT_NOTIFICATION_OUTCOMES,
  SUPPORT_NOTIFICATION_PARTIES,
  SUPPORT_NOTIFICATION_REASON_MAX_CHARACTERS,
  SUPPORT_NOTIFICATION_WHO_MAX_CHARACTERS,
  type SupportNotificationRecord,
  admissionSupportNotificationSubject,
  movementSupportNotificationBeforeArrival,
  movementSupportNotificationSubject,
} from "@/components/ward-management/ward-support-notifications";

type RecordedStayEvent = Extract<
  RecordedFactEvent,
  {
    type:
      | "RECORD_LEAVING"
      | "MARK_TRANSPORT_COLLECTED"
      | "CLOSE_TRANSFER_ARRIVAL_CHECK"
      | "RECORD_AWAY_AT_EMERGENCY_DEPARTMENT"
      | "RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT"
      | "RECORD_STAY_DISCHARGE_BLOCKER"
      | "RECORD_LEAVE_BED"
      | "RECORD_ABSENT_WITHOUT_LEAVE"
      | "RECORD_ABSENCE_STEP"
      | "RECORD_HANDOVER_SIGN_OFF"
      | "RECORD_REPATRIATION"
      | "RECORD_CLINICAL_CONTACT"
      | "RECORD_SUPPORT_NOTIFICATION";
  }
>;

/**
 * Audit S-5: a stay cannot leave while a return journey that it sends is still open. The home
 * ward would keep a held bed for someone already discharged, and the arrival could never be
 * recorded.
 */
export function openReturnMovementRefusal(
  movements: readonly Movement[],
  admissionId: string,
  sourceOf?: (movement: Movement) => { id: string } | undefined,
  /** PJ-02: tells an accepted transfer's journey from a return home. */
  isTransfer: (movement: Movement) => boolean = () => false,
): string | undefined {
  if (
    movements.some(
      (movement) => movement.sourceAdmissionId === admissionId && !movement.closure && !isTransfer(movement),
    )
  )
    return "A return to the home hospital is still open for this patient. Release or withdraw it before they leave the ward";
  // Older saved ordinary transfers have no pin. Resolve them while the source is still occupied,
  // and protect only a destination hold: a referral being considered does not prevent discharge.
  return movements.some(
    (movement) =>
      !movement.closure &&
      // On the way already: the sending ward has recorded that the patient left on this transfer.
      !leftOnTransfer(movement) &&
      (movement.admissionId !== undefined ||
        movement.stage === "pulled" ||
        movement.stage === "handover_ready" ||
        movement.stage === "moving") &&
      (movement.sourceAdmissionId ?? movement.referralSourceAdmissionId ?? sourceOf?.(movement)?.id) === admissionId,
  )
    ? "A transfer still has a bed pulled for this patient. Release or withdraw it before they leave the ward"
    : undefined;
}

/** Q12: leave or an absence starts no earlier than the arrival, or the end of the leave before it. */
function afterArrivalAndLastLeave(stay: Admission) {
  const starts = [stay.arrivedAt, stay.endedLeaves?.at(-1)?.endedAt].filter((at) => typeof at === "number");
  return {
    at: starts.length === 0 ? undefined : Math.max(...starts),
    message: "It cannot start before the person arrived or before their last leave ended",
  };
}

/** Q12: what a time typed later keeps: when it was entered, and why when it was over 24 hours. */
function lateEntered(event: LateEntry & { now: Instant }) {
  return event.happenedAt === undefined ? {} : { recordedAt: event.now, ...lateReasonToKeep(event) };
}

export function reduceRecordedStayEvent(
  state: WardFlowState,
  event: RecordedStayEvent,
  decision: AuditDecision,
  helpers: RecordedFactEventHelpers,
): WardFlowState {
  const {
    departAdmission,
    dischargeBlockingTransit,
    dischargeMovement,
    findAdmission,
    findMovement,
    findUnit,
    movementSourceAdmission,
    nextLeaveBedId,
    nextReferralId,
    patientRecordIsInvoluntary,
    recordedByLabel,
    reject,
    replaceAdmission,
  } = helpers;
  switch (event.type) {
    /**
     * A patient leaves: the mirror of `PATIENT_ARRIVED`.
     *
     * `empty` rises by one, clamped to `unit.beds` so `unitCapacity`'s reconciliation identity
     * holds. `sexMix` falls for this person's sex, floored at zero. `allocatable` rises with
     * `empty`, once (owner decision: leaving is the discharge, and completes the person's bed
     * release if any).
     *
     * The admission is not deleted: it ends (`state: "departed"`, with instant and destination), so
     * the board, discharge dates and community hub can still see where they went.
     */
    case "RECORD_LEAVING": {
      if (finiteInstant(event.now) === null || !isLeavingDestination(event.leavingDestination)) {
        decision.reasonCode = "invalid-payload";
        return reject(state, event, "Departure needs a finite time and a listed destination");
      }
      const admission = findAdmission(state, event.admissionId);
      if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
      if (event.actingUnitId !== admission.unitId) {
        decision.reasonCode = "scope";
        return reject(
          state,
          event,
          `RECORD_LEAVING was raised acting as unit ${event.actingUnitId} but admission ${admission.id} belongs to unit ${admission.unitId}`,
        );
      }
      // Refused rather than treated as a no-op: a second discharge would overwrite `leftAt` with a
      // later instant and silently shorten the recorded stay of somebody who left hours earlier.
      if (admission.state === "departed") {
        return reject(state, event, `admission ${admission.id} has already left`);
      }
      // Only somebody in a bed can leave one. Giving back a pull is `RELEASE_PULL`'s job; routing
      // it here would credit a bed never lost.
      if (admission.state !== "occupied") {
        return reject(
          state,
          event,
          `admission ${admission.id} is ${admission.state}, and only somebody occupying a bed can leave one`,
        );
      }
      if (admission.arrivedAt !== null && event.now < admission.arrivedAt) {
        decision.reasonCode = "invalid-payload";
        return reject(state, event, "Departure cannot precede this admission's arrival");
      }
      // Item 18: "Left the ward" only for a discharge still waiting on transport.
      if (event.awaitingTransport === true) {
        const refusal = leftWardRefusal(admission, state.bedReleases, event.leavingDestination);
        if (refusal) return reject(state, event, refusal);
      }
      const receivingRefusal = receivingWardRefusal(state.units, admission, event);
      if (receivingRefusal) return reject(state, event, receivingRefusal);

      // Discharge blocked while in transit: a patient cannot be discharged while their transfer
      // ambulance is actively on the road.
      const linkedMovement = dischargeMovement(state, admission);
      // PJ-02: an accepted transfer goes on its way with the patient, or gives its bed back.
      const transfer = transferWhenLeaving(
        state,
        admission,
        { destination: event.leavingDestination, leftAt: event.now, now: event.now, role: event.role },
        helpers,
      );
      if ("refusal" in transfer) return reject(state, event, transfer.refusal);
      const transit = transfer.onTheWay ? undefined : dischargeBlockingTransit(state, admission);
      if (transit) {
        return reject(
          state,
          event,
          `cannot record leaving for admission ${admission.id}: patient is actively in transit (movement ${transit.id})`,
        );
      }

      // Involuntary patient discharge boundary (WA Mental Health Act 2014)
      let alreadyLeftReason: Admission["alreadyLeftReason"];
      const linkedPatient = admission.patientId ? state.patients.find((p) => p.id === admission.patientId) : undefined;
      if (
        patientRecordIsInvoluntary(linkedPatient?.legalStatus) ||
        stayLegalStatusIsInvoluntary(state, admission, linkedMovement)
      ) {
        if (
          event.leavingDestination === "discharged-to-the-community" ||
          event.leavingDestination === "left-against-advice"
        ) {
          if (
            !recordedCommunityTransition(admission, linkedMovement?.statusChanges.at(-1)?.at, event.leavingDestination)
          ) {
            // Q27e (26 Dec 2026): someone who has already left is still recorded, with a listed reason.
            alreadyLeftReason = readAlreadyLeftReason(event.alreadyLeftReason);
            // A revocation is a care record on a linked patient only (owner, 20 Oct 2026), so an
            // unlinked stay is told to link first rather than to record something it cannot.
            if (alreadyLeftReason === undefined)
              return reject(
                state,
                event,
                admission.patientId
                  ? `cannot record leaving for involuntary patient ${linkedPatient?.id ?? admission.id}: involuntary legal status prohibits unrevoked discharge to the community or left-against-advice`
                  : `cannot record leaving for admission ${admission.id}: the booking is involuntary. Link the patient to their record first, then record the revocation or community treatment order before discharge to the community or left-against-advice`,
              );
          }
        }
      }

      const unit = findUnit(state, admission.unitId);
      if (!unit) return reject(state, event, `no unit found for id ${admission.unitId}`);
      const restrictiveRefusal = openRestrictivePracticeRefusal(unit.restrictivePractice, admission.id);
      if (restrictiveRefusal) return reject(state, event, restrictiveRefusal);
      const returnRefusal = openReturnMovementRefusal(
        transfer.state.movements,
        admission.id,
        (movement) => movementSourceAdmission(state, movement),
        (movement) => isWardTransferJourney(movement, state.referrals),
      );
      if (returnRefusal) return reject(state, event, returnRefusal);

      decision.outcome = "accepted";
      decision.reasonCode = "none";
      // D-335: a transfer referral still open for this stay closes with it.
      return closeSendingStayReferrals(
        departAdmission(
          transfer.state,
          admission,
          unit,
          event.now,
          event.leavingDestination,
          event.role,
          event.awaitingTransport === true,
          event.bedReadyNow === true,
          alreadyLeftReason,
          event.receivingUnitId,
        ),
        admission,
        event.now,
        event.role,
        event.leavingDestination,
        transfer.bedReleased,
      );
    }

    case "MARK_TRANSPORT_COLLECTED": {
      // Item 18: the person who left the ward waiting for transport has gone. No bed figure moves:
      // the bed freed when they left the ward.
      if (finiteInstant(event.now) === null) {
        decision.reasonCode = "invalid-payload";
        return reject(state, event, "Collected needs a finite time");
      }
      const admission = findAdmission(state, event.admissionId);
      if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
      if (event.actingUnitId !== admission.unitId) {
        decision.reasonCode = "scope";
        return reject(
          state,
          event,
          `MARK_TRANSPORT_COLLECTED was raised acting as unit ${event.actingUnitId} but admission ${admission.id} belongs to unit ${admission.unitId}`,
        );
      }
      if (admission.state !== "departed" || admission.waitingForTransport === undefined) {
        return reject(state, event, `admission ${admission.id} is not waiting for transport`);
      }
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const collected: typeof admission = { ...admission };
      delete collected.waitingForTransport;
      // The projected discharge record changes too, so its revision moves: a protected-record
      // command carrying the revision from before collection is then refused as stale.
      const next = replaceAdmission(state, admission.id, collected);
      return {
        ...next,
        dischargeRevisions: {
          ...next.dischargeRevisions,
          [admission.id]: (state.dischargeRevisions[admission.id] ?? 0) + 1,
        },
      };
    }

    case "CLOSE_TRANSFER_ARRIVAL_CHECK": {
      // R2-3-6: a person says the missing arrival has been looked into. Nothing else moves.
      if (finiteInstant(event.now) === null) {
        decision.reasonCode = "invalid-payload";
        return reject(state, event, "Clearing a missing arrival needs a finite time");
      }
      const admission = findAdmission(state, event.admissionId);
      if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
      if (event.actingUnitId !== admission.unitId) {
        decision.reasonCode = "scope";
        return reject(
          state,
          event,
          `CLOSE_TRANSFER_ARRIVAL_CHECK was raised acting as unit ${event.actingUnitId} but admission ${admission.id} belongs to unit ${admission.unitId}`,
        );
      }
      if (dischargeStillOpen(admission, state) !== "transfer_arrival")
        return reject(state, event, `admission ${admission.id} has no missing arrival to clear`);
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const next = replaceAdmission(state, admission.id, {
        ...admission,
        transferArrival: { state: "closed", at: event.now, by: event.role },
      });
      return {
        ...next,
        dischargeRevisions: {
          ...next.dischargeRevisions,
          [admission.id]: (state.dischargeRevisions[admission.id] ?? 0) + 1,
        },
      };
    }

    case "RECORD_AWAY_AT_EMERGENCY_DEPARTMENT": {
      const admission = findAdmission(state, event.admissionId);
      if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
      if (event.actingUnitId !== admission.unitId) {
        return reject(
          state,
          event,
          `RECORD_AWAY_AT_EMERGENCY_DEPARTMENT was raised acting as unit ${event.actingUnitId} but admission ${admission.id} belongs to unit ${admission.unitId}`,
        );
      }
      // Only somebody in a bed can leave the ward and have it kept. A `waitlisted` or `pulled`
      // admission has never reached the ward; a `departed` one has no bed.
      if (admission.state !== "occupied") {
        return reject(
          state,
          event,
          `admission ${admission.id} is ${admission.state}, and only somebody occupying a bed can be away from it`,
        );
      }
      // Refused rather than overwritten: a later instant would silently shorten the recorded trip.
      if (admission.awayAtEmergencyDepartmentSince !== null) {
        return reject(state, event, `admission ${admission.id} is already recorded as away at an emergency department`);
      }
      // Leave, absence and a trip to ED are three different answers to "where are they now", so one
      // stay holds at most one of them. End the leave or the absence first.
      const heldBed = state.leaveBeds.find((bed) => bed.admissionId === admission.id);
      if (heldBed) {
        return reject(
          state,
          event,
          `admission ${admission.id} is ${heldBedLabel(heldBed, voluntaryAbsence(heldBed, state)).toLowerCase()} (${heldBed.id}); record the return first`,
        );
      }
      return replaceAdmission(state, admission.id, { ...admission, awayAtEmergencyDepartmentSince: event.now });
    }

    case "RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT": {
      const admission = findAdmission(state, event.admissionId);
      if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
      if (event.actingUnitId !== admission.unitId) {
        return reject(
          state,
          event,
          `RECORD_RETURNED_FROM_EMERGENCY_DEPARTMENT was raised acting as unit ${event.actingUnitId} but admission ${admission.id} belongs to unit ${admission.unitId}`,
        );
      }
      // Refused rather than written as `null`, which already means "on the ward": a control must
      // not report success for an act that did not happen.
      if (admission.awayAtEmergencyDepartmentSince === null) {
        return reject(state, event, `admission ${admission.id} is not recorded as away at an emergency department`);
      }
      // `state` is deliberately not checked: the guard above proves the admission is away, and a
      // state check could strand the badge permanently.
      return replaceAdmission(state, admission.id, { ...admission, awayAtEmergencyDepartmentSince: null });
    }

    case "RECORD_STAY_DISCHARGE_BLOCKER": {
      // The time joins the stay's hold-up log, so a non-finite one is refused before anything changes.
      if (!Number.isFinite(event.now)) return reject(state, event, `${event.type} requires a finite current time`);
      const admission = findAdmission(state, event.admissionId);
      if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
      if (event.actingUnitId !== admission.unitId) {
        return reject(
          state,
          event,
          `RECORD_STAY_DISCHARGE_BLOCKER was raised acting as unit ${event.actingUnitId} but admission ${admission.id} belongs to unit ${admission.unitId}`,
        );
      }
      // Blockers are chosen, never typed: a membership test, not a truthiness test.
      if (!event.blocker || !BED_RELEASE_BLOCKERS.includes(event.blocker)) {
        return reject(
          state,
          event,
          `RECORD_STAY_DISCHARGE_BLOCKER requires a blocker chosen from BED_RELEASE_BLOCKERS`,
        );
      }
      // Only somebody occupying a bed has a discharge to hold up; a waitlisted or departed stay does not.
      if (admission.state !== "occupied") {
        return reject(
          state,
          event,
          `admission ${admission.id} is ${admission.state}, and only somebody occupying a bed can have a discharge blocker`,
        );
      }
      return withStayHoldUp(state, admission, event.blocker, event);
    }

    case "RECORD_LEAVE_BED": {
      // Same claim-not-proof discipline as FLAG_BED_RELEASE's own field: this compares what the
      // caller SAID it was acting as against the unit the leave bed is being recorded against.
      if (event.actingUnitId !== event.unitId) {
        return reject(
          state,
          event,
          `RECORD_LEAVE_BED was raised acting as unit ${event.actingUnitId} but targets unit ${event.unitId}`,
        );
      }
      const unit = findUnit(state, event.unitId);
      if (!unit) return reject(state, event, `no unit found for id ${event.unitId}`);
      // Owner ruling 2026-09-25: a leave bed names the stay it belongs to, never a guessed one.
      const onLeave = findAdmission(state, event.admissionId);
      if (!onLeave) return reject(state, event, `no admission found for id ${event.admissionId}`);
      if (onLeave.unitId !== event.unitId) {
        return reject(
          state,
          event,
          `RECORD_LEAVE_BED names admission ${onLeave.id} on unit ${onLeave.unitId}, not unit ${event.unitId}`,
        );
      }
      if (onLeave.state !== "occupied") {
        return reject(
          state,
          event,
          `admission ${onLeave.id} is ${onLeave.state}, and only somebody occupying a bed can be on leave from it`,
        );
      }
      const current = state.leaveBeds.find((bed) => bed.admissionId === onLeave.id);
      if (current) return reject(state, event, `admission ${onLeave.id} is already on leave (${current.id})`);
      if (onLeave.awayAtEmergencyDepartmentSince !== null) {
        return reject(
          state,
          event,
          `admission ${onLeave.id} is away at an emergency department; record the return first`,
        );
      }
      // Clinical sitting 26 Dec 2026, Q27g: leave cannot start while seclusion or restraint is in use.
      // A person who has already left is still recorded, with a listed reason, so the record stays true.
      const alreadyLeft = event.alreadyLeftReason;
      if (alreadyLeft !== undefined && !(ALREADY_LEFT_REASONS as readonly string[]).includes(alreadyLeft))
        return reject(state, event, "RECORD_LEAVE_BED alreadyLeftReason must be chosen from ALREADY_LEFT_REASONS");
      const leaveStopped = leaveStoppedByRestrictivePractice(
        restrictivePracticeInUse(unit.restrictivePractice, onLeave.id),
      );
      if (leaveStopped && alreadyLeft === undefined) return reject(state, event, leaveStopped);
      // Q12 (clinical sitting 26 Dec 2026): the real time leave started may be typed later.
      const lateLeave = enteredLateRefusal(
        event.happenedAt,
        event.now,
        event.lateReason,
        afterArrivalAndLastLeave(onLeave),
      );
      if (lateLeave) return reject(state, event, lateLeave);
      const sequence = state.leaveBedSequence + 1;
      const created: LeaveBed = {
        id: nextLeaveBedId(sequence),
        unitId: unit.id,
        admissionId: onLeave.id,
        expectedReturn: event.expectedReturn,
        confirmedAt: happenedAtOr(event),
        ...lateEntered(event),
        confirmedBy: recordedByLabel(event.role, unit.name),
        kind: event.kind ?? "off_ward",
        ...(event.span === "day" || event.span === "overnight" ? { span: event.span } : {}),
        // #101 (Josh, 27 Oct 2026): kept as the ward answered it, never derived and never a refusal.
        ...(typeof event.psychiatristAuthorised === "boolean"
          ? { psychiatristAuthorised: event.psychiatristAuthorised }
          : {}),
        ...(typeof event.carerTold === "boolean" ? { carerTold: event.carerTold } : {}),
        ...(event.returnTimeNotKnown === true ? { returnTimeNotKnown: true as const } : {}),
        ...(leaveStopped && alreadyLeft !== undefined ? { alreadyLeftReason: alreadyLeft } : {}),
      };
      return { ...state, leaveBeds: [...state.leaveBeds, created], leaveBedSequence: sequence };
    }

    case "RECORD_ABSENT_WITHOUT_LEAVE": {
      const stay = findAdmission(state, event.admissionId);
      if (!stay) return reject(state, event, `no admission found for id ${event.admissionId}`);
      if (event.actingUnitId !== stay.unitId) {
        return reject(
          state,
          event,
          `RECORD_ABSENT_WITHOUT_LEAVE was raised acting as unit ${event.actingUnitId} but admission ${stay.id} is on unit ${stay.unitId}`,
        );
      }
      if (stay.state !== "occupied") {
        return reject(
          state,
          event,
          `admission ${stay.id} is ${stay.state}, and only somebody occupying a bed can be absent from it`,
        );
      }
      const current = state.leaveBeds.find((bed) => bed.admissionId === stay.id);
      if (current?.absentWithoutLeave) {
        return reject(
          state,
          event,
          `admission ${stay.id} is already recorded ${heldBedLabel(current, voluntaryAbsence(current, state)).toLowerCase()} (${current.id})`,
        );
      }
      if (stay.awayAtEmergencyDepartmentSince !== null) {
        return reject(state, event, `admission ${stay.id} is away at an emergency department; record the return first`);
      }
      // Q12 (clinical sitting 26 Dec 2026): the real time the absence began may be typed later.
      const lateAbsence = enteredLateRefusal(
        event.happenedAt,
        event.now,
        event.lateReason,
        current
          ? { at: current.confirmedAt, message: "The absence cannot start before the leave started" }
          : afterArrivalAndLastLeave(stay),
      );
      if (lateAbsence) return reject(state, event, lateAbsence);
      const since = happenedAtOr(event);
      const absence = { since, steps: [], ...lateEntered(event) };
      const told = (next: WardFlowState) =>
        withTransferAbsenceNotices(next, { admissionId: stay.id, unitId: stay.unitId }, event.now, true);
      if (current) {
        return told({
          ...state,
          leaveBeds: state.leaveBeds.map((bed) =>
            bed.id === current.id ? { ...bed, absentWithoutLeave: absence } : bed,
          ),
        });
      }
      // Absent straight from the ward: the bed is held as leave holds it, with the held bed's
      // return time set to when the absence was recorded. Ward surfaces check `absentWithoutLeave`
      // so it never reads as leave.
      const unit = findUnit(state, stay.unitId);
      if (!unit) return reject(state, event, `no unit found for id ${stay.unitId}`);
      const sequence = state.leaveBedSequence + 1;
      const created: LeaveBed = {
        id: nextLeaveBedId(sequence),
        unitId: unit.id,
        admissionId: stay.id,
        expectedReturn: since,
        confirmedAt: since,
        confirmedBy: recordedByLabel(event.role, unit.name),
        kind: "off_ward",
        absentWithoutLeave: absence,
      };
      return told({ ...state, leaveBeds: [...state.leaveBeds, created], leaveBedSequence: sequence });
    }

    case "RECORD_ABSENCE_STEP": {
      if (!(ABSENCE_STEPS as readonly string[]).includes(event.step)) {
        return reject(state, event, `${String(event.step)} is not a missing person step`);
      }
      const bed = state.leaveBeds.find((candidate) => candidate.admissionId === event.admissionId);
      if (!bed?.absentWithoutLeave) {
        return reject(state, event, `admission ${event.admissionId} is not recorded absent without leave`);
      }
      if (event.actingUnitId !== bed.unitId) {
        return reject(
          state,
          event,
          `RECORD_ABSENCE_STEP was raised acting as unit ${event.actingUnitId} but the absence is on unit ${bed.unitId}`,
        );
      }
      if (event.step === "return_order_made") {
        // A3-13 (Josh signed off): a voluntary stay is not on an order, so no return order step.
        // The screens hide it (absenceStepsFor); the server refuses it too (untested-537, INV-ACTION-230).
        // Refused only when the stay's own record (movement, else converted booking, else the patient
        // record) says voluntary and nothing on the stay or patient record says involuntary.
        const admission = findAdmission(state, event.admissionId);
        const patient = admission?.patientId
          ? state.patients.find((candidate) => candidate.id === admission.patientId)
          : undefined;
        const stayStatus = admission
          ? (dischargeMovement(state, admission)?.legalStatus ??
            plannedAdmissionLegalStatus(state, admission) ??
            patient?.legalStatus)
          : undefined;
        if (
          admission &&
          classifyLegalStatus(stayStatus) === "voluntary" &&
          !stayLegalStatusIsInvoluntary(state, admission) &&
          !patientRecordIsInvoluntary(patient?.legalStatus)
        ) {
          return reject(state, event, "A return order is not needed for a voluntary stay");
        }
      }
      if (bed.absentWithoutLeave.steps.some((done) => done.step === event.step)) {
        return reject(state, event, `${event.step} is already recorded for admission ${event.admissionId}`);
      }
      if (event.now < bed.absentWithoutLeave.since) {
        return reject(state, event, `${event.step} cannot be recorded before the absence began`);
      }
      const absentWithoutLeave = {
        ...bed.absentWithoutLeave,
        steps: [...bed.absentWithoutLeave.steps, { step: event.step, at: event.now }],
      };
      return {
        ...state,
        leaveBeds: state.leaveBeds.map((candidate) =>
          candidate.id === bed.id ? { ...candidate, absentWithoutLeave } : candidate,
        ),
      };
    }

    case "RECORD_HANDOVER_SIGN_OFF": {
      // Role, time and the ward only. Never a note, a name, or a claim that anyone was notified.
      // Decision 41: a ward signs off its own ward's sheet, so its sign-off names that ward. The
      // shared server refuses a ward desk's sign-off that names none (`commandScopeRefusal`).
      if (event.unitId !== undefined && !findUnit(state, event.unitId))
        return reject(state, event, `no ward found for id ${event.unitId}`);
      // Q67: a sign-off is one ward's sheet or the whole network's, never both.
      if (event.network === true && event.unitId !== undefined)
        return reject(state, event, "a sign-off names one ward or the whole network, not both");
      if (
        event.openChecks !== undefined &&
        (!Number.isInteger(event.openChecks) || event.openChecks < 0 || event.openChecks > 50)
      )
        return reject(state, event, "open checks must be a whole number");
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const recorded: HandoverSignOffRecord = {
        at: event.now,
        by: event.role,
        ...(event.unitId === undefined ? {} : { unitId: event.unitId }),
        ...(event.network === true ? { network: true } : {}),
        ...(event.openChecks ? { openChecks: event.openChecks } : {}),
      };
      const existing = Array.isArray(state.handoverSignOffs) ? state.handoverSignOffs : [];
      return { ...state, handoverSignOffs: [...existing, recorded] };
    }

    case "RECORD_REPATRIATION": {
      // Phone-log only. Never mints a transport job and never claims a booking went through.
      const admission = findAdmission(state, event.admissionId);
      if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
      if (admission.state === "departed" || admission.leftAt !== null) {
        return reject(state, event, `cannot initiate repatriation for discharged admission ${admission.id}`);
      }
      // MECH-5 (30 Nov 2026 audit): a return home opens only for a patient who is in the bed, not one still on the way.
      if (admission.state !== "occupied") {
        return reject(
          state,
          event,
          `cannot initiate repatriation for admission ${admission.id} until the patient has arrived`,
        );
      }
      // An ordinary admission keeps its source movement, which PATIENT_ARRIVED closes as "arrived";
      // only a journey that ended any other way blocks repatriation.
      const movement = state.movements.find((m) => m.id === admission.movementId);
      if (movement?.closure && movement.closure.outcome !== "arrived") {
        return reject(state, event, `cannot initiate repatriation for closed movement ${movement.id}`);
      }
      const existing = Array.isArray(state.repatriations) ? state.repatriations : [];
      const retainedRecord = existing.find((record) => record.admissionId === admission.id);
      if (state.movements.some((row) => row.sourceAdmissionId === admission.id && !row.closure)) {
        return reject(
          state,
          event,
          `admission ${admission.id} already has ${retainedRecord ? "a repatriation record and " : ""}an open ${
            state.movements.some(
              (row) =>
                row.sourceAdmissionId === admission.id && !row.closure && isWardTransferJourney(row, state.referrals),
            )
              ? "transfer"
              : "return"
          } journey`,
        );
      }
      const previousReturn = retainedRecord
        ? state.movements.findLast(
            (row) =>
              row.sourceAdmissionId === admission.id &&
              row.openedAt >= retainedRecord.at &&
              !isWardTransferJourney(row, state.referrals),
          )
        : undefined;
      // A withdrawn agreed journey is retained history, not an active plan for a new attempt.
      const existingRecord = previousReturn?.closure?.outcome === "did_not_proceed" ? undefined : retainedRecord;
      if (existingRecord && (existingRecord.receivingWardAgreed || event.receivingWardAgreed !== true)) {
        return reject(state, event, `admission ${admission.id} already has a repatriation record`);
      }
      if (!scenarioHasSite(state.scenario, event.homeHospital)) {
        return reject(state, event, `RECORD_REPATRIATION homeHospital ${event.homeHospital} does not name a real site`);
      }
      if (typeof event.receivingWardAgreed !== "boolean") {
        return reject(state, event, `RECORD_REPATRIATION receivingWardAgreed must be answered, and it has no default`);
      }
      if (!(REPATRIATION_MODES as readonly string[]).includes(event.mode)) {
        return reject(state, event, `RECORD_REPATRIATION mode must be chosen from REPATRIATION_MODES`);
      }
      // Form rule (design audit W13, Josh's card 3, 5 Nov 2026): the provider and depart time warn
      // and may be absent, and a blank CAD is "CAD to follow". Each one given is still checked.
      if (event.provider !== undefined && !(TRANSPORT_PROVIDERS as readonly string[]).includes(event.provider)) {
        return reject(state, event, `RECORD_REPATRIATION provider must be chosen from TRANSPORT_PROVIDERS`);
      }
      if (typeof event.cadNumber !== "string") {
        return reject(state, event, `RECORD_REPATRIATION cadNumber must be typed text or left blank`);
      }
      // The same CAD rule as BOOK_TRANSPORT and the return plan form (HAZ-03). The receiving ward's
      // agreement re-sends the plan's number, which a device may hold only as the typed-text
      // placeholder, so a number the record already carries is not checked again.
      if (event.cadNumber.trim() !== "" && event.cadNumber.trim() !== existingRecord?.cadNumber) {
        const cadProblem = cadNumberProblem(event.cadNumber);
        if (cadProblem !== undefined) {
          return reject(state, event, `RECORD_REPATRIATION cadNumber refused: ${cadProblem}`);
        }
      }
      if (!TRANSPORT_LEGAL_STATUSES.includes(event.transportLegalStatus)) {
        return reject(
          state,
          event,
          `RECORD_REPATRIATION transportLegalStatus must be chosen from TRANSPORT_LEGAL_STATUSES`,
        );
      }
      if (
        event.estimatedAt !== undefined &&
        (typeof event.estimatedAt !== "number" || !Number.isFinite(event.estimatedAt))
      ) {
        return reject(state, event, `RECORD_REPATRIATION estimatedAt must be a real time when it is given`);
      }
      // Audit S-4: the return journey's legal status is read against the stay's own record. A
      // "Voluntary" return for a patient recorded as involuntary would open unauthorised wards to
      // the journey and let the home stay be discharged without a revocation.
      const repatriationPatient = admission.patientId
        ? state.patients.find((patient) => patient.id === admission.patientId)
        : undefined;
      const stayIsInvoluntary =
        patientRecordIsInvoluntary(repatriationPatient?.legalStatus) || stayLegalStatusIsInvoluntary(state, admission);
      if (event.transportLegalStatus === "voluntary" && stayIsInvoluntary) {
        return reject(
          state,
          event,
          "This patient is recorded as involuntary. Choose Involuntary for the return, or record the change of legal status first",
        );
      }
      const currentLegalForm = stayIsInvoluntary ? dischargeMovement(state, admission)?.legalForm : undefined;
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      // One home hospital for the record and for the return movement: an agreement that arrives
      // naming a different site never moves the one the plan was sent to.
      const homeHospital = existingRecord?.homeHospital ?? event.homeHospital;
      // #177 (Josh, 27 Oct 2026): the involuntary return's answers, as given. An agreement that does
      // not repeat them keeps the plan's own. Never derived and never a refusal.
      const form4CReceived =
        typeof event.form4CReceived === "boolean" ? event.form4CReceived : existingRecord?.form4CReceived;
      const escortRequired =
        typeof event.escortRequired === "boolean" ? event.escortRequired : existingRecord?.escortRequired;
      // W13: an agreement that does not repeat the plan's provider or depart time keeps the plan's
      // own. The plan form is closed once recorded, so the only event that meets a record is the
      // receiving ward's agreement, and no one can clear these on purpose through it.
      const provider = event.provider ?? existingRecord?.provider;
      const estimatedAt = event.estimatedAt ?? existingRecord?.estimatedAt;
      let earlier = existingRecord?.earlier;
      if (retainedRecord && !existingRecord) {
        const { earlier: previous, ...priorPlan } = retainedRecord;
        earlier = [...(previous ?? []), priorPlan];
      }
      const recorded: RepatriationRecord = {
        admissionId: admission.id,
        ...(earlier ? { earlier } : {}),
        at: existingRecord?.at ?? event.now,
        by: existingRecord?.by ?? event.role,
        homeHospital,
        receivingWardAgreed: event.receivingWardAgreed,
        ...(event.receivingWardAgreed && existingRecord ? { agreedAt: event.now, agreedBy: event.role } : {}),
        mode: event.mode,
        ...(provider === undefined ? {} : { provider }),
        cadNumber: event.cadNumber.trim(),
        transportLegalStatus: event.transportLegalStatus,
        ...(estimatedAt === undefined ? {} : { estimatedAt }),
        ...(form4CReceived === undefined ? {} : { form4CReceived }),
        ...(escortRequired === undefined ? {} : { escortRequired }),
      };
      let nextMovements = state.movements;
      let nextSequence = state.referralSequence;
      if (event.receivingWardAgreed) {
        nextSequence = state.referralSequence + 1;
        let returnMovementId = nextReferralId(nextSequence);
        while (state.movements.some((m) => m.id === returnMovementId)) {
          nextSequence++;
          returnMovementId = nextReferralId(nextSequence);
        }
        const currentUnit = findUnit(state, admission.unitId);
        const targetSite = scenarioSite(state.scenario, homeHospital);
        const targetHealthService = targetSite?.service ?? "North Metro";

        const returnMovement: Movement = {
          id: returnMovementId,
          patientId: admission.patientId ?? undefined,
          // PJ-25: the return starts at the ward that has the patient, never at an ED.
          originUnitId: admission.unitId,
          openedAt: event.now,
          referralId: admission.referralId ?? undefined,
          referralAbsence: admission.referralId ? undefined : { reason: "not_asked", at: event.now },
          flaggedUrgent: false,
          urgency: 2,
          cohort: currentUnit?.cohort ?? "Adult",
          // D-210 (Josh, 14 Nov 2026), ruling 9: the bed the person holds now decides, not whether the
          // ward has any locked beds. Only a stay whose bed kind cannot be known stays Secure.
          security:
            (currentUnit ? stayBedKind(currentUnit, admission) : admission.bedKind) === "open" ? "Open" : "Secure",
          sex: admission.sex,
          gender: admission.gender,
          tentativeDiagnosis: admission.tentativeDiagnosis ?? undefined,
          observation: admission.observation,
          highAcuity: admission.highAcuity,
          legalStatus: event.transportLegalStatus === "involuntary" ? "Involuntary inpatient" : "Voluntary",
          ...(currentLegalForm ? { legalForm: currentLegalForm } : {}),
          statusChanges: [],
          urgencyChanges: [],
          overrides: [],
          stage: "placement_requested",
          owner: currentUnit?.name ?? "Sending ward",
          referredUnitIds: [],
          declines: [],
          blocker: `Repatriation to ${targetSite?.name ?? homeHospital} (${targetHealthService}) agreed; waiting for a bed from ${currentUnit?.name ?? "the sending ward"}`,
          withdrawnReferrals: [],
          unwinds: [],
          stageChanges: [{ at: event.now, to: "placement_requested", by: event.role }],
          homeRegion: admission.homeRegion ?? undefined,
          sourceAdmissionId: admission.id,
        };
        nextMovements = [...state.movements, returnMovement];
      }
      return {
        ...state,
        repatriations: retainedRecord
          ? existing.map((record) => (record.admissionId === admission.id ? recorded : record))
          : [...existing, recorded],
        movements: nextMovements,
        referralSequence: nextSequence,
      };
    }

    case "RECORD_CLINICAL_CONTACT": {
      // Contacting a team is this record, not a sent message.
      const team = communityTeamById(event.teamId);
      if (!team)
        return reject(state, event, `RECORD_CLINICAL_CONTACT teamId ${event.teamId} does not name a real team`);
      if (event.followUp !== undefined && !isClinicalFollowUp(event.followUp))
        return reject(state, event, "RECORD_CLINICAL_CONTACT followUp must be a UMRN and a listed result");
      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const recorded: ClinicalContactRecord = {
        teamId: team.id,
        at: event.now,
        by: event.role,
        // Item 120: only the two checked fields are kept.
        ...(event.followUp ? { followUp: { umrn: event.followUp.umrn, result: event.followUp.result } } : {}),
      };
      const existing = Array.isArray(state.clinicalContacts) ? state.clinicalContacts : [];
      return { ...state, clinicalContacts: [...existing, recorded] };
    }

    case "RECORD_SUPPORT_NOTIFICATION": {
      // Advisory only: records what a person says happened. Never decides whether a notice is
      // legally required, never computes when, never blocks a move.
      if (finiteInstant(event.now) === null)
        return reject(state, event, "RECORD_SUPPORT_NOTIFICATION now must be a finite instant");
      if (!SUPPORT_NOTIFICATION_OCCASIONS.includes(event.occasion))
        return reject(state, event, "RECORD_SUPPORT_NOTIFICATION occasion is not one this checklist covers");
      if (!SUPPORT_NOTIFICATION_PARTIES.includes(event.party))
        return reject(
          state,
          event,
          "RECORD_SUPPORT_NOTIFICATION party must be the carer, personal support person or MHAS",
        );
      if (!SUPPORT_NOTIFICATION_OUTCOMES.includes(event.outcome))
        return reject(state, event, "RECORD_SUPPORT_NOTIFICATION outcome must be told or not applicable");

      // Item 15 (D-134 item 2): the emergency department records only the advocacy notice on an
      // arrival, never a discharge notice (Codex, #1609).
      if (event.role === "ed" && (event.party !== "mhas" || event.occasion === "discharge"))
        return reject(
          state,
          event,
          "the emergency department records only the advocacy service notice, before the patient arrives",
        );

      let subjectId: string;
      if (event.occasion === "discharge") {
        if (event.admissionId === undefined || event.movementId !== undefined)
          return reject(state, event, "a discharge notification names the admission, not a movement");
        const admission = findAdmission(state, event.admissionId);
        if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
        if (!admissionSupportNotificationSubject(admission, state))
          return reject(
            state,
            event,
            `admission ${admission.id} is not a completed discharge of an involuntary patient`,
          );
        subjectId = admission.id;
      } else {
        if (event.movementId === undefined || event.admissionId !== undefined)
          return reject(state, event, "an admission or transfer notification names the movement, not an admission");
        const movement = findMovement(state, event.movementId);
        if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
        // Item 15 (D-134 item 2): the emergency department records only the advocacy notice, and
        // only before arrival, from the arrival checklist. Everything else stays with the ward.
        const beforeArrival =
          event.role === "ed" ? movementSupportNotificationBeforeArrival(movement, state.referrals) : undefined;
        if (event.role === "ed" && (event.party !== "mhas" || !beforeArrival))
          return reject(
            state,
            event,
            "the emergency department records only the advocacy service notice, before the patient arrives",
          );
        const subject = beforeArrival ?? movementSupportNotificationSubject(movement, state.referrals);
        if (!subject)
          return reject(state, event, `movement ${movement.id} is not a completed arrival of an involuntary patient`);
        if (subject.occasion !== event.occasion)
          return reject(state, event, `movement ${movement.id} is a ${subject.occasion}, not a ${event.occasion}`);
        subjectId = movement.id;
      }

      const base = { occasion: event.occasion, subjectId, party: event.party, at: event.now, by: event.role };
      let detail: Pick<SupportNotificationRecord, "outcome" | "who" | "contactedAt" | "reason">;
      if (event.outcome === "told") {
        if (event.reason !== undefined)
          return reject(state, event, "a told notification carries no not-applicable reason");
        // Refused, never shortened: a truncated name silently drops whatever was typed last.
        const who = (event.who ?? "").trim();
        if (who.length === 0) return reject(state, event, "say who was told");
        if (who.length > SUPPORT_NOTIFICATION_WHO_MAX_CHARACTERS)
          return reject(
            state,
            event,
            `who is ${who.length} characters and the limit is ${SUPPORT_NOTIFICATION_WHO_MAX_CHARACTERS}`,
          );
        const contactedAt = event.contactedAt ?? event.now;
        if (finiteInstant(contactedAt) === null || contactedAt > event.now)
          return reject(state, event, "the time they were told must be a real time no later than now");
        detail = { outcome: "told", who, contactedAt };
      } else {
        if (event.who !== undefined || event.contactedAt !== undefined)
          return reject(state, event, "a not-applicable notification names nobody and no time");
        const reason = (event.reason ?? "").trim();
        if (reason.length === 0) return reject(state, event, "say why it does not apply");
        if (reason.length > SUPPORT_NOTIFICATION_REASON_MAX_CHARACTERS)
          return reject(
            state,
            event,
            `reason is ${reason.length} characters and the limit is ${SUPPORT_NOTIFICATION_REASON_MAX_CHARACTERS}`,
          );
        detail = { outcome: "not_applicable", reason };
      }

      decision.outcome = "accepted";
      decision.reasonCode = "none";
      const existing = Array.isArray(state.supportNotifications) ? state.supportNotifications : [];
      // Never the length alone: an Undo removes a record, and the next one must not reuse a live id (ENG-01).
      const number = nextRuntimeIdNumber(
        existing.map((record) => record.id),
        "SN-",
        existing.length + 1,
      );
      const recorded: SupportNotificationRecord = { id: `SN-${number}`, ...base, ...detail };
      return { ...state, supportNotifications: [...existing, recorded] };
    }
  }
  return state;
}

/**
 * D-335 (Josh, 2 Dec 2026): when the sending ward discharges a patient, a ward-to-ward transfer
 * referral still open for that stay closes in the same act, with the reason "patient left the
 * sending ward". Discharge stays allowed while a referral is being considered (see
 * `openReturnMovementRefusal`); without this the referral stayed accepted, or waiting, for a
 * patient who had gone, and a bed could still be pulled for them.
 *
 * Only a referral with no bed journey and no stay of its own is closed here: a journey has its own
 * guards, and a referral already used for a bed is not this stay's transfer any more. An accepted
 * answer is taken back (any bed held for it is released); every answer still waiting is marked
 * withdrawn, as a referrer's withdrawal marks it, so the referral is settled and leaves the queue.
 */
const SENDING_WARD_LEFT_REASON = "patient left the sending ward";

function sendingStayReferrals(state: WardFlowState, admission: Admission): Referral[] {
  if (admission.patientId === undefined) return [];
  return state.referrals.filter(
    (referral) =>
      referral.source === "psychiatric_ward" &&
      referral.originUnitId === admission.unitId &&
      referral.patientId === admission.patientId &&
      referral.destinations.some(
        (arm) =>
          arm.withdrawnAt === undefined &&
          arm.destination.kind === "psychiatric_ward" &&
          (arm.state === "queued" || arm.state === "accepted"),
      ) &&
      !state.movements.some(
        (movement) =>
          movement.referralId === referral.id &&
          // Open, or already used: a transfer that arrived is not this stay's any more.
          (movement.closure === undefined || movement.closure.outcome === "arrived"),
      ) &&
      !state.admissions.some(
        (stay) =>
          stay.id !== admission.id &&
          stay.referralId === referral.id &&
          (stay.state === "pulled" || stay.state === "occupied"),
      ),
  );
}

/**
 * Engine audit item 6 (1 Dec 2026), the care-record twin of D-335: an accepted (or handed over)
 * care transfer is cancelled when the stay leaves for anywhere but another psychiatric ward, because
 * a departed stay can no longer record a cancellation. Same stamp the coordinator's cancel writes.
 */
function cancelOpenCareTransfer(
  state: WardFlowState,
  admission: Admission,
  leavingDestination: string,
  now: Instant,
  role: WardFlowRole,
): WardFlowState {
  const current = state.admissions.find((stay) => stay.id === admission.id);
  const transfer = current?.careJourney?.transfer;
  if (!current?.careJourney || !transfer) return state;
  if (transfer.step !== "accepted" && transfer.step !== "handover") return state;
  if (leavingDestination === "transferred-to-another-psychiatric-ward") return state;
  const careJourney = applyCareChange(
    current.careJourney,
    { kind: "transfer", receivingUnitId: transfer.receivingUnitId, step: "cancelled" },
    now,
    WARD_FLOW_ROLE_LABELS[role],
  );
  return {
    ...state,
    admissions: state.admissions.map((stay) => (stay.id === admission.id ? { ...current, careJourney } : stay)),
  };
}

export function closeSendingStayReferrals(
  stateBefore: WardFlowState,
  admission: Admission,
  now: Instant,
  role: WardFlowRole,
  leavingDestination: string,
  /** PJ-02: the transfer's pulled bed was given back in the same act, before this runs. */
  bedReleased = false,
): WardFlowState {
  const state = cancelOpenCareTransfer(stateBefore, admission, leavingDestination, now, role);
  const referrals = sendingStayReferrals(state, admission);
  if (referrals.length === 0) return state;
  const recordedBy = WARD_FLOW_ROLE_LABELS[role];
  const notices: Notice[] = [];
  let count = state.notices.length;
  const closed = new Map<string, Referral>();
  for (const referral of referrals) {
    const destinations = referral.destinations.map((arm) => {
      if (arm.withdrawnAt !== undefined) return arm;
      if (arm.state === "accepted" && arm.destination.kind === "psychiatric_ward") {
        const unitId = arm.acceptedUnitId ?? arm.destination.unitId;
        notices.push(
          makeNotice(
            now,
            count++,
            "referral_revoked_ward",
            { role: "ward", placeId: unitId },
            { referralId: referral.id, unitId },
            `This transfer is closed: ${SENDING_WARD_LEFT_REASON}. The patient is not coming${arm.heldBedNumber !== undefined || bedReleased ? ", and the bed held for them is released" : ""}.`,
          ),
        );
        return { ...reopenedWardArm(arm, now), withdrawnAt: now, withdrawalRecordedBy: recordedBy };
      }
      // Only the ward-to-ward transfer closes: a community follow-up arm is the service the patient
      // needs after leaving, so it is left as it is.
      if (arm.state === "queued" && arm.destination.kind === "psychiatric_ward") {
        const unitId = arm.destination.unitId;
        notices.push(
          makeNotice(
            now,
            count++,
            "ward_request_withdrawn",
            { role: "ward", placeId: unitId },
            { referralId: referral.id, unitId },
            `This transfer request is closed: ${SENDING_WARD_LEFT_REASON}.`,
          ),
        );
        return { ...arm, withdrawnAt: now, withdrawalRecordedBy: recordedBy };
      }
      return arm;
    });
    closed.set(referral.id, { ...referral, destinations });
  }
  const next: WardFlowState = {
    ...state,
    referrals: state.referrals.map((referral) => closed.get(referral.id) ?? referral),
  };
  return appendNotices(next, notices);
}
