import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement, ReferralAddressing } from "@/components/ward-management/ward-model";
import type { WardFlowState } from "@/components/ward-management/ward-flow-reducer";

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

/**
 * H3 (mechanics and clock audit, 14 Nov 2026): withdrawing a ward's acceptance also takes back the
 * referral's answer at that ward, in the same step, so the referral, the referral sheet and the ED
 * row stop saying "Accepted at <ward>" while the journey is back in destination review. Without it
 * another ward accepting the journey left the referral naming the old ward, and every ward answering
 * the referral itself was refused as "already accepted elsewhere".
 *
 * The answer goes back to waiting (`queued`), never to `cancelled`: a cancellation only ever sits
 * beside another destination's acceptance (FD-22, `outcomeDetail`), and nothing has accepted now.
 * It is stamped with the withdrawal: `referredAt` is the withdrawal time, so the ask is open again
 * from then, and every field of the old answer (ward, time, role, reason, bed) goes with it. The
 * movement's `acceptance_withdrawn` unwind keeps who withdrew it, when and why. While the journey
 * is open a ward still answers on the journey, as `ACCEPT_REFERRAL` refuses a referral with an open
 * movement; once the journey closes the referral itself can be answered again.
 *
 * Q39 (D-678): reopening the search (`RELEASE_AND_REOPEN_SEARCH`) takes the answer back the same way.
 */
export function withReferralAcceptanceReopened(state: WardFlowState, movement: Movement, now: Instant): WardFlowState {
  const unitId = movement.acceptedUnitId;
  if (movement.referralId === undefined || unitId === undefined) return state;
  const referral = state.referrals.find((candidate) => candidate.id === movement.referralId);
  if (!referral) return state;
  let changed = false;
  const destinations = referral.destinations.map((arm): ReferralAddressing => {
    if (
      arm.state !== "accepted" ||
      arm.destination.kind !== "psychiatric_ward" ||
      (arm.acceptedUnitId ?? arm.destination.unitId) !== unitId
    )
      return arm;
    changed = true;
    return reopenedWardArm(arm, now);
  });
  if (!changed) return state;
  return {
    ...state,
    referrals: state.referrals.map((candidate) => (candidate === referral ? { ...referral, destinations } : candidate)),
  };
}
