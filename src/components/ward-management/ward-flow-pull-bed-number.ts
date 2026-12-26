import type { WardFlowEvent } from "./ward-flow-events";
import type { WardFlowState } from "./ward-flow-reducer";

/** The journey half of a one-tap pull: the same event without the facts that belong to the pull. */
export function journeyHalfOf(event: Extract<WardFlowEvent, { type: "RAISE_REFERRAL" }>): typeof event {
  const raise: typeof event = { ...event };
  delete raise.pullBed;
  delete raise.changedOnPull;
  delete raise.notClearedReason;
  delete raise.pullBedNumber;
  return raise;
}

/**
 * P-611: names the bed chosen on the ward's bed board before the journey starts, through the named
 * hold's own checks, so the pull that follows takes that bed. Returns the refusal when one applies.
 */
export function holdPullBedNumber(
  state: WardFlowState,
  event: Extract<WardFlowEvent, { type: "RAISE_REFERRAL" }>,
  reduce: (state: WardFlowState, event: Extract<WardFlowEvent, { type: "HOLD_REFERRAL_BED" }>) => WardFlowState,
): WardFlowState | string {
  if (event.pullBedNumber === undefined) return state;
  const { referralId, acceptedUnitId: unitId } = event;
  if (referralId === undefined || unitId === undefined) return "Pulling a numbered bed needs its referral and ward";
  const held = reduce(state, {
    type: "HOLD_REFERRAL_BED",
    role: event.role,
    now: event.now,
    referralId,
    unitId,
    bedNumber: event.pullBedNumber,
    ...(event.actingUnitId === undefined ? {} : { actingUnitId: event.actingUnitId }),
    ...("desk" in event ? { desk: event.desk } : {}),
  } as Extract<WardFlowEvent, { type: "HOLD_REFERRAL_BED" }>);
  const refusal = held.rejections.at(-1);
  return refusal !== undefined && refusal !== state.rejections.at(-1) ? refusal.reason : held;
}
