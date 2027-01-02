// D-567: the sending ward and its site read the same due and overdue as the coordinator, without being
// told which team was asked, and never read an answered or withdrawn referral as overdue.
import { describe, expect, it } from "vitest";
import { getReferralPriority } from "@/components/ward-management/referrals/referral-priority";
import { waitWords } from "@/components/ward-management/referrals/referral-board-parts";
import { isbarText } from "@/components/ward-management/referrals/referral-board-sheets";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { scopeWardFlowState } from "@/components/ward-management/ward-access-state";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Referral } from "@/components/ward-management/ward-model";
import { copyWardPartialView, isWardPartialView } from "@/components/ward-management/ward-partial-view-contract";
import { projectWardPartialView } from "@/components/ward-management/ward-partial-view-projector";
import { isReferralOverdue, type ReplyRules } from "@/components/ward-management/ward-referral-due";
import { senderPresentationLookup } from "@/components/ward-management/ward-sender-presentation";
import type { WardAccess } from "@/components/ward-management/ward-role-access";
import { FIXTURE_HISTORY } from "./helpers/ward-referral-history";

const TEAM = "Armadale community team";
const OTHER = "Bentley community team";
const HOUR = 60;
const DAY = 24 * HOUR;
const nineToFive = { open: 9 * HOUR, close: 17 * HOUR };
const hours = {
  week: [nineToFive, nineToFive, nineToFive, nineToFive, nineToFive, null, null],
  closedPublicHolidays: true,
  closedDates: [],
};
// Midnight, Monday 4 January 2027 in Perth.
const plain = { referralDecisionTargetMinutes: 2 * HOUR, dayZero: new Date("2027-01-03T16:00:00Z") };
const ruleSets: [string, ReplyRules][] = [
  ["no hours entered", plain],
  ["the team's hours entered", { ...plain, communityTeamHours: { [TEAM]: hours } } as ReplyRules],
  ["only another team's hours entered", { ...plain, communityTeamHours: { [OTHER]: hours } } as ReplyRules],
];

const seeded = seedWardFlowState();
const unit = seeded.units.find((row) => row.id === "fsh-adult-secure")!;
const desks: [string, WardAccess][] = [
  ["ward", { role: "ward", scope: { kind: "ward", unitIds: [unit.id] } }],
  ["site", { role: "bed_manager", scope: { kind: "site", siteCode: unit.siteCode } }],
];

function referral(raisedAt: number, change: object = {}, parent: object = {}): Referral {
  return {
    id: "RF-TEST",
    ageBand: "Adult",
    destinations: [{ destination: { kind: "community_team", teamName: TEAM }, state: "queued", ...change }],
    homeRegion: "Perth Metropolitan",
    suburb: { kind: "named", name: "Armadale" },
    source: "psychiatric_ward",
    originUnitId: unit.id,
    originSiteCode: unit.siteCode,
    raisedAt,
    urgency: 1,
    transportNeeded: false,
    intake: {
      needs: { kind: "community", firstContact: "24 hours" },
      medicalClearance: { cleared: true },
      riskFlags: [],
      noKnownRisks: true,
    },
    ...FIXTURE_HISTORY,
    ...parent,
  } as unknown as Referral;
}

/** What the desk really holds: its scoped copy, and the display summary sent beside it. */
function atDesk(row: Referral, access: WardAccess, now: number, rules: ReplyRules) {
  const state = { ...seeded, referrals: [row] };
  const options = { now, places: wardPlaceLookup(state.units) };
  const view = projectWardPartialView(state, access, { ...options, replyRules: rules });
  expect(isWardPartialView(view)).toBe(true);
  const senderFor = senderPresentationLookup(copyWardPartialView(JSON.parse(JSON.stringify(view))), true).referralFor;
  return {
    view,
    copy: scopeWardFlowState(state, access, options).state.referrals[0]!,
    rules: { ...rules, senderFor } as ReplyRules,
  };
}

