import type { Referral } from "@/components/ward-management/ward-model";
import {
  communityTeamById,
  communityTeamSlug,
  isAwaitingTeamAnswer,
  namesTeam,
} from "@/components/ward-management/community/community-derivations";

/** True when `referral` asks the named team and the team has not answered it. */
export function asksTeam(referral: Referral, teamName: string): boolean {
  const id = communityTeamSlug(teamName);
  const team = communityTeamById(id) ?? { id, name: teamName };
  return referral.destinations.some(
    (arm) =>
      arm.destination.kind === "community_team" &&
      namesTeam(arm.destination.teamName, team) &&
      isAwaitingTeamAnswer(arm),
  );
}

/**
 * The community team's "Referrals to answer" figure (D-220, D-686), in a small file the menu can
 * read. It counts the live referrals that ask this team and are still unanswered, overdue ones
 * included: the same referrals `referralsWaitingOnTeam` lists on the team page.
 */
export function teamReferralsToAnswer(referrals: readonly Referral[], teamName: string): number {
  return referrals.filter((referral) => asksTeam(referral, teamName)).length;
}
