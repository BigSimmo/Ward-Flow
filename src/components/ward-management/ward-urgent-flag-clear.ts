import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement } from "@/components/ward-management/ward-model";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";

/**
 * The movement with its urgent flag cleared, exactly as `CLEAR_MOVEMENT_URGENT_FLAG` writes it. One
 * helper so that event and `CHANGE_URGENCY`'s `clearUrgentFlag` (one save, not two) cannot drift.
 * The caller has already checked that the movement is flagged.
 */
export function movementWithUrgentFlagCleared(movement: Movement, now: Instant, role: WardFlowRole): Movement {
  // `undefined` stays `undefined` — a movement flagged before this history existed (WF-018)
  // has nothing to update, and clearing it must not invent an empty log where there was none.
  const history = movement.urgentFlagHistory;
  const openIndex = history?.findLastIndex((entry) => entry.clearedAt === undefined) ?? -1;
  const updatedHistory =
    history === undefined || openIndex === -1
      ? history
      : history.map((entry, index) => (index === openIndex ? { ...entry, clearedAt: now, clearedBy: role } : entry));
  // Clears the provenance together with the boolean — the two fields can never disagree about
  // whether a flag is live (see `Movement.urgentFlag`'s own doc comment).
  return { ...movement, flaggedUrgent: false, urgentFlag: undefined, urgentFlagHistory: updatedHistory };
}
