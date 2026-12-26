import type { Instant } from "@/components/ward-management/ward-clock";
import type { ReferralAddressing } from "@/components/ward-management/ward-model";

/**
 * D-334 and D-335 (Josh, 2 Dec 2026): a ward's "yes" taken back on a referral with no bed journey.
 * The answer goes back to waiting (`queued`), stamped from `now`, and every field of the old answer
 * (ward, time, role, reason, bed held) goes with it, as `withReferralAcceptanceReopened` does for a
 * referral whose journey's acceptance is withdrawn. Releasing `heldBedNumber` here is what gives the
 * held bed back: the bed boards read the hold from this field.
 */
export function reopenedWardArm(arm: ReferralAddressing, now: Instant): ReferralAddressing {
  const {
    acceptedUnitId: _ward,
    decidedAt: _decidedAt,
    decidedBy: _decidedBy,
    wardRang: _wardRang,
    acceptOverrideReason: _reason,
    heldBedNumber: _bed,
    declineReason: _decline,
    openedAt: _openedAt,
    waitlistedAt: _waitlistedAt,
    ...rest
  } = arm;
  void [_ward, _decidedAt, _decidedBy, _wardRang, _reason, _bed, _decline, _openedAt, _waitlistedAt];
  return { ...rest, state: "queued", referredAt: now };
}

/** The accepted psychiatric ward answer on a referral, or undefined. */
export function acceptedWardArm(arms: readonly ReferralAddressing[]): ReferralAddressing | undefined {
  return arms.find(
    (arm) => arm.destination.kind === "psychiatric_ward" && arm.state === "accepted" && arm.withdrawnAt === undefined,
  );
}
