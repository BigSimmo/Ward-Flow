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

/** The second half of "Cancel move": step the move back to Bed pulled (the booking is cancelled first). */
export function cancelMoveStepBack(role: WardFlowRole, now: number, movementId: string, reason: CancelTransportReason) {
  return {
    type: "STEP_BACK_STAGE" as const,
    role,
    now,
    movementId,
    to: "pulled" as const,
    reason: STEP_BACK_FOR_CANCEL[reason],
  };
}
