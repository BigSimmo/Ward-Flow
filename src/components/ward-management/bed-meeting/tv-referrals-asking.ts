/**
 * Who is waiting on one ward's answer, for that ward's TV. The TV's own rows and the copy a signed-in
 * ward TV is sent (`ward-tv-projection.ts`, D-772) both read it, so the two cannot drift apart.
 */
import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement, Referral } from "@/components/ward-management/ward-model";
import { isAwaitingAnswer } from "@/components/ward-management/ward-referrals";
import { noBedAnswerStands } from "@/components/ward-management/ward-waitlist";

/**
 * Waiting on this ward's answer: referred here, accepted nowhere, and not already answered by this
 * ward with a "no bed yet" that still stands (the reducer keeps a waitlisted ward in `referredUnitIds`).
 */
export function waitingOnWard(movement: Movement, unitId: string): boolean {
  return (
    movement.acceptedUnitId === undefined &&
    movement.referredUnitIds.includes(unitId) &&
    !noBedAnswerStands(movement, unitId)
  );
}

/**
 * PJ-17: a new referral asks this ward before any journey exists, so the ward TV counts those too, as
 * the ward's Referrals page does. One whose journey already asks this ward is counted once, by that journey.
 */
export function referralsAskingWard(
  referrals: readonly Referral[] | undefined,
  open: readonly Movement[],
  unitId: string,
): { referral: Referral; askedAt: Instant }[] {
  const asJourney = new Set(
    open.filter((movement) => waitingOnWard(movement, unitId)).flatMap((movement) => movement.referralId ?? []),
  );
  return (referrals ?? []).flatMap((referral) => {
    if (asJourney.has(referral.id)) return [];
    const arm = referral.destinations.find(
      (entry) =>
        entry.destination.kind === "psychiatric_ward" &&
        entry.destination.unitId === unitId &&
        entry.waitlistedAt === undefined &&
        isAwaitingAnswer(entry),
    );
    return arm ? [{ referral, askedAt: arm.referredAt ?? referral.raisedAt }] : [];
  });
}
