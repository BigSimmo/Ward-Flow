import type { Movement } from "./ward-model";

/**
 * D-262: Undo of a one-tap pull closes the journey the pull started as "did not proceed", and the
 * next Pull the bed starts a new one. The closure reason is written by the engine
 * (`ward-flow-placement-events.ts`, a journey-reviewed file, so it keeps its own literal) and read
 * here; tests/ward-undone-pull-reason.test.ts keeps the two equal.
 */
export const BED_PULL_UNDONE_REASON = "Bed pull undone; the journey did not start";
/** PJ-02 (26 Dec 2026): a released transfer pull ends its journey the same way; the referral keeps waiting. */
export const TRANSFER_PULL_RELEASED_REASON = "Bed pull released; the transfer waits for a bed";

/** True for a journey that only exists because a pull was undone; it is not an answer or a resolution. */
export function isUndonePullJourney(movement: Pick<Movement, "closure">): boolean {
  return (
    movement.closure?.outcome === "did_not_proceed" &&
    (movement.closure.reason === BED_PULL_UNDONE_REASON || movement.closure.reason === TRANSFER_PULL_RELEASED_REASON)
  );
}

/**
 * FLOW-3: the journeys whose acceptance by `unitId` is only a repeat of a later one for the same
 * referral (an undone pull, then the next pull). Built once so a list of n journeys stays linear.
 */
export function repeatedAcceptanceIds(movements: readonly Movement[], unitId: string): Set<string> {
  const repeated = new Set<string>();
  const laterAccepted = new Set<string>();
  for (let index = movements.length - 1; index >= 0; index--) {
    const movement = movements[index]!;
    const referralId = movement.referralId;
    if (referralId !== undefined && isUndonePullJourney(movement) && laterAccepted.has(referralId)) {
      repeated.add(movement.id);
    }
    if (referralId !== undefined && movement.acceptedUnitId === unitId) laterAccepted.add(referralId);
  }
  return repeated;
}
