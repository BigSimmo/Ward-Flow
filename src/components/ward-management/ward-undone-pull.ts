import type { Movement } from "./ward-model";

/**
 * D-262: Undo of a one-tap pull closes the journey the pull started as "did not proceed", and the
 * next Pull the bed starts a new one. The closure reason is written by the engine
 * (`ward-flow-placement-events.ts`) and read here, so the two never drift apart.
 */
export const BED_PULL_UNDONE_REASON = "Bed pull undone; the journey did not start";

/** True for a journey that only exists because a pull was undone; it is not an answer or a resolution. */
export function isUndonePullJourney(movement: Pick<Movement, "closure">): boolean {
  return movement.closure?.outcome === "did_not_proceed" && movement.closure.reason === BED_PULL_UNDONE_REASON;
}
