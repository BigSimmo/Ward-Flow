/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { referralsAwaitingDecision } from "@/components/ward-management/figures/decision-counts";
import {
  offersAwaitingDeskAnswer,
  wardDeskAnswerCount,
  wardOffersOutsideQueue,
} from "@/components/ward-management/referrals/home-ward-offers";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { wardNavCounts } from "@/components/ward-management/ward-nav-counts";
import { referralQueueOrder } from "@/components/ward-management/ward-referrals";
import { referralBelongsToService, unitHealthService } from "@/components/ward-management/ward-service-scope";
import { NOW_ANCHOR, wardSites } from "@/components/ward-management/ward-sites";

/** Items 11, 24 and 41 (30 Nov 2026 rulings). Synthetic seed data only. */
const state = seedWardFlowState();
const input = {
  movements: state.movements,
  units: state.units,
  referrals: state.referrals,
  bedReleases: state.bedReleases,
  leaveBeds: state.leaveBeds,
  admissions: state.admissions,
  now: NOW_ANCHOR,
  sites: wardSites,
  thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
};

describe("item 11: menu figures follow the chosen health service", () => {
  const services = [...new Set(state.units.map(unitHealthService).filter((s) => s !== undefined))];

  it("referrals to decide count the chosen service's referrals only", () => {
    for (const service of services) {
      const expected = referralsAwaitingDecision(
        state.referrals.filter((referral) => referralBelongsToService(referral, service, state.units)),
      ).length;
      expect(wardNavCounts({ ...input, service }).referrals!.value, service).toBe(expected);
    }
    expect(wardNavCounts(input).referrals!.value).toBe(referralsAwaitingDecision(state.referrals).length);
  });

  it("no service figure is larger than the whole network's, and one service is narrower", () => {
    const network = wardNavCounts(input);
    let narrower = 0;
    for (const service of services) {
      const scoped = wardNavCounts({ ...input, service });
      for (const key of ["referrals", "discharges"] as const) {
        expect(scoped[key]!.value, `${service} ${key}`).toBeLessThanOrEqual(network[key]!.value);
        if (scoped[key]!.value < network[key]!.value) narrower += 1;
      }
      expect(scoped.delays!.need!.value, service).toBeLessThanOrEqual(network.delays!.need!.value);
    }
    expect(narrower).toBeGreaterThan(0);
  });
});

describe("items 24 and 41: a ward desk's figure leaves out an offer on its own wait list", () => {
  const offer = wardOffersOutsideQueue(state.movements, state.referrals)[0]!;
  const unitId = offer.referredUnitIds[0]!;
  const waitlisted: Movement = {
    ...offer,
    waitlistedUnitIds: [unitId],
    declines: [...offer.declines, { unitId, at: NOW_ANCHOR - 60_000, reason: "no_suitable_bed" }],
  } as Movement;
  const movements = state.movements.map((movement) => (movement.id === offer.id ? waitlisted : movement));

  it("counts the offer while it awaits the ward, and not once the ward wait-listed it", () => {
    expect(offersAwaitingDeskAnswer([offer], [unitId])).toHaveLength(1);
    expect(offersAwaitingDeskAnswer([waitlisted], [unitId])).toHaveLength(0);
    // Without the desk's wards the old count (every offer row) is unchanged.
    expect(wardDeskAnswerCount(0, movements, state.referrals)).toBe(
      wardOffersOutsideQueue(movements, state.referrals).length,
    );
  });

  it("the rail badge on that ward's desk drops by one", () => {
    const scope = { kind: "ward" as const, unitIds: [unitId] };
    const queued = referralQueueOrder(state.referrals).length;
    const before = wardNavCounts({ ...input, scope }).referrals!.value;
    const after = wardNavCounts({ ...input, movements, scope }).referrals!.value;
    expect(after).toBe(before - 1);
    expect(after).toBe(wardDeskAnswerCount(queued, movements, state.referrals, [unitId]));
  });
});
