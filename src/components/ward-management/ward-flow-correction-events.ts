// Clinical sitting 26 Dec 2026, Q11: correcting an examination outcome, a seclusion or restraint
// time, or a ward incident after its Undo has closed. The old values are kept on the record and a
// listed reason is required. Who may correct is `ward-record-corrections.ts`.
import type { AuditDecision } from "./ward-audit";
import { overlapRefusal, startWhileAwayRefusal } from "./restrictive-practice/restrictive-practice-clash";
import {
  WARD_INCIDENT_CATEGORY_IDS,
  RESTRICTIVE_PRACTICE_IDS,
  type RestrictivePractice,
  type WardIncidentCategory,
} from "./restrictive-practice/ward-restrictive-practice";
import type { EntryCorrectionReason } from "@/components/ward-management/ward-clinical-reasons";
import type { Instant } from "@/components/ward-management/ward-clock";
import {
  examinedRefusal,
  examinedToKeep,
  type Examined,
  type ExaminationRecord,
} from "@/components/ward-management/ward-examination-record";
import { examinationStopsMove } from "@/components/ward-management/ward-after-examination";
import { blockerAfterHold } from "@/components/ward-management/ward-examination-hold-lifted";
import { isExaminationAwaitingReleaseBlocker } from "@/components/ward-management/ward-examination-hold-up";
import type { RecordedFactEventHelpers } from "./ward-flow-record-events";
import type { RestrictivePracticeHelpers } from "./ward-flow-restrictive-practice-events";
import type { WardFlowState } from "./ward-flow-reducer";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import { EXAMINATION_OUTCOMES, type ExaminationOutcome, type Movement } from "@/components/ward-management/ward-model";
import {
  CORRECTION_CHANGED_REFUSAL,
  CORRECTION_REASON_REFUSAL,
  CORRECTION_SAME_REFUSAL,
  correctingDeskOf,
  correctionDeskRefusal,
  episodeCorrectionRefusal,
  isEntryCorrectionReason,
  roleOfLabel,
} from "@/components/ward-management/ward-record-corrections";

export type CorrectExaminationEvent = {
  /**
   * Corrects the current examination. `expectedAt` and `expectedOutcome` are what the screen showed,
   * so a correction is never laid over somebody else's. The bed search follows a corrected outcome
   * forwards only: an outcome that ends it still ends it, "No treatment order made" waits for staff to
   * record what happens next, and one that already ended it never reopens it.
   */
  type: "CORRECT_EXAMINATION";
  role: WardFlowRole;
  now: Instant;
  movementId: string;
  expectedAt: Instant;
  expectedOutcome: ExaminationOutcome;
  outcome: ExaminationOutcome;
  /** When the outcome was decided. */
  at: Instant;
  examined?: Examined;
  reason: EntryCorrectionReason;
};

export type CorrectRestrictivePracticeEvent = {
  /** Corrects a seclusion or restraint entry. An end once recorded can move but never be taken away. */
  type: "CORRECT_RESTRICTIVE_PRACTICE";
  role: WardFlowRole;
  now: Instant;
  unitId: string;
  actingUnitId?: string;
  episodeId: string;
  expectedStartedAt: Instant;
  expectedEndedAt: Instant | null;
  practice: RestrictivePractice;
  startedAt: Instant;
  /** Sent only for an episode already recorded as ended. */
  endedAt?: Instant;
  reason: EntryCorrectionReason;
};

export type CorrectWardIncidentEvent = {
  type: "CORRECT_WARD_INCIDENT";
  role: WardFlowRole;
  now: Instant;
  unitId: string;
  actingUnitId?: string;
  incidentId: string;
  expectedAt: Instant;
  category: WardIncidentCategory;
  at: Instant;
  reason: EntryCorrectionReason;
};

export type EntryCorrectionEvent = CorrectExaminationEvent | CorrectRestrictivePracticeEvent | CorrectWardIncidentEvent;

