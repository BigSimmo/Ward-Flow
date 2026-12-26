"use client";

import { returnFromLeaveUndo } from "@/components/ward-management/use-stay-step-undo";
import { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import type { LeaveBed, Rejection } from "@/components/ward-management/ward-model";
import { useRoleGate, useRouteRole } from "@/components/ward-management/ward-role-gate";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import type { ComingRow } from "./ward-coming-and-going-rows";

/**
 * FE-28: "Record return" from Ward home's leave row, the same step and Undo as the bed's own drawer.
 * Undefined for a desk that may not end a leave, so its rows show no button.
 */
export function useRecordLeaveReturn({
  leaveBeds,
  unitId,
  dispatch,
  rejections,
  now,
}: {
  leaveBeds: readonly LeaveBed[];
  unitId: string;
  dispatch: WardCommandDispatch;
  rejections: Rejection[];
  now: number;
}): ((row: ComingRow) => void) | undefined {
  const role = useRouteRole();
  const gate = useRoleGate()("END_LEAVE_BED");
  const { run } = useUndoableStep({ dispatch, rejections, now, routeRole: role });
  if (!gate.allowed) return undefined;
  return (row) => {
    const leaveBed = leaveBeds.find((bed) => bed.id === row.leaveBedId);
    if (!leaveBed) return;
    run(
      { type: "END_LEAVE_BED", role, now, leaveBedId: leaveBed.id, actingUnitId: unitId },
      {
        success: "Returned from leave",
        who: row.name,
        undo: (at) => returnFromLeaveUndo(role, at, leaveBed),
        undone: "Undone: Back on leave",
      },
    );
  };
}
