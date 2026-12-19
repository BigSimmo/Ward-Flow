import type { UndoableStep } from "../use-undoable-step";
import type { PlannedAdmission } from "../ward-admissions";
import type { WardFlowRole } from "../ward-flow-roles";

/**
 * Item 93 (18 Dec 2026, the D-421 pattern): a planned arrival (`CONVERT_PLANNED_ADMISSION`) offers
 * the standard Undo toast, filed against its booking (`UNDO_RELEASE_STEP` with the booking id). The
 * engine takes back the new stay, frees its bed and books the arrival again, exactly, and refuses
 * once the ward, the new stay or the booking has changed since (a bed taken by someone else, a move,
 * another arrival or pull on that ward). The shared identity check before recording stays.
 */
export function plannedArrivalUndoStep(planned: PlannedAdmission, role: WardFlowRole, who: string): UndoableStep {
  return {
    success: "Arrival recorded",
    who,
    undo: (at) => ({
      type: "UNDO_RELEASE_STEP",
      role,
      now: at,
      plannedAdmissionId: planned.id,
      ...(role === "ward" ? { actingUnitId: planned.unitId } : {}),
    }),
    undone: `Undone: Arrival for ${who}. The booking is back`,
  };
}
