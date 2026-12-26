import type { Referral } from "@/components/ward-management/ward-model";
import {
  communityTeamById,
  communityTeamSlug,
  isAwaitingTeamAnswer,
  namesTeam,
} from "@/components/ward-management/community/community-derivations";

/**
 * The community team's "Referrals to answer" figure (D-220, D-686), in a small file the menu can
 * read. It counts the live referrals that ask this team and are still unanswered, overdue ones
 * included: the same referrals `referralsWaitingOnTeam` lists on the team page.
 */
export function teamReferralsToAnswer(referrals: readonly Referral[], teamName: string): number {
  const team = communityTeamById(communityTeamSlug(teamName)) ?? { id: communityTeamSlug(teamName), name: teamName };
  return referrals.filter((referral) => asksTeam(referral, team)).length;
}

function asksTeam(referral: Referral, team: Parameters<typeof namesTeam>[1]): boolean {
  return referral.destinations.some(
    (arm) =>
      arm.destination.kind === "community_team" &&
      namesTeam(arm.destination.teamName, team) &&
      isAwaitingTeamAnswer(arm),
  );
}
