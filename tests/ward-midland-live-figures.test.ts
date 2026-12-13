import { describe, expect, it } from "vitest";
import {
  communityHubLists,
  communityTeamById,
} from "@/components/ward-management/community/community-derivations";
import { midlandLiveFigures } from "@/components/ward-management/community/team-2026/midland-live-figures";
import { isDueWithinDays, isPastDate } from "@/components/ward-management/statistics/statistics-dates";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";

describe("ROLES-10 (D-442): team home counts match Statistics", () => {
  it("counts nothing, and does not throw, with no admissions", () => {
    expect(midlandLiveFigures([], [], 0)).toMatchObject({ homeIn7Days: 0, datesPassed: 0, inHospital: 0, rows: [] });
  });
  it("returns zeros for an unknown team", () => {
    expect(midlandLiveFigures([], [], 0, "no-such-team")).toMatchObject({ homeIn7Days: 0, datesPassed: 0 });
  });
  it("counts and rows equal Statistics' own helpers on the same dated sample admissions", () => {
    const { admissions, referrals } = seedWardFlowState();
    const team = communityTeamById("midland")!;
    const ours = communityHubLists(admissions, team, referrals).currentlyAdmitted;
    expect(ours.length).toBeGreaterThan(2);
    const now = 10 * 1440 * 60;
    const DAY = 1440;
    // Spread dates: one past, one today, one in 3 days, one in 20 days, the rest undated.
    const offsets = [-3, 0, 3, 20];
    const dated = admissions.map((a) => {
      const i = ours.findIndex((o) => o.id === a.id);
      return i < 0 ? a : { ...a, expectedDischargeAt: i < offsets.length ? now + offsets[i]! * DAY : null };
    });
    const lists = communityHubLists(dated, team, referrals);
    const withDates = lists.expectedBack.filter((a) => a.expectedDischargeAt !== null);
    const live = midlandLiveFigures(dated, referrals, now);
    expect(live.homeIn7Days).toBe(withDates.filter((a) => isDueWithinDays(a.expectedDischargeAt!, now, 7)).length);
    expect(live.datesPassed).toBe(withDates.filter((a) => isPastDate(a.expectedDischargeAt!, now)).length);
    expect(live.homeIn7Days).toBeGreaterThan(0);
    expect(live.datesPassed).toBeGreaterThan(0);
    expect(live.inHospital).toBe(lists.currentlyAdmitted.length);
    expect(live.rows.map((r) => r.id).sort()).toEqual(lists.currentlyAdmitted.map((a) => a.id).sort());
    expect(live.rows.filter((r) => r.passed).length).toBe(live.datesPassed);
  });
});
