import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import type { Movement } from "@/components/ward-management/ward-model";
import { queueWaitStartedAt } from "@/components/ward-management/ward-priority";

/**
 * What an ED desk raised and is still open, oldest first: the journeys that start in its own ED with
 * no closure and no ED outcome. The ED desk's Referrals board lists these, and its rail badge counts
 * them (D-285), so the two read the same set. Pure, so the rail counts can use it.
 */
export function openRaisedFromEd(movements: readonly Movement[], edId: string | undefined): Movement[] {
  if (edId === undefined) return [];
  return movements
    .filter(
      (movement) => movement.originEdId === edId && movement.closure === undefined && movement.edOutcome === undefined,
    )
    .sort((a, b) => queueWaitStartedAt(a) - queueWaitStartedAt(b) || byRecordOrder(a, b));
}
