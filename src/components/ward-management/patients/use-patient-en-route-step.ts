"use client";

import { focusAfterAction } from "@/components/ward-management/focus-after-action";
import { crewLimitFor } from "@/components/ward-management/officer/officer-crew-only";
import { enRouteBlockedReason } from "@/components/ward-management/ward-en-route-reason";
import { usePermitFor } from "@/components/ward-management/shell/use-permit";
import { useCanOpenHref } from "@/components/ward-management/shell/ward-access";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import type { useUndoableStep } from "@/components/ward-management/use-undoable-step";
import { useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import { statusCardFocusTargets } from "./patient-status-card";
import type { Movement } from "@/components/ward-management/ward-model";
import type { WardChromeRole } from "@/components/ward-management/ward-chrome-role";

/**
 * F47: the patient page's "On the way to collect". It is offered only to a desk that can take it on
 * Movements, and only while it is due; otherwise the step is undefined and no button shows.
 */
export function usePatientEnRouteStep(role: WardChromeRole, runStep: ReturnType<typeof useUndoableStep>["run"]) {
  const permitFor = usePermitFor();
  const canOpenHref = useCanOpenHref();
  const access = useEffectiveWardAccess();
  const now = useWardFlowClock();
  /** This desk records the crew's steps for this person, whether or not one is due now. */
  const takesCrewSteps = (movement: Movement | undefined): boolean =>
    movement?.transport !== undefined &&
    movement.transport.cancelledAt === undefined &&
    permitFor({ type: "TRANSPORT_EN_ROUTE", role, movementId: movement.id }).kind === "allow" &&
    crewLimitFor(access) === undefined &&
    canOpenHref("/bedchart/transport/officer");
  const enRouteStepFor = (movement: Movement | undefined, who: string): (() => void) | undefined => {
    if (movement === undefined || !takesCrewSteps(movement)) return undefined;
    const movementId = movement.id;
    if (enRouteBlockedReason(movement) !== undefined) return undefined;
    return () => {
      runStep(
        { type: "TRANSPORT_EN_ROUTE", role, now, movementId },
        {
          success: `Transport on the way to collect ${who}`,
          who,
          undo: (at) => ({ type: "UNDO_TRANSPORT_STEP", role, now: at, movementId }),
        },
      );
      focusAfterAction(() => statusCardFocusTargets(null));
    };
  };
  return { takesCrewSteps, enRouteStepFor };
}
