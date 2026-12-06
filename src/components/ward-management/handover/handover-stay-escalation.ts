import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Instant } from "@/components/ward-management/ward-clock";
import { EVENT_ROLE } from "@/components/ward-management/ward-flow-event-roles";
import {
  STAY_ESCALATION_TARGET_LABELS,
  type StayEscalationTarget,
} from "@/components/ward-management/ward-stay-escalation-targets";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-events";
import type { useUndoableStep } from "@/components/ward-management/use-undoable-step";

type RunStep = ReturnType<typeof useUndoableStep>["run"];

/**
 * The Long stays list's "escalated to" button: records MARK_STAY_ESCALATED and confirms with a plain toast (the step has no Undo). Only a
 * role the event allows is given a handler at all, so the list shows no button to anyone else.
 */
export function stayEscalationHandler(
  runStep: RunStep,
  routeRole: WardFlowRole,
  now: Instant,
): ((admission: Admission, to: StayEscalationTarget) => void) | undefined {
  if (!(EVENT_ROLE.MARK_STAY_ESCALATED as readonly string[]).includes(routeRole)) return undefined;
  return (admission, to) =>
    runStep(
      {
        type: "MARK_STAY_ESCALATED",
        role: routeRole,
        now,
        actingUnitId: admission.unitId,
        admissionId: admission.id,
        escalatedTo: to,
      },
      { success: `Recorded: escalated to ${STAY_ESCALATION_TARGET_LABELS[to].toLowerCase()}` },
    );
}
