import { describe, expect, it } from "vitest";

import {
  acceptedNotPulledInEd,
  acceptedReferralsAwaitingPull,
} from "@/components/ward-management/referrals/accepted-awaiting-pull";
import { deriveServiceBedAlerts } from "@/components/ward-management/shell/ward-service-bed-alerts";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { waitingInEds } from "@/components/ward-management/ward-shared-figures";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** WORDS-3 (D-420): the Beds nearly full popover's per-service ED waiting adds up to the service picker total. */
describe("WORDS-3: per-service ED waiting includes accepted people with no bed pulled", () => {
  const state = seedWardFlowState();
  const now = NOW_ANCHOR;
  const accepted = acceptedReferralsAwaitingPull(state.referrals, state.units, state.movements);

  it("the seed has an accepted-not-pulled person in an ED, so the check is not vacuous", () => {
    expect(acceptedNotPulledInEd(accepted).length).toBeGreaterThanOrEqual(1);
  });

  it("services' ED waiting sums to the shared Waiting in ED total", () => {
    const summary = deriveServiceBedAlerts(
      state.units,
      state.bedReleases,
      undefined,
      state.movements,
      now,
      undefined,
      state.admissions,
      state.referrals,
    );
    const perServiceSum = summary.services.reduce((sum, row) => sum + (row.edSummary?.totalWaiting ?? 0), 0);
    const shared = waitingInEds(state.movements, now, accepted);
    expect(shared.acceptedNotPulled).toBeGreaterThanOrEqual(1);
    expect(perServiceSum).toBe(shared.total);
  });
});
