import {
  acceptedReferralsAwaitingPull,
  acceptedWardOf,
  type BedRecords,
  type AcceptedAwaitingPull,
} from "../ward-accepted-awaiting-pull";
import type { Movement, Referral, Unit } from "../ward-model";
import { acceptedAddressing } from "../ward-referrals";

type PlacementWard = { unitId: string; unitName: string };

export type HomeReferralPlacement =
  | { kind: "pending" }
  | { kind: "pull"; ward: PlacementWard; entry: AcceptedAwaitingPull }
  | { kind: "held" | "accepted"; ward: PlacementWard }
  | { kind: "transfer"; ward: PlacementWard; movementId: string };

/** Acceptance and pull eligibility are separate facts, shared by the whole drawer. */
export function homeReferralPlacement(
  referral: Referral,
  units: readonly (Pick<Unit, "id" | "name"> | Unit)[],
  movements: readonly Movement[],
  records?: BedRecords,
): HomeReferralPlacement {
  const arm = acceptedAddressing(referral);
  if (!arm || arm.destination.kind !== "psychiatric_ward" || arm.withdrawnAt !== undefined) return { kind: "pending" };
  const ward = acceptedWardOf(referral, units);
  if (!ward) return { kind: "pending" };
  const entry = acceptedReferralsAwaitingPull([referral], units, movements, records)[0];
  if (entry) return { kind: "pull", ward, entry }; // Also covers a released pull on a live journey.
  const journeys = movements.filter(
    (movement) => movement.referralId === referral.id && movement.closure?.outcome !== "did_not_proceed",
  );
  const journey = journeys.find((movement) => !movement.closure) ?? journeys[0];
  if (journey) return { kind: "transfer", ward, movementId: journey.id };
  if (arm.heldBedNumber !== undefined) return { kind: "held", ward };
  return { kind: "accepted", ward };
}
