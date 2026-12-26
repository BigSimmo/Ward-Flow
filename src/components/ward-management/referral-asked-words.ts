import type { Referral, Unit } from "@/components/ward-management/ward-model";
import {
  COORDINATOR_TO_PLACE,
  everyAskedWardDeclined,
  isAwaitingAnswer,
  referralAllWardsDeclined,
  referralWithdrawn,
} from "@/components/ward-management/ward-referrals";

/** The status of a referral every asked ward has declined: someone still has to ask another ward. */
export const NEEDS_ANOTHER_WARD = "Needs another ward";

/**
 * REG-21 and REG-111: the one sentence for a referral every asked ward has declined, so no screen says
 * "None left" or "No ward asked" when wards were asked and others could still be. Undefined otherwise.
 */
export function askedWardsDeclinedLine(referral: Referral): string | undefined {
  // R2-3-20: whatever sent it. A referral withdrawn as a whole has nobody left to ask for.
  const all = everyAskedWardDeclined(referral) && !referralWithdrawn(referral);
  if (!all && !referralAllWardsDeclined(referral)) return undefined;
  const declined = referral.destinations.filter(
    (arm) => arm.destination.kind === "psychiatric_ward" && arm.state === "declined",
  ).length;
  return declined === 1 ? "The asked ward declined" : `All ${declined} asked wards declined`;
}

/** The wards a referral still waits on, as Home's list and its sheet name them (H9, Josh 3 Nov 2026). */
export function referralAsked(referral: Referral, units: readonly Unit[]): string {
  const names = referral.destinations.filter(isAwaitingAnswer).map((arm) => {
    const destination = arm.destination;
    // Item 28 (D-305): the referrer found no ward; legacy broad arms keep "Any suitable ward".
    if (destination.kind === "psychiatric_ward" && destination.coordinatorToPlace && !destination.unitId)
      return COORDINATOR_TO_PLACE;
    if (destination.kind !== "psychiatric_ward" || !destination.unitId) return "Any suitable ward";
    const unitId = destination.unitId;
    return units.find((unit) => unit.id === unitId)?.name ?? "Ward not recorded";
  });
  if (names.length === 0) return askedWardsDeclinedLine(referral) ?? "No ward asked";
  return names.length === 1 ? names[0]! : `${names[0]} and ${names.length - 1} more`;
}
