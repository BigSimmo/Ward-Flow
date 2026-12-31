"use client";
// Desk views (Josh, 31 Oct 2026): the community clinician's differences on the one Referrals board,
// kept here so `referral-board.tsx` stays readable. Every piece is for `access.role === "community"`
// only; the coordinator and the other desks never reach it.
//
// Permissions are unchanged. On /bedchart/referrals today a community desk takes a referral for
// itself, logs a call, adds a correction and withdraws a referral it sent (all in its own role),
// and answers a referral's community arm. Those stay; this file adds wording and a link only.

import dynamic from "next/dynamic";
import { UsersRound } from "lucide-react";

import { withLoadRetry } from "@/components/ward-management/load-retry";
import { useDeskNavCounts } from "@/components/ward-management/use-desk-nav-counts";
import { communityTeamSlug } from "@/components/ward-management/community/community-derivations";
import { asksTeam } from "@/components/ward-management/community/team-referral-count";
import type { Referral, Unit } from "@/components/ward-management/ward-model";
import { awaitsCoordinatorPlacement } from "@/components/ward-management/ward-referrals";
import { useEffectiveWardAccess } from "@/components/ward-management/shell/ward-access-store";
import { homeHrefFor } from "@/components/ward-management/ward-role-access";
import { HeroAct, type HeroChipItem } from "@/components/wf";
import { openArms } from "./referral-board-parts";
import { destinationWords } from "./referral-ward-names";

/** Q72 (D-685): only a community desk loads its updates list. */
export const ReferralTeamUpdates = dynamic(
  withLoadRetry(() => import("./referral-team-updates").then((m) => m.ReferralTeamUpdates)),
);

export type CommunityTeamDesk = {
  /** The desk's team as its scope names it. Undefined when unscoped. */
  teamName: string | undefined;
  /** "Midland team", or the name as given when it already says team. Undefined when unscoped. */
  teamLabel: string | undefined;
  /** The team's own page, where it answers what was asked of it. */
  teamHref: string;
};

export type CommunityDesk = CommunityTeamDesk & {
  /** The rail's Referrals count on a team desk (`teamReferralsToAnswer`, D-220): live, answered on the team page. */
  teamToAnswer: number;
};

/** The community clinician's team and its page; `undefined` at every other desk. */
export function useCommunityTeamDesk(): CommunityTeamDesk | undefined {
  const access = useEffectiveWardAccess();
  if (access.role !== "community") return undefined;
  const teamName = access.scope.kind === "team" ? access.scope.teamName : undefined;
  return {
    teamName,
    teamLabel: teamName ? (/\bteam\b/i.test(teamName) ? teamName : `${teamName} team`) : undefined,
    teamHref: homeHrefFor(access, communityTeamSlug),
  };
}

/** The same, with how many referrals wait on the team's answer. */
export function useCommunityDesk(): CommunityDesk | undefined {
  const desk = useCommunityTeamDesk();
  // The rail's own Referrals count for this desk (on a team desk, the team page's figure).
  const railReferrals = useDeskNavCounts().referrals?.value ?? 0;
  return desk && { ...desk, teamToAnswer: desk.teamName === undefined ? 0 : railReferrals };
}

/** FE-37 (D-686): "asked" when the referral waits on this team; "sent" when it waits on somebody else. */
export function communityReferralSide(referral: Referral, desk: CommunityTeamDesk): "asked" | "sent" {
  return desk.teamName !== undefined && asksTeam(referral, desk.teamName) ? "asked" : "sent";
}

/**
 * Every place still to answer: "a ward and the bed coordinator". Empty once all have answered. A
 * ward is never named to a community team (D-657).
 */
export function referralWaitsOn(referral: Referral, units: readonly Unit[]): string {
  const names = [
    ...new Set(
      openArms(referral).map((arm) =>
        awaitsCoordinatorPlacement(arm)
          ? "the bed coordinator"
          : arm.destination.kind === "psychiatric_ward"
            ? "a ward"
            : destinationWords(arm.destination, units),
      ),
    ),
  ];
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "");
}

/** The row's own line: which of the two kinds it is, and who it waits on. */
export function communityRowLine(referral: Referral, desk: CommunityTeamDesk, units: readonly Unit[]): string {
  return communityReferralSide(referral, desk) === "asked"
    ? "Asked of us · answer on the team page"
    : `Sent by us · waiting on ${referralWaitsOn(referral, units)}`;
}

/**
 * The title names the team and never counts a referral the team sent as waiting on it (FE-37). An
 * empty list reads as a state, as on the team page.
 */
export function communityQueueTitle(queued: readonly Referral[], desk: CommunityTeamDesk): string {
  const team = desk.teamLabel ? `the ${desk.teamLabel}` : "the team";
  const asked = queued.filter((referral) => communityReferralSide(referral, desk) === "asked").length;
  const sent = queued.length - asked;
  if (asked === 0 && sent === 0) return `Nothing waiting on ${team}`;
  if (asked === 0) return `${sent} sent, waiting on others`;
  return sent === 0 ? `${asked} waiting on ${team}` : `${asked} waiting on ${team}, ${sent} on others`;
}

/** D-285: the team page, where the referrals asked of the team are answered, as a quick chip on the desk's top, where the coordinator's Bed meeting sits. */
export function communityTeamChip(desk: CommunityDesk): HeroChipItem {
  return {
    id: "team",
    label: "Asked of us",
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
