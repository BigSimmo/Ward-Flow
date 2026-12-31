"use client";

import { HomeTeamHeadsUpCard } from "@/components/ward-management/home-team-heads-up-card";
import type { Instant } from "@/components/ward-management/ward-clock";
import { CatchmentInHospitalCard } from "./catchment-in-hospital-card";
import type { CommunityTeam } from "./community-derivations";
import { DiversionReturnReview } from "./diversion-return-review-card";

/**
 * The cards that load after a community team's page. They come together, so one arriving late never
 * pushes another down while someone is reading or about to tap. Each draws nothing when it is empty.
 */
export function CommunityLateCards({ team, now }: { team: CommunityTeam; now: Instant }) {
  return (
    <>
      {/* Home team heads-up (item 46, D-133): open-episode patients now in an ED. */}
      <HomeTeamHeadsUpCard team={team} now={now} />
      {/* REG-174: people in the team's area who are in hospital, with the dates only. */}
      <CatchmentInHospitalCard team={team} now={now} />
      {/* Batch 3 item 28 (D-136): only the team that took the person sees this review prompt. */}
      <DiversionReturnReview team={team} now={now} />
    </>
  );
}
