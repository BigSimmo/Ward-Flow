import type { WardFlowRole } from "../ward-flow-roles";
import type { UndoableStep } from "../use-undoable-step";

/**
 * D-411 (Josh, 7 Dec 2026, "Yes, add Undo to all"): the toast with Undo for a leave started or a
 * discharge date changed on the Patient page, the same 5 minute window every other Undo has. Undo
 * takes the step back exactly (`UNDO_STAY_STEP`, ward-undo.ts). Ids only; the toast names the person.
 * Undefined for any other stay change, which keeps the page's own words.
 */
export function stayUndoStep(
  stay: { id: string; unitId: string },
  role: WardFlowRole,
  change: string,
  who: string,
): UndoableStep | undefined {
  const words =
    change === "RECORD_LEAVE_BED"
      ? ({ aspect: "leave-start", success: "Leave recorded", undone: "Undone: Leave recorded" } as const)
      : change === "UPDATE_EXPECTED_DISCHARGE"
        ? ({ aspect: "discharge-date", success: "Discharge date saved", undone: "Undone: Discharge date" } as const)
        : undefined;
  if (!words) return undefined;
  return {
    success: words.success,
    who,
    undo: (at) => ({
      type: "UNDO_STAY_STEP",
      role,
      now: at,
      aspect: words.aspect,
      admissionId: stay.id,
      ...(role === "ward" ? { actingUnitId: stay.unitId } : {}),
    }),
    undone: words.undone,
  };
}
