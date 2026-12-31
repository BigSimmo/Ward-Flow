/**
 * WARD ANSWERS OVERDUE (REG-13, 26 Dec 2026). The people waiting on a ward past the answer target, for
 * the coordinator's Referrals top. A separate figure from Decision overdue, never added to it, because
 * an overdue Tier 1 request sent to a ward is not in the queue that figure counts.
 */
import { wardOffersOutsideQueue } from "@/components/ward-management/referrals/home-ward-offers";
import {
  movementOfferNoReplyWaits,
  referralNoReplyWaits,
  type NoReplyRules,
} from "@/components/ward-management/referrals/referral-no-reply";
import type { Instant } from "@/components/ward-management/ward-clock";
import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import type { Movement, Referral, Unit } from "@/components/ward-management/ward-model";

export type WardAnswersOverdue = {
  count: number;
  /** The Tier 1 requests among them, longest wait first. */
  tier1: readonly (Movement | Referral)[];
};

export function wardAnswersOverdue(
  movements: readonly Movement[],
  referrals: Referral[],
  now: Instant,
  configuration: NoReplyRules,
  units: readonly Pick<Unit, "id" | "name">[],
): WardAnswersOverdue {
  const late: { subject: Movement | Referral; waited: number }[] = [];
  const add = (subject: Movement | Referral, waits: ReturnType<typeof referralNoReplyWaits>) => {
    // A ward only: a community team, or a request still for the coordinator to place, is not a ward's answer.
    const waited = waits.flatMap((wait) => (wait.pastLimit && wait.unitId !== undefined ? [wait.waitedMinutes] : []));
    if (waited.length > 0) late.push({ subject, waited: Math.max(...waited) });
  };
  for (const referral of referrals) {
    // Once one ward has said yes, no other ward's answer is owed.
    const placed = referral.destinations.some(
      (arm) => arm.destination.kind === "psychiatric_ward" && arm.state === "accepted",
    );
    if (!placed) add(referral, referralNoReplyWaits(referral, now, configuration, units));
  }
  // An offer whose own referral is already counted above is the same request.
  const counted = new Set<string>(late.map((entry) => entry.subject.id));
  for (const movement of wardOffersOutsideQueue(movements, referrals))
    if (movement.referralId === undefined || !counted.has(movement.referralId))
      add(movement, movementOfferNoReplyWaits(movement, now, configuration, units));
  return {
    count: late.length,
    tier1: late
      .filter((entry) => entry.subject.urgency === 1)
      .sort((a, b) => b.waited - a.waited || byRecordOrder(a.subject, b.subject))
      .map((entry) => entry.subject),
  };
}

/** "Tier 1: Smith, Alice and 2 more": the longest waiting Tier 1 person by name. */
export function tier1OverdueWords(
  tier1: WardAnswersOverdue["tier1"],
  nameOf: (subject: Movement | Referral) => string,
): string | undefined {
  if (tier1.length === 0) return undefined;
  const more = tier1.length > 1 ? ` and ${tier1.length - 1} more` : "";
  return `Tier 1: ${nameOf(tier1[0]!)}${more}`;
}
