import { isWardTransferJourney } from "./ward-left-on-transfer";
import { transferWhenLeaving } from "./ward-transfer-journey";
import { pulledBedAvailability } from "./ward-ready-beds";
import { closeSendingStayReferrals } from "./ward-flow-record-stay-events";
import { leftWardRefusal } from "./ward-left-ward";
import { departureFloor, enteredLateRefusal, happenedAtOr } from "./ward-entered-late";
import { withoutRecordNumbers } from "./ward-patient-resolver";
import { validCareChange, careChangeRefusal, applyCareChange, emptyCareJourney } from "./ward-care-journey";
import { PROTECTED_REFUSAL_REASONS, UNLINKED_CARE_REFUSAL } from "./ward-protected-refusal-reasons";
import { ON_BEHALF_REASON_REFUSAL, isOnBehalfReason } from "./ward-on-behalf-reason";
import {
  appendAudit,
  finiteInstant,
  governanceAuditEntry,
  isHistoryLine,
  reviewDecision,
  type AuditDecision,
} from "./ward-audit";
import { undoWindowRefusal } from "./ward-undo";
import { openRestrictivePracticeRefusal } from "./restrictive-practice/ward-restrictive-practice";
import { openReturnMovementRefusal } from "./ward-flow-record-stay-events";
import {
  INVOLUNTARY_DEPARTURE_NEXT_STEP,
  INVOLUNTARY_DEPARTURE_REFUSAL,
  departureNeedsPaperAuthority,
  readAlreadyLeftReason,
  stayLegalStatusIsInvoluntary,
  dischargeIdentity,
  dischargeMovement,
  readOpenedDischargeRecord,
  isDischargeOpenReceipt,
  validDischargeRequestNamespace,
  safeCounter,
  selectDischargeRecord,
  uniqueRecord,
  validRecordActor,
  type WardRecordActor,
  receivingWardRefusal,
} from "./ward-discharge-records";
import { isLeavingDestination, isFollowUpState } from "./ward-admissions";
import { lockedBedsFree, openBedsFree } from "@/components/ward-management/ward-bed-designation";
import { chooseBedNumber, endPreparationForSeatedBed } from "./ward-bed-numbers";
import { eligibility, adjustSexMix, mixSexOf } from "@/components/ward-management/ward-eligibility";
import { EVENT_ROLE, WARD_FLOW_ROLE_LABELS, type WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import type { MovementId, Movement } from "@/components/ward-management/ward-model";
import { lacksObservationStaff, remainingHighAcuityCapacity } from "@/components/ward-management/ward-admissions";
import type { ProtectedRecordEventHelpers, WardFlowState } from "./ward-flow-reducer";

/**
 * The protected record events: opening a discharge record, reviewing an audit event and taking
 * that review back, and recording a discharge, a follow-up or admission care. The reducer's
 * `reduceRecordEvent` and its refusal helper, moved here unchanged on 22 October 2026 for the line
 * cap. The reducer passes its helpers in, since this file may not import the reducer at run time.
 */
export type ProtectedRecordEvent = Extract<
  WardFlowEvent,
  {
    type:
      | "OPEN_DISCHARGE_RECORD"
      | "REVIEW_AUDIT_EVENT"
      | "UNDO_AUDIT_REVIEW"
      | "RECORD_PATIENT_DISCHARGE"
      | "RECORD_ADMISSION_FOLLOW_UP"
      | "RECORD_ADMISSION_CARE";
  }
>;

export { PROTECTED_REFUSAL_REASONS };

function protectedRefusal(
  state: WardFlowState,
  event: ProtectedRecordEvent,
  decision: AuditDecision,
  rejectionReason = PROTECTED_REFUSAL_REASONS[decision.reasonCode] ?? PROTECTED_REFUSAL_REASONS.none,
): WardFlowState {
  const rejected =
    finiteInstant(event.now) === null
      ? state
      : {
          ...state,
          rejections: [
            ...state.rejections,
            {
              id: `record-rejection-${state.auditSequence + 1}`,
              at: event.now,
              movementId: "none",
              attempted: event.type,
              reason: withoutRecordNumbers(rejectionReason),
            },
          ],
        };
  return appendAudit(state, rejected, event, decision);
}

export function reduceProtectedRecordEvent(
  state: WardFlowState,
  event: ProtectedRecordEvent,
  helpers: ProtectedRecordEventHelpers,
): WardFlowState {
  const {
    admissionLegalStatus,
    departAdmission,
    dischargeBlockingTransit,
    movementSourceAdmission,
    patientRecordIsInvoluntary,
    replaceAdmission,
    replaceUnit,
  } = helpers;
  const deny = (
    reasonCode: AuditDecision["reasonCode"],
    outcome: AuditDecision["outcome"] = "denied",
    rejectionReason?: string,
  ) => protectedRefusal(state, event, { outcome, reasonCode }, rejectionReason);
  // Role is inspected before any protected payload or legacy rejection helper.
  if (!EVENT_ROLE[event.type].includes(event.role))
    return deny("role", "denied", event.type === "UNDO_AUDIT_REVIEW" ? "Coordinator only" : undefined);
  if (finiteInstant(event.now) === null || !safeCounter(event.expectedGeneration)) return deny("invalid-payload");
  if (event.expectedGeneration !== state.worldGeneration) return deny("generation", "stale");

  if (event.type === "UNDO_AUDIT_REVIEW") {
    // v10 pass 2: takes back one review exactly — the review list returns to what it was before it.
    // The audit log keeps both the review and this undo; review ids are never reused.
    const review = uniqueRecord(state.auditReviews, event.reviewId);
    if (!review || review.generation !== state.worldGeneration)
      return deny("missing-or-inaccessible", "denied", "That review is not on record, so it cannot be undone");
    const index = state.auditReviews.indexOf(review);
    if (
      state.auditReviews.some(
        (other, at) => at > index && other.eventId === review.eventId && other.generation === review.generation,
      )
    )
      return deny("revision", "stale", "A later review of this event is on record; undo that one first");
    const windowRefusal = undoWindowRefusal(review.at, event.now);
    if (windowRefusal) return deny("transition", "denied", windowRefusal);
    return appendAudit(
      state,
      { ...state, auditReviews: state.auditReviews.filter((other) => other !== review) },
      event,
      { outcome: "accepted", reasonCode: "none" },
    );
  }

  if (event.type === "REVIEW_AUDIT_EVENT") {
    if (!safeCounter(event.expectedReviewCount) || !reviewDecision(event.decision)) return deny("invalid-payload");
    // v10 pass 2: the synthetic seeded governance entries (`ward-governance-seed.ts`) are reviewable
    // in prototype/demo mode only; `governanceAuditEntry` gates them off in live/shared mode.
    const entry = governanceAuditEntry(state, event.eventId);
    // D-222: a History line (one per save) is a record of who did what, never on the Review list.
    if (!entry || entry.generation !== state.worldGeneration || entry.category === "review" || isHistoryLine(entry))
      return deny("missing-or-inaccessible");
    const count = state.auditReviews.filter(
      (review) => review.eventId === entry.id && review.generation === state.worldGeneration,
    ).length;
    if (count !== event.expectedReviewCount) return deny("revision", "stale");
    if (!safeCounter(state.auditReviewSequence) || state.auditReviewSequence >= Number.MAX_SAFE_INTEGER)
      return deny("invalid-payload");
    const sequence = state.auditReviewSequence + 1;
    return appendAudit(
      state,
      {
        ...state,
        auditReviewSequence: sequence,
        auditReviews: [
          ...state.auditReviews,
          {
            id: `audit-review-${sequence}`,
            eventId: entry.id,
            generation: state.worldGeneration,
            at: event.now,
            byRole: "coordinator",
            decision: event.decision,
          },
        ],
      },
      event,
      { outcome: "accepted", reasonCode: "none" },
    );
  }

  // The coordinator may take every action (Josh, 10 Oct 2026) and acts for no single ward, so it is
  // scoped by role alone and its unit comes from the admission below.
  const actor = (
    event.role === "coordinator"
      ? { role: event.role }
      : "actingUnitId" in event
        ? { role: event.role, actingUnitId: event.actingUnitId }
        : "actingTeamId" in event
          ? { role: event.role, actingTeamId: event.actingTeamId }
          : { role: event.role }
  ) as WardRecordActor;
  if (!validRecordActor(actor)) return deny("scope");
  if (event.type === "OPEN_DISCHARGE_RECORD") {
    if (
      !safeCounter(event.requestId) ||
      (event.requestNamespace !== undefined && !validDischargeRequestNamespace(event.requestNamespace))
    )
      return deny("invalid-payload");
    // D-80 item 17: a coordinator opens a ward's clinical record on the ward's behalf, with a reason
    // from the closed list. Any other desk opens its own record and gives none.
    if (event.role === "coordinator" ? !isOnBehalfReason(event.onBehalfReason) : event.onBehalfReason !== undefined)
      return deny("invalid-payload", "denied", event.role === "coordinator" ? ON_BEHALF_REASON_REFUSAL : undefined);
    const previous = state.auditEvents.find((entry) =>
      isDischargeOpenReceipt(entry, {
        generation: state.worldGeneration,
        requestId: event.requestId,
        requestNamespace: event.requestNamespace,
      }),
    );
    if (previous) {
      const read = readOpenedDischargeRecord(state, actor, event.admissionId, {
        generation: event.expectedGeneration,
        requestId: event.requestId,
        ...(event.requestNamespace === undefined ? {} : { requestNamespace: event.requestNamespace }),
      });
      return read.status === "allowed" ? state : deny("missing-or-inaccessible");
    }
    if (selectDischargeRecord(state, actor, event.admissionId).status === "denied")
      return deny("missing-or-inaccessible");
    return appendAudit(state, state, event, { outcome: "accepted", reasonCode: "none" });
  }

  if (!safeCounter(event.expectedRevision)) return deny("invalid-payload");
  const admission = uniqueRecord(state.admissions, event.admissionId);
  const unit = uniqueRecord(
    state.units,
    event.role === "coordinator" ||
      ((event.type === "RECORD_ADMISSION_FOLLOW_UP" || event.type === "RECORD_ADMISSION_CARE") &&
        event.role === "community")
      ? admission?.unitId
      : event.actingUnitId,
  );
  if (!unit || !admission || !uniqueRecord(state.units, admission.unitId)) return deny("missing-or-inaccessible");
  if (admission.unitId !== unit.id) return deny("scope");
  const identity = dischargeIdentity(state, admission);
  // A care record (a revocation included) needs a linked patient (owner, 20 Oct 2026): say so plainly.
  if (identity.kind !== "linked" && event.type === "RECORD_ADMISSION_CARE")
    return deny("identity-link", "denied", UNLINKED_CARE_REFUSAL);
  if (identity.kind !== "linked" || identity.patient.id !== event.patientId) return deny("identity-link");
  const revision = state.dischargeRevisions[admission.id] ?? 0;
  if (!safeCounter(revision) || revision >= Number.MAX_SAFE_INTEGER) return deny("invalid-payload");
  if (revision !== event.expectedRevision) return deny("revision", "stale");
  if (event.type === "RECORD_ADMISSION_CARE") {
    if (selectDischargeRecord(state, actor, admission.id).status === "denied") return deny("scope");
    if (!validCareChange(event.change)) return deny("invalid-payload");
    if (event.role === "community" && !["follow_up", "contact", "plan", "document"].includes(event.change.kind))
      return deny("role");
    if (
      (admission.state !== "occupied" && admission.state !== "departed") ||
      (admission.arrivedAt !== null && event.now < admission.arrivedAt)
    )
      return deny("transition");
    if (
      event.role === "community" &&
      ((event.change.kind === "follow_up" && event.change.serviceId !== event.actingTeamId) ||
        (event.change.kind === "contact" &&
          admission.careJourney?.followUp &&
          admission.careJourney.followUp.serviceId !== event.actingTeamId))
    )
      return deny("scope");
    // D-30: only the central bed coordinator accepts an inter-ward transfer.
    if (
      event.change.kind === "transfer" &&
      ["accepted", "cancelled"].includes(event.change.step) &&
      event.role !== "coordinator"
    )
      return deny("role");
    if (
      event.change.kind === "transfer" &&
      ["accepted", "handover"].includes(event.change.step) &&
      !dischargeMovement(state, admission)
    )
      return deny(
        "transition",
        "denied",
        "Create a linked placement record through a ward referral or agreed repatriation before recording this transfer.",
      );
    const refusal = careChangeRefusal(admission, event.change, event.now);
    if (refusal) return deny("transition", "denied", refusal);
    if (event.change.kind === "transfer" && !uniqueRecord(state.units, event.change.receivingUnitId))
      return deny("missing-or-inaccessible");
    if (
      event.change.kind === "transport" &&
      event.change.authority === "none" &&
      ["ambulance", "service_vehicle", "police", "rfds"].includes(event.change.mode)
    ) {
      const patient = uniqueRecord(state.patients, admission.patientId);
      if (patientRecordIsInvoluntary(patient?.legalStatus) || stayLegalStatusIsInvoluntary(state, admission))
        return deny("transition", "denied", "Record the checked transport authority for this involuntary arrangement.");
    }
    if (event.change.kind === "legal" && event.change.authority === "5B") {
      const previous = admission.careJourney?.legal?.authority ?? dischargeMovement(state, admission)?.legalForm?.code;
      if (previous !== "5A" && previous !== "5B")
        return deny(
          "transition",
          "denied",
          "A Form 5B continuation needs a recorded Form 5A or earlier Form 5B for this stay.",
        );
    }
    // Q12 (clinical sitting 26 Dec 2026): a transfer's arrival may carry its real time, typed later.
    const transferArrived = event.change.kind === "transfer" && event.change.step === "arrived";
    if (!transferArrived && (event.happenedAt !== undefined || event.lateReason !== undefined))
      return deny("invalid-payload");
    const lateRefusal = enteredLateRefusal(event.happenedAt, event.now, event.lateReason, {
      at: Math.max(admission.arrivedAt ?? 0, admission.careJourney?.transfer?.recordedAt ?? 0) || undefined,
      message: "The time they arrived cannot be before the last recorded step of this transfer",
    });
    if (lateRefusal) return deny("invalid-payload", "denied", lateRefusal);
    const transferredAt = happenedAtOr(event);
    const careJourney = applyCareChange(
      admission.careJourney ?? emptyCareJourney(),
      event.change,
      event.now,
      WARD_FLOW_ROLE_LABELS[event.role],
    );
    let next = replaceAdmission(state, admission.id, {
      ...admission,
      careJourney,
      ...(event.change.kind === "follow_up"
        ? {
            followUp: {
              state: "arranged" as const,
              recordedAt: event.now,
              recordedBy: WARD_FLOW_ROLE_LABELS[event.role],
            },
          }
        : {}),
    });
    if (event.change.kind === "transfer" && event.change.step === "arrived") {
      if (event.role !== "coordinator" || admission.state !== "occupied") return deny("role");
      const receiving = uniqueRecord(state.units, event.change.receivingUnitId);
      const movement = dischargeMovement(state, admission);
      // Audit 2 E-09: judge the receiving ward on the stay's current legal status, not the status
      // the patient arrived with on the original movement. Used for the checks only; the recorded
      // movement below keeps its own field.
      const stayLegalStatus =
        movement === undefined ? undefined : (admissionLegalStatus(state, admission) ?? movement.legalStatus);
      const judged =
        movement === undefined ? undefined : { ...movement, legalStatus: stayLegalStatus as Movement["legalStatus"] };
      if (
        !receiving ||
        receiving.isClosed ||
        !safeCounter(receiving.empty.value) ||
        receiving.empty.value <= 0 ||
        !movement ||
        !judged ||
        !eligibility(judged, receiving, event.now).eligible
      )
        return deny(
          "transition",
          "denied",
          "The receiving ward must have a suitable available bed and a linked placement record.",
        );
      // This coordinator path allocates a new bed, so existing pulls still consume Ready
      // after a ward reconfirms capacity. PATIENT_ARRIVED keeps its physical-arrival exception.
      const livePulled = state.admissions.filter(
        (a) => a.unitId === receiving.id && a.state === "pulled" && a.movementId !== null,
      ).length;
      if (pulledBedAvailability(receiving, livePulled).ready <= 0)
        return deny("transition", "denied", "No Ready bed remains at the receiving ward.");
      if (
        state.admissions.some(
          (a) =>
            a.id !== admission.id &&
            a.patientId === admission.patientId &&
            (a.state === "occupied" || a.state === "pulled"),
        )
      )
        return deny("transition", "denied", "The patient already has another occupied or pulled bed.");
      const restrictiveRefusal = openRestrictivePracticeRefusal(unit.restrictivePractice, admission.id);
      if (restrictiveRefusal) return deny("transition", "denied", restrictiveRefusal);
      const returnRefusal = openReturnMovementRefusal(
        state.movements,
        admission.id,
        (movement) => movementSourceAdmission(state, movement),
        (movement) => isWardTransferJourney(movement, state.referrals),
      );
      if (returnRefusal) return deny("transition", "denied", returnRefusal);
      if (
        lacksObservationStaff(admission.observation, receiving, state.admissions) ||
        (admission.highAcuity && remainingHighAcuityCapacity(receiving, state.admissions) <= 0)
      )
        return deny("transition", "denied", "The receiving ward must have the required staffing capacity.");
      const bedKind =
        stayLegalStatus === "Voluntary" && openBedsFree(receiving) > 0 ? ("open" as const) : ("locked" as const);
      if (bedKind === "locked" && lockedBedsFree(receiving) <= 0) return deny("transition");
      // H10, D-210 (Josh, 14 Nov 2026): the receiving stay takes a real bed of the kind it takes.
      const receivingBed = chooseBedNumber(receiving, state, bedKind);
      const id = `transfer-${admission.id}-${revision + 1}`;
      const movementId: MovementId = `WF-${id}`;
      if (state.admissions.some((a) => a.id === id) || state.movements.some((m) => m.id === movementId))
        return deny("invalid-payload");
      next = departAdmission(
        next,
        { ...admission, careJourney },
        unit,
        transferredAt,
        "transferred-to-another-psychiatric-ward",
        event.role,
        false,
        false,
        undefined,
        receiving.id,
      );
      next = replaceUnit(next, receiving.id, {
        ...receiving,
        empty: { ...receiving.empty, value: receiving.empty.value - 1 },
        allocatable: { ...receiving.allocatable, value: receiving.allocatable.value - 1 },
        allocatableLocked: receiving.allocatableLocked - (bedKind === "locked" ? 1 : 0),
        sexMix: adjustSexMix(receiving.sexMix, mixSexOf(admission.gender, admission.sex), 1),
      });
      // The receiving stay starts its own discharge date plan: the date, its trail and the weekend
      // review ticks all belong to the sending ward's plan. Item 4: the Chief Psychiatrist notified
      // time belongs to the sending ward's stay too, so a new adult ward starts with the full notice.
      const {
        bedNumber: _sendingBedNumber,
        dischargeDateTrail: _sendingDateTrail,
        weekendDischargeReviews: _sendingWeekendReviews,
        chiefPsychiatristNotice: _sendingChiefPsychiatristNotice,
        ...admissionWithoutBedNumber
      } = admission;
      void _sendingBedNumber;
      void _sendingDateTrail;
      void _sendingWeekendReviews;
      void _sendingChiefPsychiatristNotice;
      next = {
        ...next,
        admissions: [
          // R2-3-6: this step records the arrival, so the stay it ends never reads "No arrival recorded".
          ...next.admissions.map((stay) =>
            stay.id === admission.id ? { ...stay, transferArrival: { state: "arrived" as const } } : stay,
          ),
          {
            ...admissionWithoutBedNumber,
            id,
            unitId: receiving.id,
            movementId,
            state: "occupied",
            bedKind,
            ...(receivingBed === undefined ? {} : { bedNumber: receivingBed }),
            pulledAt: transferredAt,
            arrivedAt: transferredAt,
            leftAt: null,
            leavingDestination: null,
            expectedDischargeAt: null,
            dischargeConfirmedAt: null,
            dischargeDateSetAt: null,
            dischargeDateSetBy: null,
            dischargeConfirmedBy: null,
            dischargeDateMoves: 0,
            blockReason: null,
            dischargeBarrier: null,
            dischargeCriteria: null,
            stepDownCandidate: false,
            awayAtEmergencyDepartmentSince: null,
            careJourney: { ...emptyCareJourney(), followUp: careJourney.followUp },
          },
        ],
        // A4-24: a transfer seated in a bed still being made ready ends that bed's marker.
        bedReleases: endPreparationForSeatedBed(next.bedReleases, next.admissions, receiving.id, receivingBed),
        movements: [
          ...next.movements,
          {
            ...movement,
            id: movementId,
            admissionId: id,
            acceptedUnitId: receiving.id,
            stage: "arrived",
            openedAt: transferredAt,
            referredAt: undefined,
            acceptedAt: undefined,
            referredUnitIds: [receiving.id],
            arrivalDetails: undefined,
            arrivalLateNotifiedAt: undefined,
            expectFlag: undefined,
            stageChanges: [
              { at: transferredAt, to: "arrived", by: event.role, reason: "Recorded ward transfer arrival" },
            ],
            transport: undefined,
            closure: { at: transferredAt, outcome: "arrived", reason: "Recorded ward transfer arrival" },
          },
        ],
        dischargeRevisions: { ...next.dischargeRevisions, [id]: 0 },
      };
    }
    return appendAudit(
      state,
      { ...next, dischargeRevisions: { ...next.dischargeRevisions, [admission.id]: revision + 1 } },
      event,
      { outcome: "accepted", reasonCode: "none" },
    );
  }
  if (event.type === "RECORD_ADMISSION_FOLLOW_UP") {
    if (typeof event.followUpState !== "string" || !isFollowUpState(event.followUpState))
      return deny("invalid-payload");
    if (
      (admission.state !== "occupied" && admission.state !== "departed") ||
      admission.leavingDestination === "died-on-the-ward"
    )
      return deny("transition");
    if (admission.arrivedAt !== null && event.now < admission.arrivedAt) return deny("invalid-payload");
    const next = replaceAdmission(state, admission.id, {
      ...admission,
      followUp: { state: event.followUpState, recordedAt: event.now, recordedBy: WARD_FLOW_ROLE_LABELS[event.role] },
    });
    return appendAudit(
      state,
      {
        ...next,
        dischargeRevisions: { ...next.dischargeRevisions, [admission.id]: revision + 1 },
      },
      event,
      { outcome: "accepted", reasonCode: "none" },
    );
  }
  if (!isLeavingDestination(event.leavingDestination)) return deny("invalid-payload");
  if (admission.state !== "occupied") return deny("transition");
  if (admission.arrivedAt !== null && event.now < admission.arrivedAt) return deny("invalid-payload");
  // D-339 item 3, Q12: a discharge may carry its real time, typed later (the last 24 hours, or an outage).
  const lateRefusal = enteredLateRefusal(
    event.happenedAt,
    event.now,
    event.lateReason,
    departureFloor(admission),
    state,
  );
  if (lateRefusal) return deny("invalid-payload", "denied", lateRefusal);

  // Involuntary patient discharge boundary (WA Mental Health Act 2014), one rule with the bed drawer.
  // Q27e (26 Dec 2026): it stops the step, except for someone who has already left, with a reason.
  const needsPaper = departureNeedsPaperAuthority(state, admission, event.leavingDestination);
  const alreadyLeftReason = readAlreadyLeftReason(event.alreadyLeftReason);
  if (event.alreadyLeftReason !== undefined && alreadyLeftReason === undefined) return deny("invalid-payload");
  if (needsPaper && alreadyLeftReason === undefined)
    return deny("transition", "denied", `${INVOLUNTARY_DEPARTURE_REFUSAL} ${INVOLUNTARY_DEPARTURE_NEXT_STEP}`);

  // PJ-02: an accepted transfer goes on its way with the patient, or gives its bed back.
  const transfer = transferWhenLeaving(
    state,
    admission,
    { destination: event.leavingDestination, leftAt: happenedAtOr(event), now: event.now, role: event.role },
    helpers,
  );
  if ("refusal" in transfer) return deny("transition", "denied", transfer.refusal);
  // Discharge blocked while in transit, inbound or outbound
  if (!transfer.onTheWay && dischargeBlockingTransit(state, admission)) {
    return deny("transition", "denied", "Patient is currently in transit to another facility.");
  }
  const restrictiveRefusal = openRestrictivePracticeRefusal(unit.restrictivePractice, admission.id);
  if (restrictiveRefusal) return deny("transition", "denied", restrictiveRefusal);
  const returnRefusal = openReturnMovementRefusal(
    transfer.state.movements,
    admission.id,
    (movement) => movementSourceAdmission(state, movement),
    (movement) => isWardTransferJourney(movement, state.referrals),
  );
  if (returnRefusal) return deny("transition", "denied", returnRefusal);
  // Item 18: "Left the ward" only for a discharge still waiting on transport.
  const awaitingTransport = event.awaitingTransport === true;
  const leftWardProblem = awaitingTransport
    ? leftWardRefusal(admission, state.bedReleases, event.leavingDestination)
    : null;
  if (leftWardProblem) return deny("transition", "denied", leftWardProblem);
  const receivingRefusal = receivingWardRefusal(state.units, admission, event);
  if (receivingRefusal) return deny("transition", "denied", receivingRefusal);
  return appendAudit(
    state,
    // D-335: a ward-to-ward transfer still open for this stay closes with the discharge.
    closeSendingStayReferrals(
      departAdmission(
        transfer.state,
        admission,
        unit,
        happenedAtOr(event),
        event.leavingDestination,
        event.role,
        awaitingTransport,
        event.bedReadyNow === true,
        needsPaper ? alreadyLeftReason : undefined,
        event.receivingUnitId,
      ),
      admission,
      event.now,
      event.role,
      event.leavingDestination,
      transfer.bedReleased,
    ),
    event,
    {
      outcome: "accepted",
      reasonCode: "none",
    },
  );
}
