import { describe, expect, it } from "vitest";

import { acceptedReferralsAwaitingPull } from "@/components/ward-management/referrals/accepted-awaiting-pull";
import { acceptedPullTaskRows } from "@/components/ward-management/ward-alerts-figures";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** K9 (Josh, 5 Dec 2026, "Yes, add an Act now row"). Synthetic seed only. */
describe("K9: a ward's yes to Ask wards is an Act now row, once", () => {
  const seed = seedWardFlowState();
  const open = acceptedReferralsAwaitingPull(seed.referrals, seed.units, seed.movements);
  const base = open[0]!;
  const journey = (id: `WF-${string}`, stage: "accepted_awaiting_bed" | "pulled") => ({
    id,
    referralId: base.referral.id,
    stage,
    unwinds: [],
  });

  it("the seed has a referral with no journey to stand on", () => {
    expect(base).toBeDefined();
    expect(base.movementId).toBeUndefined();
  });

  it("a journey at accepted, awaiting a bed lists the referral once and names the journey", () => {
    const list = acceptedReferralsAwaitingPull(seed.referrals, seed.units, [
      ...seed.movements,
      journey("WF-K9", "accepted_awaiting_bed"),
    ]);
    const entries = list.filter((entry) => entry.referral.id === base.referral.id);
    expect(entries).toHaveLength(1);
    expect(entries[0]!.movementId).toBe("WF-K9");
    const rows = acceptedPullTaskRows(list, NOW_ANCHOR).filter((row) => row.id.endsWith(base.referral.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ tone: "danger", title: "Accepted, bed not pulled" });
  });

  it("once the bed is pulled the row goes", () => {
    const list = acceptedReferralsAwaitingPull(seed.referrals, seed.units, [
      ...seed.movements,
      journey("WF-K9", "pulled"),
    ]);
    expect(list.some((entry) => entry.referral.id === base.referral.id)).toBe(false);
  });
});
