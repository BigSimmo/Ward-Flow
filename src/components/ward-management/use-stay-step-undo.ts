"use client";

import type { ToastInput } from "@/components/wf";
import { useUndoableStep } from "./use-undoable-step";
import { useWardFlowClock, useWardFlowSelect } from "./ward-flow-provider";
import type { WardFlowRole } from "./ward-flow-roles";
import { usePatientOf } from "./ward-patient-name";
import type { WardCommandDispatch } from "./ward-shared-client";

/** What each stay-level step says on its Undo toast; the kinds are `STAY_STEP_KIND` in ward-undo.ts. */
const STAY_STEP_WORDS = {
  "leave-start": { success: "Leave started", undone: "Leave start undone" },
  "weekend-review": { success: "Weekend discharge reviewed", undone: "Weekend discharge review undone" },
  "discharge-date": { success: "Discharge date changed", undone: "Discharge date change undone" },
} as const;

/**
 * Bug-hunt card 4 (Josh, 7 Dec 2026): a leave start or a changed discharge date comes back from its
 * toast, wherever it is set (ward drawer, bed board panel, Discharges, the person's page). The caller
 * saves the step, then hands the command's completion here to offer the standard Undo (`UNDO_BED_STEP`).
 */
export function useStayStepUndo(routeRole: WardFlowRole) {
  const { dispatch, rejections, admissions } = useWardFlowSelect("dispatch", "rejections", "admissions");
  const now = useWardFlowClock();
  const patientOf = usePatientOf();
  const { offer } = useUndoableStep({ dispatch, rejections, now, routeRole });
  return (
    stayStep: keyof typeof STAY_STEP_WORDS,
    admissionId: string,
    actingUnitId: string | undefined,
    completion: ReturnType<WardCommandDispatch>,
    nextStep?: ToastInput["nextStep"],
  ) => {
    const who = patientOf(admissions.find((stay) => stay.id === admissionId)).formalName;
    offer(
      {
        success: STAY_STEP_WORDS[stayStep].success,
        who,
        undo: (at) => ({
          type: "UNDO_BED_STEP",
          role: routeRole,
          now: at,
          admissionId,
          stayStep,
          ...(routeRole === "ward" && actingUnitId ? { actingUnitId } : {}),
        }),
        undone: `${STAY_STEP_WORDS[stayStep].undone} for ${who}`,
        ...(nextStep ? { nextStep } : {}),
      },
      { completion },
    );
  };
}

/** REG-95: the toast and Undo for a cleared clinically ready record (`UNDO_BED_STEP`). */
export function clearedReadyStep(role: WardFlowRole, admissionId: string, actingUnitId: string, who: string) {
  return {
    success: "Clinically ready date cleared",
    who,
    undo: (at: number) =>
      ({
        type: "UNDO_BED_STEP",
        role,
        now: at,
        admissionId,
        stayStep: "clinically-ready",
        ...(role === "ward" ? { actingUnitId } : {}),
      }) as const,
    undone: `Clinically ready date put back for ${who}`,
  };
}

/** The Undo for a return from leave: the leave record it ended, named by the ward when a ward undoes it. */
export function returnFromLeaveUndo(role: WardFlowRole, now: number, leaveBed: { id: string; unitId: string }) {
  return {
    type: "UNDO_BED_STEP",
    role,
    now,
    leaveBedId: leaveBed.id,
    ...(role === "ward" ? { actingUnitId: leaveBed.unitId } : {}),
  } as const;
}

/** The Undo for Mark absent: the stay, named by the ward when a ward undoes it. */
export function absentUndo(role: WardFlowRole, now: number, stay: { id: string; unitId: string }) {
  return {
    type: "UNDO_ABSENT_WITHOUT_LEAVE",
    role,
    now,
    admissionId: stay.id,
    ...(role === "ward" ? { actingUnitId: stay.unitId } : {}),
  } as const;
}

/** The Undo for an ED step on a move; a ward that recorded it as the sending ward names itself. */
export function edStepUndo(role: WardFlowRole, now: number, movementId: string, actingUnitId?: string) {
  return { type: "UNDO_ED_STEP", role, now, movementId, ...(actingUnitId ? { actingUnitId } : {}) } as const;
}
