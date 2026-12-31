// What happens after an examination that made no treatment order (Josh, 26 Dec 2026, replacing D-170
// item 3). Recording that outcome no longer ends the bed search: staff record "Going ahead as
// voluntary" or "Not going ahead", and only the second ends it and tells the ward.
import type { AuditDecision } from "./ward-audit";
import {
  AFTER_EXAMINATION_DECISIONS,
  type AfterExaminationDecision,
} from "@/components/ward-management/ward-after-examination";
import type { Instant } from "@/components/ward-management/ward-clock";
import { isExaminationAwaitingReleaseBlocker } from "@/components/ward-management/ward-examination-hold-up";
import type { ExaminationRecord } from "@/components/ward-management/ward-examination-record";
import { blockerAfterHold } from "@/components/ward-management/ward-examination-hold-lifted";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import { examinationOutcomeInSentence } from "@/components/ward-management/ward-legal-forms";
import type { Movement, Notice } from "@/components/ward-management/ward-model";
import type { RecordedFactEventHelpers } from "./ward-flow-record-events";
import type { WardFlowState } from "./ward-flow-reducer";
import { officerTransportCancellationAbout } from "./ward-transport-cancellation";

export type AfterExaminationEvent = {
  /** The decision after "No treatment order made", chosen from the list. It changes no form or legal status. */
  type: "RECORD_AFTER_EXAMINATION";
  role: WardFlowRole;
  now: Instant;
  movementId: string;
  decision: AfterExaminationDecision;
};

/**
 * The one ending of a bed search by an examination: a community treatment order before transport, or
 * "Not going ahead". Gives back any bed and tells the wards asked and the transport officer. The
 * form is deliberately left as it is (S1-5, TASK-L3-06, T7).
 */
export function endSearchAfterExamination(
  state: WardFlowState,
  movement: Movement,
  now: Instant,
  recorded: Pick<Movement, "examination" | "supersededExaminations"> & { examination: ExaminationRecord },
  helpers: RecordedFactEventHelpers,
): WardFlowState {
  const { appendNotices, endedBedSearch, makeNotice, releaseMovementBed, replaceMovement } = helpers;
  const outcome = recorded.examination.outcome;
  const withoutPulledBed = releaseMovementBed(state, movement, now);
  const acceptingUnitId = movement.acceptedUnitId;
  const hadLiveTransportJob = movement.transport !== undefined && movement.transport.cancelledAt === undefined;
  const updated: Movement = {
    ...movement,
    ...recorded,
    ...endedBedSearch(movement, now, "ed_outcome_recorded", {
      // F-15 (A3-4): the plain outcome words, never the stored code.
      reason: `Examination recorded (${examinationOutcomeInSentence(outcome)})`,
    }),
  };
  const next = replaceMovement(withoutPulledBed, movement.id, updated);
  const notices: Notice[] = [];
  let noticeCount = withoutPulledBed.notices.length;
  if (acceptingUnitId !== undefined && outcome === "revoked") {
    notices.push(
      makeNotice(
        now,
        noticeCount++,
        "examination_revoked_ward",
        { role: "ward", placeId: acceptingUnitId },
        { movementId: movement.id, unitId: acceptingUnitId },
        `The examination for ${movement.id} made no treatment order. The patient is not coming.`,
      ),
    );
  }
  if (hadLiveTransportJob) {
    notices.push(
      makeNotice(
        now,
        noticeCount++,
        "transport_cancelled_officer",
        { role: "officer" },
        officerTransportCancellationAbout(movement, state.admissions, acceptingUnitId),
        `Transport for ${movement.id} was cancelled (examination recorded: ${examinationOutcomeInSentence(outcome)}); no bed is pulled and nothing has been rebooked.`,
      ),
    );
  }
  for (const unitId of movement.referredUnitIds) {
    if (unitId === acceptingUnitId) continue;
    notices.push(
      makeNotice(
        now,
        noticeCount++,
        "ward_request_withdrawn",
        { role: "ward", placeId: unitId },
        { movementId: movement.id, unitId },
        `The request for ${movement.id} was withdrawn: examination recorded (${examinationOutcomeInSentence(outcome)}).`,
      ),
    );
  }
  return appendNotices(next, notices);
}

export function reduceAfterExamination(
  state: WardFlowState,
  event: AfterExaminationEvent,
  decision: AuditDecision,
  helpers: RecordedFactEventHelpers,
): WardFlowState {
  const { STAGE_TRANSITION_BLOCKERS, appendNotices, findMovement, makeNotice, movementHoldsBedByStage } = helpers;
  const { reject, replaceMovement } = helpers;
  const movement = findMovement(state, event.movementId);
  if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
  if (movement.closure)
    return reject(state, event, `cannot record what happens next for a closed movement (${movement.closure.reason})`);
  if (!AFTER_EXAMINATION_DECISIONS.includes(event.decision))
    return reject(state, event, "Choose what happens next from the list.");
  const examination = movement.examination;
  if (examination?.outcome !== "revoked")
    return reject(state, event, "No examination on this record made no treatment order.");
  if (examination.afterwards?.decision === event.decision) return reject(state, event, "This is already recorded.");
  const recorded: ExaminationRecord = {
    ...examination,
    afterwards: { decision: event.decision, at: event.now, by: event.role },
  };
  const accept = (next: WardFlowState): WardFlowState => {
    decision.outcome = "accepted";
    decision.reasonCode = "none";
    return next;
  };

  if (event.decision === "not_going_ahead") {
    // Audit 24-1 decision 3 stands: a held bed is given back only by a person releasing it, which
    // also ends the search.
    if (movement.admissionId !== undefined || movementHoldsBedByStage(movement))
      return reject(state, event, "A bed is still pulled. Release the bed to end this search.");
    return accept(endSearchAfterExamination(state, movement, event.now, { examination: recorded }, helpers));
  }

  // Going ahead: the search, any held bed and any transport job stay, and the hold on the move lifts.
  const updated: Movement = { ...movement, examination: recorded, examRevoked: undefined };
  if (isExaminationAwaitingReleaseBlocker(movement.blocker))
    updated.blocker = blockerAfterHold(movement, STAGE_TRANSITION_BLOCKERS);
  const next = replaceMovement(state, movement.id, updated);
  // The ward was told its bed waits on a person's decision, so it is told the decision.
  const wardWaiting = movement.acceptedUnitId !== undefined && movementHoldsBedByStage(movement);
  if (!wardWaiting) return accept(next);
  return accept(
    appendNotices(next, [
      makeNotice(
        event.now,
        state.notices.length,
        "examination_revoked_ward",
        { role: "ward", placeId: movement.acceptedUnitId! },
        { movementId: movement.id, unitId: movement.acceptedUnitId! },
        `${movement.id} is going ahead as voluntary. The bed stays pulled and the move can go on.`,
      ),
    ]),
  );
}