/** The two outcomes that end a bed search (or hold its bed for a person to release). */
const endsSearch = (outcome: ExaminationOutcome) => outcome === "community_order" || outcome === "revoked";

export function reduceExaminationCorrection(
  state: WardFlowState,
  event: CorrectExaminationEvent,
  decision: AuditDecision,
  helpers: RecordedFactEventHelpers,
): WardFlowState {
  const { STAGE_TRANSITION_BLOCKERS, appendNotices, findMovement, makeNotice, movementHoldsBedByStage } = helpers;
  const { reduceClinicalEvent, reject, replaceMovement } = helpers;
  const movement = findMovement(state, event.movementId);
  if (!movement) return reject(state, event, `no movement found for id ${event.movementId}`);
  const recorded = movement.examination;
  if (!recorded) return reject(state, event, "No examination outcome is recorded to correct.");
  const deskRefusal = correctionDeskRefusal(correctingDeskOf(event), recorded.enteredBy);
  if (deskRefusal) return reject(state, event, deskRefusal);
  if (!isEntryCorrectionReason(event.reason)) return reject(state, event, CORRECTION_REASON_REFUSAL);
  if (recorded.at !== event.expectedAt || recorded.outcome !== event.expectedOutcome)
    return reject(state, event, CORRECTION_CHANGED_REFUSAL);
  if (!EXAMINATION_OUTCOMES.includes(event.outcome)) return reject(state, event, "Choose the outcome from the list.");
  if (typeof event.at !== "number" || !Number.isSafeInteger(event.at))
    return reject(state, event, "Type the time it happened.");
  if (event.at > event.now)
    return reject(state, event, "The time it happened cannot be later than now. Check the date and time.");
  const examinedProblem = examinedRefusal(event.examined, event.now, event.at);
  if (examinedProblem) return reject(state, event, examinedProblem);
  if (
    event.outcome === recorded.outcome &&
    event.at === recorded.at &&
    event.examined?.by === recorded.examined?.by &&
    event.examined?.at === recorded.examined?.at
  )
    return reject(state, event, CORRECTION_SAME_REFUSAL);

  const corrected: ExaminationRecord = {
    ...recorded,
    at: event.at,
    outcome: event.outcome,
    recordedAt: recorded.recordedAt ?? recorded.at,
  };
  delete corrected.examined;
  // What happens next was recorded for "No treatment order made", so it goes with that outcome.
  if (event.outcome !== "revoked") delete corrected.afterwards;
  Object.assign(corrected, examinedToKeep(event.examined));
  const examinationCorrections = [
    ...(movement.examinationCorrections ?? []),
    {
      at: event.now,
      by: event.role,
      reason: event.reason,
      previous: {
        at: recorded.at,
        outcome: recorded.outcome,
        ...examinedToKeep(recorded.examined),
      },
    },
  ];
  const accept = (next: WardFlowState): WardFlowState => {
    decision.outcome = "accepted";
    decision.reasonCode = "none";
    return next;
  };

  // A still open search whose corrected outcome ends it: the same steps as recording that outcome,
  // so a pulled bed is held or released, and wards and transport are told, exactly as they would be.
  // "No treatment order made" with no bed held leaves the search open (Josh, 26 Dec 2026), so a
  // community order corrected in its place takes these steps too.
  if (
    !movement.closure &&
    event.outcome !== recorded.outcome &&
    endsSearch(event.outcome) &&
    !(endsSearch(recorded.outcome) && movementHoldsBedByStage(movement))
  ) {
    const unexamined: Movement = { ...movement };
    delete unexamined.examination;
    const applied = reduceClinicalEvent(
      replaceMovement(state, movement.id, unexamined),
      {
        type: "RECORD_EXAMINATION",
        role: event.role,
        now: event.now,
        movementId: movement.id,
        outcome: event.outcome,
      },
      decision,
    );
    const after = findMovement(applied, movement.id);
    if (!after?.examination)
      return reject(state, event, "The corrected outcome could not be recorded. Reload the page and try again.");
    return accept(replaceMovement(applied, movement.id, { ...after, examination: corrected, examinationCorrections }));
  }

  // Everything else changes the entry alone. A closed search, a released bed and a cancelled job stay
  // as they are: staff start again if one is needed.
  const updated: Movement = { ...movement, examination: corrected, examinationCorrections };
  if (movement.closure) return accept(replaceMovement(state, movement.id, updated));
  updated.examRevoked =
    event.outcome === "revoked" && examinationStopsMove({ examination: corrected }) ? true : undefined;
  const wasHeld = isExaminationAwaitingReleaseBlocker(movement.blocker);
  if (endsSearch(event.outcome)) {
    if (wasHeld || (event.outcome !== recorded.outcome && movementHoldsBedByStage(movement)))
      updated.blocker =
        event.outcome === "community_order"
          ? STAGE_TRANSITION_BLOCKERS.examinationCommunityOrderAwaitingRelease
          : STAGE_TRANSITION_BLOCKERS.examinationRevokedAwaitingRelease;
    return accept(replaceMovement(state, movement.id, updated));
  }
  const heldByOutcome = examinationStopsMove({ examination: recorded }) && movementHoldsBedByStage(movement);
  // The bed was never given back, so the hold-up the wrong outcome put on it goes with the wrong outcome.
  if (wasHeld) updated.blocker = blockerAfterHold(movement, STAGE_TRANSITION_BLOCKERS);
  const next = replaceMovement(state, movement.id, updated);
  if (!heldByOutcome || movement.acceptedUnitId === undefined) return accept(next);
  // The ward was told no order was made, so it is told the correction too.
  return accept(
    appendNotices(next, [
      makeNotice(
        event.now,
        state.notices.length,
        "examination_revoked_ward",
        { role: "ward", placeId: movement.acceptedUnitId },
        { movementId: movement.id, unitId: movement.acceptedUnitId },
        `The examination outcome for ${movement.id} was corrected. The bed stays pulled and the move can go on.`,
      ),
    ]),
  );
}

