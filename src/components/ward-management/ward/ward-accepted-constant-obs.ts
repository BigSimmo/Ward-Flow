import type { Movement } from "@/components/ward-management/ward-model";
import { isConstantObservation } from "@/components/ward-management/ward-observation";

/** DA-078 (clinical sitting 26 Dec 2026): people, not staff, and never anyone already in a ward bed. */
export const ACCEPTED_CONSTANT_OBS_LABEL = "People accepted, on constant observation";

/** People this ward has accepted, still on their way, whose recorded level is constant. */
export function acceptedOnConstantObservation(movements: readonly Movement[], unitId: string): number {
  return movements.filter(
    (movement) =>
      movement.closure === undefined &&
      movement.stage !== "arrived" &&
      movement.acceptedUnitId === unitId &&
      isConstantObservation(movement.observation),
  ).length;
}
