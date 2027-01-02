import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement, Referral } from "@/components/ward-management/ward-model";
import { refusalDeclines } from "@/components/ward-management/ward-waitlist";

/**
 * D-812 (fault 8 follow-up, 2 January 2027): the wards that have already declined the open bed request on
 * this form, with when, so they are marked before they are asked again. It blocks nothing: a declined ward
 * can still be ticked. A ward's "no bed yet" still stands as a wait, so it is not a decline.
 *
 * It reads one open journey and the one referral that journey names, never a person's other referrals
 * (FD-23, D-19), and only what this desk is sent: a ward is not sent another ward's decline, and a
 * community team is never told which ward declined (D-657).
 */
export function wardsAlreadyDeclined(
  movement: Movement | undefined,
  referrals: readonly Referral[],
): ReadonlyMap<string, Instant> {
  const declined = new Map<string, Instant>();
  const note = (unitId: string, at: Instant) => declined.set(unitId, Math.max(at, declined.get(unitId) ?? at));
  const asked = new Map<string, Instant>();
  if (!movement || movement.closure !== undefined) return declined;
  for (const referral of referrals) {
    if (referral.id !== movement.referralId) continue;
    // A referral a ward accepted, or one a person closed, is an earlier search, not this one.
    if (referral.closedAfterDeclines !== undefined) continue;
    if (referral.destinations.some((arm) => arm.state === "accepted")) continue;
    for (const arm of referral.destinations) {
      const { destination } = arm;
      if (destination.kind !== "psychiatric_ward" || destination.unitId === undefined) continue;
      if (arm.state === "declined" && arm.decidedAt !== undefined) note(destination.unitId, arm.decidedAt);
      else if (arm.withdrawnAt === undefined)
        asked.set(destination.unitId, Math.max(referral.raisedAt, asked.get(destination.unitId) ?? referral.raisedAt));
    }
  }
  for (const decline of refusalDeclines(movement)) note(decline.unitId, decline.at);
  // Asked again since: the old answer no longer stands.
  for (const [unitId, at] of asked) if (at >= (declined.get(unitId) ?? Infinity)) declined.delete(unitId);
  // Asked again on the journey itself (`REFER_TO_UNITS`): a ward still being asked has no standing answer.
  for (const unitId of movement.referredUnitIds) declined.delete(unitId);
  return declined;
}
