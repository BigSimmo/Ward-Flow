import { examinationStopsMove } from "@/components/ward-management/ward-after-examination";
import { isExaminationAwaitingReleaseBlocker } from "@/components/ward-management/ward-examination-hold-up";
import type { Movement } from "@/components/ward-management/ward-model";

/** True while an examination outcome holds the move until a person releases the bed or records what happens next. */
export function examinationHoldsBed(movement: Movement, bedHeld: boolean): boolean {
  return (examinationStopsMove(movement) && bedHeld) || isExaminationAwaitingReleaseBlocker(movement.blocker);
}

type Blockers = Record<"collected" | "transportEnRoute" | "transportAccepted" | "transportBooked", string>;

/** The hold-up a still open journey has once an examination outcome no longer holds its bed. */
export function blockerAfterHold(movement: Movement, blockers: Blockers): string {
  const job = movement.transport?.cancelledAt === undefined ? movement.transport : undefined;
  if (job?.collectedAt !== undefined) return blockers.collected;
  if (job?.enRouteAt !== undefined) return blockers.transportEnRoute;
  if (job?.acceptedAt !== undefined) return blockers.transportAccepted;
  if (job) return blockers.transportBooked;
  return "None — cleared";
}
