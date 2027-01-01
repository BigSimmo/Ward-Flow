// D-566 (Josh, 1 Jan 2027): a community referral is late by the community reply limit, never by its tier.
import { describe, expect, it } from "vitest";
import { waitWords } from "@/components/ward-management/referrals/referral-board-parts";
import { referralDueAt } from "@/components/ward-management/referrals/referral-board-model";
import {
  asksOnlyCommunity,
  isReferralOverdue,
  referralDue,
  type ReplyRules,
} from "@/components/ward-management/ward-referral-due";
import { getReferralPriority } from "@/components/ward-management/referrals/referral-priority";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { scopeWardFlowState } from "@/components/ward-management/ward-access-state";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Referral, UrgencyLevel } from "@/components/ward-management/ward-model";
import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";

const TEAM = "Armadale community team";
const HOUR = 60;
const DAY = 24 * HOUR;
// Midnight, Monday 4 January 2027 in Perth.
const DAY_ZERO = new Date("2027-01-03T16:00:00Z");
const community = { kind: "community_team", teamName: TEAM } as const;
const ward = {
  kind: "psychiatric_ward",
  sex: "Female",
  gender: "Female",
  secureBedNeeded: false,
  involuntaryBedNeeded: false,
  highAcuityNursingNeeded: false,
} as const;

function referral(urgency: UrgencyLevel, raisedAt: number, asked: readonly unknown[] = [community]): Referral {
  return {
    id: "RF-TEST",
    ageBand: "Adult",
    destinations: asked.map((destination) => ({ destination, state: "queued" })),
    homeRegion: "Perth Metropolitan",
    suburb: { kind: "named", name: "Armadale" },
    source: "community",
    raisedAt,
    urgency,
    originSiteCode: "RPH",
    transportNeeded: false,
    ...FIXTURE_HISTORY,
  } as unknown as Referral;
}

const rules: ReplyRules = { referralDecisionTargetMinutes: 2 * HOUR, dayZero: DAY_ZERO };
const nineToFive = { open: 9 * HOUR, close: 17 * HOUR };
const openHours: ReplyRules = {
  ...rules,
  communityTeamHours: {
    [TEAM]: {
      week: [nineToFive, nineToFive, nineToFive, nineToFive, nineToFive, null, null],
      closedPublicHolidays: true,
      closedDates: [],
    },
  },
};

