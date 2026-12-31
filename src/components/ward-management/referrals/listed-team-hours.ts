import type { WardConfiguration } from "@/components/ward-management/ward-configuration";
import { communityTeamOptions } from "./referral-destination-options";

/** Q26 (clinical sitting 26 Dec 2026): hours are kept for a listed team only, never a typed name. */
export const UNLISTED_TEAM_HOURS = "Community team hours must name a listed team.";
export function unlistedTeamHours(configuration: Pick<WardConfiguration, "communityTeamHours">): boolean {
  const listed = communityTeamOptions();
  return Object.keys(configuration.communityTeamHours ?? {}).some((team) => !listed.includes(team));
}