export function reduceRestrictivePracticeCorrection(
  state: WardFlowState,
  event: CorrectRestrictivePracticeEvent | CorrectWardIncidentEvent,
  decision: AuditDecision,
  { findUnit, reject, replaceUnit }: RestrictivePracticeHelpers,
): WardFlowState {
  if (event.role === "ward" && event.actingUnitId !== event.unitId)
    return reject(state, event, "A ward corrects only its own entries.");
  const unit = findUnit(state, event.unitId);
  if (!unit) return reject(state, event, `no unit found for id ${event.unitId}`);
  const record = unit.restrictivePractice;
  const desk = correctingDeskOf(event);
  if (!isEntryCorrectionReason(event.reason)) return reject(state, event, CORRECTION_REASON_REFUSAL);
  const accept = (restrictivePractice: NonNullable<typeof record>) => {
    decision.outcome = "accepted";
    decision.reasonCode = "none";
    return replaceUnit(state, unit.id, { ...unit, restrictivePractice });
  };

  if (event.type === "CORRECT_WARD_INCIDENT") {
    const incident = record?.incidents.find((candidate) => candidate.id === event.incidentId);
    if (!record || !incident) return reject(state, event, "That incident is no longer on this ward's record.");
    const refusal = correctionDeskRefusal(desk, { by: roleOfLabel(incident.recordedBy), placeId: unit.id });
    if (refusal) return reject(state, event, refusal);
    if (incident.at !== event.expectedAt) return reject(state, event, CORRECTION_CHANGED_REFUSAL);
    if (!WARD_INCIDENT_CATEGORY_IDS.includes(event.category))
      return reject(state, event, "Choose the kind of incident from the list.");
    if (!Number.isFinite(event.at)) return reject(state, event, "Type the time it happened.");
    if (event.at > event.now)
      return reject(state, event, "The time cannot be later than now. Check the date and time.");
    if (event.at === incident.at && event.category === incident.category)
      return reject(state, event, CORRECTION_SAME_REFUSAL);
    return accept({
      ...record,
      incidents: record.incidents.map((candidate) =>
        candidate === incident
          ? {
              ...incident,
              at: event.at,
              category: event.category,
              corrections: [
                ...(incident.corrections ?? []),
                {
                  at: event.now,
                  by: event.role,
                  reason: event.reason,
                  previous: { at: incident.at, category: incident.category },
                },
              ],
            }
          : candidate,
      ),
    });
  }

  const episode = record?.episodes.find((candidate) => candidate.id === event.episodeId);
  if (!record || !episode) return reject(state, event, "That entry is no longer on this ward's record.");
  if (episode.startedAt !== event.expectedStartedAt || (episode.endedAt ?? null) !== event.expectedEndedAt)
    return reject(state, event, CORRECTION_CHANGED_REFUSAL);
  if (!RESTRICTIVE_PRACTICE_IDS.includes(event.practice))
    return reject(state, event, "Choose what was in use from the list.");
  // An end is recorded with "Record end", and a recorded end is never taken away: a correction must
  // not put a finished episode back in use, nor finish one that is still in use.
  if (episode.endedAt === undefined && event.endedAt !== undefined)
    return reject(state, event, "Record when it ended first.");
  if (episode.endedAt !== undefined && event.endedAt === undefined)
    return reject(state, event, "The end time cannot be removed. Type the corrected end time.");
  const startChanged = event.startedAt !== episode.startedAt || event.practice !== episode.practice;
  const endChanged = event.endedAt !== episode.endedAt;
  if (!startChanged && !endChanged) return reject(state, event, CORRECTION_SAME_REFUSAL);
  const refusal = episodeCorrectionRefusal(desk, episode, unit.id, { start: startChanged, end: endChanged });
  if (refusal) return reject(state, event, refusal);
  for (const at of [event.startedAt, event.endedAt]) {
    if (at === undefined) continue;
    if (!Number.isFinite(at)) return reject(state, event, "The time could not be read");
    if (at > event.now) return reject(state, event, "The time cannot be later than now. Check the date and time.");
  }
  if (event.endedAt !== undefined && event.endedAt < event.startedAt)
    return reject(state, event, "The end time cannot be before the start time");
  // One practice in use once per person: the rule a new start follows.
  if (
    episode.endedAt === undefined &&
    record.episodes.some(
      (other) =>
        other !== episode &&
        other.admissionId === episode.admissionId &&
        other.practice === event.practice &&
        other.endedAt === undefined,
    )
  )
    return reject(state, event, "That is already recorded as in use for this patient");
  const leave = state.leaveBeds.find((candidate) => candidate.admissionId === episode.admissionId);
  const atEdSince = state.admissions.find((stay) => stay.id === episode.admissionId)?.awayAtEmergencyDepartmentSince;
  const clash =
    // An entry already standing beside the leave keeps its place; only a start moved into it is stopped.
    (startWhileAwayRefusal(leave, episode, atEdSince) ? undefined : startWhileAwayRefusal(leave, event, atEdSince)) ??
    overlapRefusal(record.episodes, episode.admissionId, event, event.now, episode);
  if (clash) return reject(state, event, clash);
  return accept({
    ...record,
    episodes: record.episodes.map((candidate) =>
      candidate === episode
        ? {
            ...episode,
            practice: event.practice,
            startedAt: event.startedAt,
            ...(event.endedAt === undefined ? {} : { endedAt: event.endedAt }),
            corrections: [
              ...(episode.corrections ?? []),
              {
                at: event.now,
                by: event.role,
                reason: event.reason,
                previous: {
                  practice: episode.practice,
                  startedAt: episode.startedAt,
                  ...(episode.endedAt === undefined ? {} : { endedAt: episode.endedAt }),
                },
              },
            ],
          }
        : candidate,
    ),
  });
}
