import { useLayoutEffect, useRef } from "react";

import { bedHoldLapsed } from "@/components/ward-management/ward-bed-hold";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { useWardFlow } from "@/components/ward-management/ward-flow-provider";
import { wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

export function extendPull(movementId: string, now: number): WardFlowEvent {
  return { type: "EXTEND_PULL", role: "coordinator", movementId, minutes: 60, now };
}

/** Renew a lapsed synthetic pull before testing the workflow that follows it. */
export function currentBookingPull(state: WardFlowState, movementId: string, now = NOW_ANCHOR): WardFlowState {
  const movement = state.movements.find((candidate) => candidate.id === movementId);
  if (!movement || !bedHoldLapsed(movement.pullExpiresAt, now)) return state;
  return wardFlowReducer(state, extendPull(movementId, now));
}

/** Make the same setup command in the local provider before the test opens a booking form. */
export function CurrentBookingPull({ movementId }: { movementId: string }) {
  const { dispatch, now, movements } = useWardFlow();
  const expiresAt = movements.find((movement) => movement.id === movementId)?.pullExpiresAt;
  const attempted = useRef(false);
  useLayoutEffect(() => {
    if (attempted.current || !bedHoldLapsed(expiresAt, now)) return;
    attempted.current = true;
    dispatch(extendPull(movementId, now));
  }, [dispatch, expiresAt, movementId, now]);
  return null;
}