describe.each(desks)("D-567: a community referral at the sending %s", (_desk, access) => {
  it.each(ruleSets)("reads due and overdue as the coordinator does, with %s", (_name, rules) => {
    // Monday 10 am, exactly two open hours before closing, 4 pm, overnight and Friday 4 pm.
    for (const raisedAt of [10 * HOUR, 15 * HOUR, 16 * HOUR, 22 * HOUR, 4 * DAY + 16 * HOUR])
      for (let now = raisedAt; now <= raisedAt + 80 * HOUR; now += 53) {
        const row = referral(raisedAt);
        const desk = atDesk(row, access, now, rules);
        const at = `raised ${raisedAt}, now ${now}`;
        expect(desk.copy.destinations, at).toEqual([]);
        expect(isReferralOverdue(desk.copy, now, desk.rules), at).toBe(isReferralOverdue(row, now, rules));
        expect(getReferralPriority(desk.copy, now, desk.rules), at).toBe(getReferralPriority(row, now, rules));
        const theirs = waitWords(row, now, rules);
        const ours = waitWords(desk.copy, now, desk.rules);
        // Past an open-hours limit the desk is not told how many open hours have gone, so it gives no figure.
        expect([theirs.due, theirs.overdue ? "overdue" : theirs.due], at).toContain(ours.due);
      }
  });

  it.each(ruleSets)("is never overdue once answered or withdrawn, even after 72 hours, with %s", (_name, rules) => {
    for (const change of [
      { state: "declined", decidedAt: 11 * HOUR, declineReason: "no_capacity" },
      { withdrawnAt: 11 * HOUR },
    ])
      for (const now of [15 * HOUR, 10 * HOUR + 75 * HOUR]) {
        const desk = atDesk(referral(10 * HOUR, change), access, now, rules);
        expect(desk.view.referrals).toHaveLength(1);
        expect(waitWords(desk.copy, now, desk.rules)).toMatchObject({ overdue: false, due: "clock stopped" });
        expect(isbarText(desk.copy, "Test", "T1", "Adult", now, desk.rules)).not.toMatch(/overdue/iu);
        expect(getReferralPriority(desk.copy, now, desk.rules)).toBe("urgent");
      }
  });

  it("is told no team and no hours", () => {
    const sent = JSON.stringify(atDesk(referral(10 * HOUR), access, 11 * HOUR, ruleSets[1]![1]).view);
    expect(sent).not.toMatch(/Armadale|team|week|closed/iu);
    expect(JSON.parse(sent).referrals[0].communityReply).toEqual({
      dueAt: 12 * HOUR,
      lateFrom: 12 * HOUR,
      openHoursOnly: true,
    });
  });
});

// An ED's "refer to community team" makes a referral with no form, so the copy never says community.
describe.each(ruleSets)("D-567: a community referral an ED sent on, at its site, with %s", (_name, rules) => {
  it.each([1, 2, 3] as const)("reads due and overdue as the coordinator does at tier %i", (urgency) => {
    const fromEd = { source: "ed_medical", originUnitId: undefined, intake: undefined, urgency };
    for (const raisedAt of [10 * HOUR, 16 * HOUR])
      for (let now = raisedAt; now <= raisedAt + 76 * HOUR; now += 53) {
        const row = referral(raisedAt, {}, fromEd);
        const desk = atDesk(row, desks[1]![1], now, rules);
        const at = `raised ${raisedAt}, now ${now}`;
        expect(desk.copy.destinations, at).toEqual([]);
        expect(getReferralPriority(desk.copy, now, desk.rules), at).toBe(getReferralPriority(row, now, rules));
        const theirs = waitWords(row, now, rules);
        expect([theirs.due, theirs.overdue ? "overdue" : theirs.due], at).toContain(
          waitWords(desk.copy, now, desk.rules).due,
        );
      }
  });
});

it("never says late or needs a decision while the outcome is unavailable", () => {
  const { copy } = atDesk(referral(10 * HOUR), desks[0]![1], 11 * HOUR, plain);
  const unavailable: ReplyRules = { ...plain, senderFor: () => null };
  expect(getReferralPriority(copy, 90 * HOUR, unavailable)).toBe("urgent");
  expect(waitWords(copy, 90 * HOUR, unavailable).waited).toBe("Progress unavailable");
});

it("sends nothing new where the desk can work it out itself", () => {
  const { view } = atDesk(referral(10 * HOUR), desks[0]![1], 11 * HOUR, plain);
  expect(view.referrals[0]).not.toHaveProperty("communityReply");
});

it("refuses a due time on an answered referral, or one carrying anything else", () => {
  const { view } = atDesk(referral(10 * HOUR), desks[0]![1], 11 * HOUR, ruleSets[1]![1]);
  const row = view.referrals[0] as { communityReply?: object };
  const withRow = (change: object) => ({ ...view, referrals: [{ ...row, ...change }] });
  expect(isWardPartialView(withRow({ state: "declined", decidedAt: 11 * HOUR }))).toBe(false);
  expect(isWardPartialView(withRow({ communityReply: { ...row.communityReply, teamName: TEAM } }))).toBe(false);
});
