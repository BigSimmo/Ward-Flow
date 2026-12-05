import type { CancelTransportReason } from "../ward-change-reasons";
import type { StepBackReason } from "../ward-model";
import type { WardFlowRole } from "../ward-flow-roles";

// A7 mock-up: the step-back reason recorded for each cancel reason (pairing for Josh to confirm).
const STEP_BACK_FOR_CANCEL: Record<CancelTransportReason, StepBackReason> = {
  provider_unavailable: "the_patient_situation_changed",
  patient_not_ready: "the_patient_situation_changed",
  destination_changed: "the_decision_changed",
  job_created_in_error: "recorded_in_error",
};

/** The step-back reason "Cancel move" records for a cancel reason (A7, D-375). */
export function stepBackReasonForCancel(reason: CancelTransportReason): StepBackReason {
  return STEP_BACK_FOR_CANCEL[reason];
}

/** The rest of the STEP_BACK_STAGE that "Cancel move" raises; the caller writes the literal type. */
export function cancelMoveStepBackFields(
  role: WardFlowRole,
  now: number,
  movementId: string,
  reason: CancelTransportReason,
) {
  return { role, now, movementId, to: "pulled" as const, reason: stepBackReasonForCancel(reason) };
}
