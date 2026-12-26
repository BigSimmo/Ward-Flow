import { needsABed } from "@/components/ward-management/figures/bed-demand";
import {
  acceptedNotPulled,
  acceptedReferralsAwaitingPull,
} from "@/components/ward-management/ward-accepted-awaiting-pull";
import type { Movement, Referral, Unit } from "@/components/ward-management/ward-model";
import { acceptedAddressing } from "@/components/ward-management/ward-referrals";

/**
 * FE-65 (26 Dec 2026): people `units` have accepted with no bed pulled and none named, so Capacity can
 * say beside Ready that a ready bed may be promised. Ready itself stays as ruled (D-115 item 3): only a
 * named bed comes off it, so a person with one is not counted again here.
 */
export function acceptedWithNoBedNamed(
  units: readonly Unit[],
  movements: readonly Movement[],
  referrals: readonly Referral[],
): number {
  const here = new Set(units.map((unit) => unit.id));
  const onMovements = movements.filter(
    (movement) =>
      movement.stage === "accepted_awaiting_bed" &&
      movement.acceptedUnitId !== undefined &&
      here.has(movement.acceptedUnitId) &&
      needsABed(movement),
  ).length;
  const onReferrals = acceptedNotPulled(acceptedReferralsAwaitingPull(referrals, units, movements)).filter(
    (item) => here.has(item.unitId) && acceptedAddressing(item.referral)?.heldBedNumber === undefined,
  ).length;
  return onMovements + onReferrals;
}
