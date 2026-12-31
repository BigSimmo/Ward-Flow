import { describe, expect, it } from "vitest";

import { COMMUNITY_TEAM_PAGES } from "@/components/ward-management/community/community-derivations";
import { teamReferralsToAnswer } from "@/components/ward-management/community/team-referral-count";
import { scopeWorld, seedWorld, teamDeskWaiting } from "../backend/ward-flow/engine";

// R2-24-5: the switch-desk list shows the same referrals-to-answer figure as the team's own page.
describe("community desk waiting figure", () => {
  const at = new Date("2026-12-31T01:00:00Z");
  const seeded = seedWorld(at);
  const team = COMMUNITY_TEAM_PAGES.find((candidate) => candidate.id === "midland")!;
  // The seed asks no team anything, so two seeded referrals are addressed to Midland, unanswered.
  const world = {
    ...seeded,
    state: {
      ...seeded.state,
      referrals: seeded.state.referrals.map((referral, index) =>
        index < 2
          ? {
              ...referral,
              destinations: [
                { destination: { kind: "community_team" as const, teamName: team.name }, state: "queued" as const },
              ],
            }
          : referral,
      ),
    },
  };

  it("matches the team page's figure for every team, and is not zero for all of them", () => {
    const figures = COMMUNITY_TEAM_PAGES.map((team) => {
      const access = { role: "community" as const, scope: { kind: "team" as const, teamName: team.name } };
      const onPage = teamReferralsToAnswer(scopeWorld(world, access, at).state.referrals, team.name);
      expect(teamDeskWaiting(world, access, at), team.name).toBe(onPage);
      // The workspace scope drops nothing the team is asked about.
      expect(onPage, team.name).toBe(teamReferralsToAnswer(world.state.referrals, team.name));
      return onPage;
    });
    expect(figures.reduce((sum, figure) => sum + figure, 0)).toBeGreaterThanOrEqual(2);
  });
});
