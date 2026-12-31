"use client";

/**
 * D-767: the "Referral" kind in Remind me, for a community team desk only. It lists the referrals
 * still waiting for that desk's own team, read from the provider's community projection (FD-23) and
 * matched to the team as the Community screen matches them.
 */
import { useMemo } from "react";

import { isAwaitingTeamAnswer, namesTeam } from "@/components/ward-management/community/community-derivations";
import { sentAgo } from "@/components/ward-management/community/community-sent-referrals";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import type { Instant } from "@/components/ward-management/ward-clock";
import { useCommunityScopedReferrals } from "@/components/ward-management/ward-flow-provider";
import type { CommunityScopedReferral } from "@/components/ward-management/ward-referral-visibility";
import { referralOrigin } from "./ward-tool-remind-store";

/** The desk's own team's open referrals, oldest first. Undefined on every desk that is not a team's. */
export function useTeamOpenReferrals(): readonly CommunityScopedReferral[] | undefined {
  const access = useEffectiveWardAccess();
  const referrals = useCommunityScopedReferrals();
  const teamName = access.role === "community" && access.scope.kind === "team" ? access.scope.teamName : undefined;
  return useMemo(() => {
    if (teamName === undefined) return undefined;
    const team = { id: teamName, name: teamName };
    return referrals
      .filter(({ addressing }) => namesTeam(addressing.destination.teamName, team) && isAwaitingTeamAnswer(addressing))
      .sort((a, b) => a.raisedAt - b.raisedAt);
  }, [referrals, teamName]);
}

/** What tells one reference from another in the picker: where it came from and when. Never the person. */
export function referralFacts(referral: CommunityScopedReferral, now: Instant): string {
  return `${referralOrigin(referral)}, sent ${sentAgo(referral.raisedAt, now)}`;
}