describe("D-566: when a community referral is overdue", () => {
  it.each([1, 2, 3] as const)("tier %i is overdue after the reply limit, whatever its tier limit", (tier) => {
    const r = referral(tier, 10 * HOUR);
    expect(isReferralOverdue(r, 12 * HOUR, rules)).toBe(false);
    expect(isReferralOverdue(r, 12 * HOUR + 1, rules)).toBe(true);
    expect(getReferralPriority(r, 12 * HOUR + 1, rules)).toBe("overdue");
  });

  it("follows the limit set in Settings", () => {
    const r = referral(1, 10 * HOUR);
    expect(isReferralOverdue(r, 13 * HOUR, { ...rules, referralDecisionTargetMinutes: 4 * HOUR })).toBe(false);
  });

  it("does not count the hours a team is closed, and never adds them to how late it is", () => {
    const r = referral(1, 16 * HOUR); // one open hour left on Monday
    expect(isReferralOverdue(r, DAY + 8 * HOUR, openHours)).toBe(false);
    expect(referralDue(r, DAY + 8 * HOUR, openHours).dueAt).toBe(DAY + 10 * HOUR);
    const late = DAY + 10 * HOUR + 30;
    expect(waitWords(r, late, openHours)).toMatchObject({ overdue: true, due: "30 min overdue" });
    expect(referralDueAt(r, late, openHours)).toBe(late - 30);
  });

  it("still needs a decision after 72 hours with no answer (D-338)", () => {
    expect(getReferralPriority(referral(3, 0), 72 * HOUR, openHours)).toBe("needs_decision");
  });

  it("leaves a referral that asks a ward on its tier limit", () => {
    for (const asked of [[ward], [ward, community]]) {
      const r = referral(1, 10 * HOUR, asked);
      expect(asksOnlyCommunity(r)).toBe(false);
      expect(isReferralOverdue(r, 11 * HOUR - 1, rules)).toBe(false);
      expect(isReferralOverdue(r, 11 * HOUR, rules)).toBe(true);
    }
  });

  it("says the team opens later, not 0 seconds, when a team shuts exactly at the limit", () => {
    const r = referral(1, 15 * HOUR);
    expect(waitWords(r, 20 * HOUR, openHours)).toMatchObject({ overdue: false, due: "due when the team opens" });
    expect(referralDueAt(r, 20 * HOUR, openHours)).toBeUndefined();
    expect(waitWords(r, 17 * HOUR, rules)).toMatchObject({ overdue: false, due: "due now" });
  });

  it("is late on Home as on the list at 72 hours, even while the team is closed", () => {
    const r = referral(2, 4 * DAY + 16 * HOUR); // 4 pm Friday: one open hour counted by Monday 9 am
    const shut: ReplyRules = {
      ...openHours,
      communityTeamHours: {
        [TEAM]: { ...openHours.communityTeamHours![TEAM]!, closedDates: ["2027-01-11"] },
      },
    };
    const at = r.raisedAt + 72 * HOUR;
    expect(getReferralPriority(r, at, shut)).toBe("needs_decision");
    expect(isReferralOverdue(r, at, shut)).toBe(true);
  });

  it("owes no answer once declined or withdrawn", () => {
    const r = referral(1, 10 * HOUR);
    const settled = (change: object) => ({ ...r, destinations: [{ ...r.destinations[0]!, ...change }] }) as Referral;
    for (const change of [{ state: "declined", decidedAt: 11 * HOUR }, { withdrawnAt: 11 * HOUR }])
      expect(waitWords(settled(change), 15 * HOUR, rules)).toMatchObject({ overdue: false, due: "no due time" });
  });
});

describe("D-566: the copy each desk is sent", () => {
  const sent = (asked: readonly unknown[]) => ({
    ...referral(1, 10 * HOUR, asked),
    intake: { needs: { kind: "community", firstContact: "24 hours" } },
  });

  it("gives the sending ward, whose copy names no team, the reply limit and never the tier limit", () => {
    const copy = sent([]) as unknown as Referral;
    expect(asksOnlyCommunity(copy)).toBe(true);
    expect(isReferralOverdue(copy, 11 * HOUR + 30, rules)).toBe(false);
    expect(isReferralOverdue(copy, 12 * HOUR + 1, rules)).toBe(true);
    // Hours are entered for some team, and this desk cannot tell which was asked.
    expect(waitWords(copy, 20 * HOUR, openHours)).toMatchObject({ overdue: false, due: "no due time" });
  });

  it("holds on the copy the app really sends the ward and its site", () => {
    const seeded = seedWardFlowState();
    const unit = seeded.units.find((row) => row.id === "fsh-adult-secure")!;
    const raised = {
      ...sent([community]),
      source: "psychiatric_ward",
      originUnitId: unit.id,
      originSiteCode: unit.siteCode,
    } as unknown as Referral;
    const state = { ...seeded, referrals: [raised] };
    const options = { now: 11 * HOUR + 30, places: wardPlaceLookup(state.units) };
    for (const access of [
      { role: "ward", scope: { kind: "ward", unitIds: [unit.id] } },
      { role: "bed_manager", scope: { kind: "site", siteCode: unit.siteCode } },
    ] as const) {
      const copy = scopeWardFlowState(state, access, options).state.referrals[0]!;
      expect(copy.destinations, access.role).toEqual([]);
      expect(isReferralOverdue(copy, 11 * HOUR + 30, rules), access.role).toBe(false);
      expect(isReferralOverdue(copy, 12 * HOUR + 1, rules), access.role).toBe(true);
    }
  });

  it("keeps the tier limit for a ward referral whose lines are hidden", () => {
    expect(asksOnlyCommunity(referral(1, 10 * HOUR, []))).toBe(false);
  });
});
