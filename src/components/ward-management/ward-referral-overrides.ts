import type { Instant } from "./ward-clock";
import type { OverrideEntry } from "./ward-derivations";
import type { WardFlowState } from "./ward-flow-reducer";
import { seededOverrideEntries, syntheticGovernanceAuditEvents } from "./ward-governance-seed";
import type { Override, Referral } from "./ward-model";

/**
 * R2-15-06: an override a ward's yes to a referral went past, undone or not. Names the referral by id
 * only, so a ward never receives its other destinations (FD-23).
 */
export type ReferralOverrideEntry = { referralId: string; override: Override & { undoneAt?: Instant } };

/**
 * Every override used to accept a referral. An acceptance saved before `acceptOverrides` existed is
 * read from its destination, which names no check.
 */
export function allReferralOverrides(referrals: readonly Referral[]): ReferralOverrideEntry[] {
  return referrals.flatMap((referral) => {
    const kept = (referral.acceptOverrides ?? []).map(({ unitId, ...entry }) => ({ ...entry, unitIds: [unitId] }));
    const older = referral.destinations.flatMap((arm) =>
      arm.acceptOverrideReason !== undefined &&
      arm.decidedAt !== undefined &&
      arm.acceptedUnitId !== undefined &&
      !kept.some((entry) => entry.at === arm.decidedAt && entry.unitIds[0] === arm.acceptedUnitId)
        ? [
            {
              at: arm.decidedAt,
              by: arm.decidedBy ?? "Role not recorded",
              reason: arm.acceptOverrideReason,
              unitIds: [arm.acceptedUnitId],
            },
          ]
        : [],
    );
    return [...older, ...kept].map((override) => ({ referralId: referral.id, override }));
  });
}

/** One ward's own yeses by override, filtered at the source as `overridesAgainstUnit` is. */
export function referralOverridesAtUnit(referrals: readonly Referral[], unitId: string): ReferralOverrideEntry[] {
  return allReferralOverrides(referrals).filter((entry) => entry.override.unitIds.includes(unitId));
}

/**
 * NEW-42: what a ward's own register adds to its movements' overrides: its yeses by override, and
 * the sample overrides Governance lists (read the same way), each cut to this ward alone.
 */
export function wardOverridesBeyondMovements(
  state: WardFlowState,
  unitId: string,
): (OverrideEntry | ReferralOverrideEntry)[] {
  const seeded = seededOverrideEntries(syntheticGovernanceAuditEvents(state), state.movements)
    .filter((entry) => entry.override.unitIds.includes(unitId))
    .map((entry) => ({ ...entry, override: { ...entry.override, unitIds: [unitId] } }));
  return [...referralOverridesAtUnit(state.referrals, unitId), ...seeded];
}
