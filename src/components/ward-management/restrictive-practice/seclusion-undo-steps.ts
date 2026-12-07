import type { Instant } from "../ward-clock";
import type { WardFlowRole } from "../ward-flow-roles";
import type { UndoableStep } from "../use-undoable-step";
import { restrictivePracticeLabel } from "./restrictive-practice-view";
import type { RestrictivePractice } from "./ward-restrictive-practice";

/**
 * D-411 (Josh, 7 Dec 2026, "Yes, add Undo to all"): the toast with Undo for a recorded seclusion or
 * restraint start or end, the same 5 minute window every other Undo has. Undo takes the record back
 * exactly (`UNDO_STAY_STEP`, ward-undo.ts). Ids and instants only; the toast names the person.
 */
type Acting = { role: WardFlowRole; unitId: string };

const actingUnit = ({ role, unitId }: Acting) => (role === "ward" ? { actingUnitId: unitId } : {});

export function seclusionStartStep(
  acting: Acting & { admissionId: string; practice: RestrictivePractice; who?: string },
): UndoableStep {
  const what = restrictivePracticeLabel(acting.practice);
  return {
    success: `${what} start recorded`,
    who: acting.who,
    undo: (at: Instant) => ({
      type: "UNDO_STAY_STEP",
      role: acting.role,
      now: at,
      aspect: "restrictive-start",
      admissionId: acting.admissionId,
      ...actingUnit(acting),
    }),
    undone: `Undone: ${what} start`,
  };
}

export function seclusionEndStep(
  acting: Acting & { episodeId: string; practice: RestrictivePractice; who?: string },
): UndoableStep {
  const what = restrictivePracticeLabel(acting.practice);
  return {
    success: `${what} end recorded`,
    who: acting.who,
    undo: (at: Instant) => ({
      type: "UNDO_STAY_STEP",
      role: acting.role,
      now: at,
      aspect: "restrictive-end",
      episodeId: acting.episodeId,
      ...actingUnit(acting),
    }),
    undone: `Undone: ${what} end`,
  };
}
