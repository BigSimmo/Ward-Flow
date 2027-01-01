// D-566 (Josh, 1 Jan 2027): a community referral is late by the community reply limit, never by its tier.
import { describe, expect, it } from "vitest";
import { waitWords } from "@/components/ward-management/referrals/referral-board-parts";
import { referralDueAt } from "@/components/ward-management/referrals/referral-board-model";
import {
  asksOnlyCommunity,
  isReferralOverdue,
  referralDue,
  type ReplyRules,
} from "@/components/ward-management/referrals/referral-due";
import { getReferralPriority } from "@/components/ward-management/referrals/referral-priority";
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
});
