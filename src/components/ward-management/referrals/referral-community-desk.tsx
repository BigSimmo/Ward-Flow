"use client";
// Desk views (Josh, 31 Oct 2026): the community clinician's differences on the one Referrals board,
// kept here so `referral-board.tsx` stays readable. Every piece is for `access.role === "community"`
// only; the coordinator and the other desks never reach it.
//
// Permissions are unchanged. On /bedchart/referrals today a community desk takes a referral for
// itself, logs a call, adds a correction and withdraws a referral it sent (all in its own role),
// and answers a referral's community arm. Those stay; this file adds wording and a link only.

import Link from "next/link";
import { UsersRound } from "lucide-react";

import { useDeskNavCounts } from "@/components/ward-management/use-desk-nav-counts";
import { communityTeamSlug } from "@/components/ward-management/community/community-derivations";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { homeHrefFor } from "@/components/ward-management/ward-role-access";
import { HeroAct, buttonClass, cx, type HeroChipItem } from "@/components/wf";

export type CommunityDesk = {
  /** "Midland team", or the name as given when it already says team. Undefined when unscoped. */
  teamLabel: string | undefined;
  /** The team's own page, where its Waiting list is. */
  teamHref: string;
  /**
   * The rail's Referrals count on a team desk, which reads the team page's "Referrals to answer"
   * (`teamReferralsToAnswer`, D-220). Those referrals are answered on the team page, not here.
   */
  teamToAnswer: number;
};

/** The community clinician's team and its page; `undefined` at every other desk. */
export function useCommunityDesk(): CommunityDesk | undefined {
  const access = useEffectiveWardAccess();
  // The rail's own Referrals count for this desk (on a team desk, the team page's figure).
  const railReferrals = useDeskNavCounts().referrals?.value ?? 0;
  if (access.role !== "community") return undefined;
  const teamName = access.scope.kind === "team" ? access.scope.teamName : undefined;
  return {
    teamLabel: teamName ? (/\bteam\b/i.test(teamName) ? teamName : `${teamName} team`) : undefined,
    teamHref: homeHrefFor(access, communityTeamSlug),
    teamToAnswer: access.scope.kind === "team" ? railReferrals : 0,
  };
}

/** The page names the team, never "statewide". */
export function communityEyebrow(desk: CommunityDesk): string {
  return desk.teamLabel ? `Referrals · ${desk.teamLabel}` : "Referrals";
}

/** An empty list reads as a state, as on the team page. D-285: the title names the team. */
export function communityQueueTitle(count: number, teamLabel?: string): string {
  const team = teamLabel ? `the ${teamLabel}` : "the team";
  return count === 0 ? `Nothing waiting on ${team}` : `${count} waiting on ${team}`;
}

/** D-285: the team's Waiting list as a quick chip on the desk's top, where the coordinator's Bed meeting sits. */
export function communityTeamChip(desk: CommunityDesk): HeroChipItem {
  return {
    id: "team",
    label: "Team Waiting list",
    icon: <UsersRound size={16} strokeWidth={1.75} aria-hidden="true" />,
    href: desk.teamHref,
    testId: "ward-referral-team-page",
  };
}

/**
 * D-285: the referrals the rail counts for a team desk wait on the team page, so the act card says
 * so and opens it, rather than the board reading "Nothing waiting" beside a rail that says 3.
 */
export function communityTeamAct(desk: CommunityDesk) {
  const count = desk.teamToAnswer;
  return (
    <HeroAct
      tone="warning"
      testId="ward-referral-team-act"
      title={`${count} ${count === 1 ? "referral" : "referrals"} to answer on the team page`}
      action={{ label: "Open team page", href: desk.teamHref, testId: "ward-referral-team-referrals" }}
    />
  );
}

/**
 * The way to the team page's Waiting list. It stands where the coordinator's Next overdue and Bed
 * meeting list sit: the bed meeting list is not a screen this desk opens.
 */
export function CommunityTeamLink({
  desk,
  phone = false,
  className,
}: {
  desk: CommunityDesk;
  /** The phone hero's pill size (Home's hero pills), not the desktop hero's small tool. */
  phone?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={desk.teamHref}
      className={cx(buttonClass({ variant: "onHero", size: phone ? "md" : "sm" }), className)}
      data-testid="ward-referral-team-page"
    >
      Open the team&rsquo;s Waiting list
    </Link>
  );
}
