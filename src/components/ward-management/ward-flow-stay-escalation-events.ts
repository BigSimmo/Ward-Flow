import type { Instant } from "./ward-clock";
import type { WardFlowEvent } from "./ward-flow-events";
import type { WardFlowState } from "./ward-flow-reducer";
import type { WardFlowRole } from "./ward-flow-roles";
import { CLINICAL_VALUES } from "./ward-clinical-values";

/**
 * 22d (Josh approved 4 Dec 2026): one tap records that a delayed discharge was escalated, and to
 * which role. The 72 hour point stays display only: this records that a person escalated, with the
 * time. It changes no date, no bed and no plan, notifies nobody and is never required.
 */
export const STAY_ESCALATION_TARGETS = [
  "bed_manager",
  "executive",
  "coordinator",
] as const satisfies readonly WardFlowRole[];
export type StayEscalationTarget = (typeof STAY_ESCALATION_TARGETS)[number];

export const STAY_ESCALATION_TARGET_LABELS: Record<StayEscalationTarget, string> = {
  bed_manager: "Bed manager",
  executive: "Executive",
  coordinator: "Coordinator",
};

export type StayEscalationRecord = {
  readonly at: Instant;
  readonly by: WardFlowRole;
  readonly to: StayEscalationTarget;
};

export type MarkStayEscalatedEvent = {
  type: "MARK_STAY_ESCALATED";
  role: WardFlowRole;
  now: Instant;
  actingUnitId?: string;
  admissionId: string;
  escalatedTo: StayEscalationTarget;
};

export function reduceStayEscalation(
  state: WardFlowState,
  event: MarkStayEscalatedEvent,
  reject: (state: WardFlowState, event: WardFlowEvent, reason: string) => WardFlowState,
): WardFlowState {
  const admission = state.admissions.find((candidate) => candidate.id === event.admissionId);
  if (!admission) return reject(state, event, `no admission found for id ${event.admissionId}`);
  if (event.role === "ward" && event.actingUnitId !== admission.unitId) {
    return reject(
      state,
      event,
      `MARK_STAY_ESCALATED was raised acting as unit ${event.actingUnitId} but admission ${admission.id} is at ${admission.unitId}`,
    );
  }
  if (!(STAY_ESCALATION_TARGETS as readonly string[]).includes(event.escalatedTo)) {
    return reject(state, event, "MARK_STAY_ESCALATED must name a listed role");
  }
  if (admission.state !== "occupied") return reject(state, event, "MARK_STAY_ESCALATED needs a current inpatient stay");
  const expected = admission.expectedDischargeAt;
  if (expected === null || !Number.isFinite(expected) || !Number.isFinite(event.now)) {
    return reject(state, event, "MARK_STAY_ESCALATED needs a recorded expected discharge date");
  }
  if (event.now <= expected + CLINICAL_VALUES.delayedDischargeEscalation.value * 60) {
    return reject(state, event, "MARK_STAY_ESCALATED is for a stay past its escalation point");
  }
  // One mark per expected date: a new date starts afresh, and earlier marks stay as history.
  const latest = admission.stayEscalations?.at(-1);
  if (latest && latest.at > expected)
    return reject(state, event, "MARK_STAY_ESCALATED is already recorded for this date");
  const record: StayEscalationRecord = { at: event.now, by: event.role, to: event.escalatedTo };
  return {
    ...state,
    admissions: state.admissions.map((candidate) =>
      candidate.id === admission.id
        ? { ...candidate, stayEscalations: [...(candidate.stayEscalations ?? []), record] }
        : candidate,
    ),
  };
}
