/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { referralsAwaitingDecision } from "@/components/ward-management/figures/decision-counts";
import { referralDeskCount } from "@/components/ward-management/referrals/home-ward-offers";
import { openRaisedFromEd } from "@/components/ward-management/referrals/referral-ed-raised";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { wardNavCounts } from "@/components/ward-management/ward-nav-counts";
import { referralQueueOrder } from "@/components/ward-management/ward-referrals";
import { NOW_ANCHOR, wardSites } from "@/components/ward-management/ward-sites";

/**
 * B3 (mechanism review 1 Dec 2026): the Referrals rail badge and the Referrals page count come from
 * one function (`referralDeskCount`) per desk, so they cannot drift. Synthetic seed data only.
 */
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
const wardIds = [state.units[0]!.id];
const edId = state.movements.find((movement) => movement.originEdId !== undefined)?.originEdId;

describe("the Referrals badge is the page's figure on every desk (B3)", () => {
  const queue = referralQueueOrder(state.referrals).length;
  const awaiting = referralsAwaitingDecision(state.referrals).length;
  const cases = [
    {
      desk: "ward",
      scope: { kind: "ward", unitIds: wardIds } as const,
      page: () => referralDeskCount({ kind: "ward", deskUnitIds: wardIds }, queue, state.movements, state.referrals),
    },
    {
      desk: "site",
      scope: { kind: "site", siteCode: "RPH" } as const,
      page: () => referralDeskCount({ kind: "site" }, queue, state.movements, state.referrals),
    },
    {
      desk: "ed",
      scope: { kind: "ed", edId: edId! } as const,
      page: () => referralDeskCount({ kind: "ed", edId }, awaiting, state.movements, state.referrals),
    },
    {
      desk: "statewide",
      scope: undefined,
      page: () => referralDeskCount({ kind: "queue" }, awaiting, state.movements, state.referrals),
    },
  ];
  for (const { desk, scope, page } of cases) {
    it(`${desk} desk: rail badge equals the page count`, () => {
      expect(wardNavCounts({ ...input, scope: scope as never }).referrals!.value).toBe(page());
    });
  }

  it("the ED desk counts what it raised plus the reviews asked of it", () => {
    expect(edId, "the seed has an ED movement").toBeDefined();
    expect(referralDeskCount({ kind: "ed", edId }, 2, state.movements, state.referrals)).toBe(
      openRaisedFromEd(state.movements, edId).length + 2,
    );
  });

  it("PJ-21: the ward badge leaves out a request the ward sent to another ward", () => {
    const [own, other] = state.units;
    const source = referralQueueOrder(state.referrals).find((referral) =>
      referral.destinations.every((arm) => arm.destination.kind === "psychiatric_ward"),
    )!;
    const to = (id: string, unitId: string, sentBy?: string) => ({
      ...source,
      id,
      ...(sentBy ? { source: "psychiatric_ward" as const, originUnitId: sentBy } : {}),
      destinations: source.destinations.map((arm) =>
        arm.destination.kind === "psychiatric_ward" ? { ...arm, destination: { ...arm.destination, unitId } } : arm,
      ),
    });
    const referrals = [to("asked-of-us", own!.id), to("we-asked", other!.id, own!.id)];
    const scope = { kind: "ward", unitIds: [own!.id] } as never;
    expect(wardNavCounts({ ...input, movements: [], referrals, scope }).referrals!.value).toBe(1);
  });
});
