import { arrivalTimingIsLate } from "@/components/ward-management/ward-arrival-timing";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { ARRIVAL_MODE_LABELS, type ArrivalMode, type Movement } from "@/components/ward-management/ward-model";

/**
 * Late by D-221's one rule (`ward-arrival-timing.ts`): the ward ETA, else the booking estimate, plus
 * the signed grace; never once arrived, delivered, diverted or closed.
 */
export function isArrivalLate(movement: Movement, now: number): boolean {
  return arrivalTimingIsLate(movement, now);
}

export function arrivalModeLabel(mode: ArrivalMode | undefined): string {
  return mode ? ARRIVAL_MODE_LABELS[mode] : "Not recorded";
}

export function arrivalEtaLabel(estimatedArrivalAt: number | undefined, now: number): string {
  return estimatedArrivalAt === undefined ? "Not recorded" : formatInstantWithDay(estimatedArrivalAt, now);
}

/**
 * A referrer can set or edit the ward arrival plan once a bed is held or they
 * are already moving, or when a plan is already recorded. Arrived and closed
 * journeys are not offered a new plan.
 */
export function canSetArrivalPlan(movement: Movement): boolean {
  if (movement.stage === "arrived") return false;
  if (movement.closure) return false;
  if (movement.arrivalDetails) return true;
  return movement.stage === "pulled" || movement.stage === "handover_ready" || movement.stage === "moving";
}
