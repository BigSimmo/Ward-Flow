/*
 * Fix plan item 17 (D-74): the wording for the referrals a community team sent, shared by the team
 * page's desktop Sent tab and its phone Sent list so the two never drift apart.
 */

import { MINUTES_PER_DAY, perthDateLabel, type Instant } from "../ward-clock";
import type { ReferralDestination } from "../ward-model";
import type { CommunitySentAddressing, CommunitySentReferral } from "../ward-referral-visibility";
import { referralDestinationLabel, referralPurposeLabel } from "../ward-referrals";
import { communityTeamSlug, type CommunityTeam } from "./community-derivations";
import { elapsedDaysPhrase } from "./community-elapsed";

/**
 * `ward-access-scope.ts`'s `communityTeamKey`, in slug form. Importing that module here split the
 * shared bundle and cost every page about 0.25 KB (PR #564), so it is restated. Two names match
 * under one exactly when they match under the other. Keep the two in step.
 */
function sendingTeamKey(name: string): string {
  return communityTeamSlug(name).replace(/-community-team$/u, "");
}

/**
 * The referrals `team` sent, newest first, matched on the sending team's name the way the desk scope
 * matches it (`sendingTeamKey`), so this list and what a team desk may see agree. It lives here, not
 * in `community-derivations.ts`, so it loads with the team page rather than on every page.
 */
export function referralsSentByTeam(
  sent: readonly CommunitySentReferral[],
  team: CommunityTeam,
): CommunitySentReferral[] {
  const teamKey = sendingTeamKey(team.name);
  if (teamKey === "") return [];
  return sent
    .filter((referral) => sendingTeamKey(referral.sendingTeamName) === teamKey)
    .sort((a, b) => b.raisedAt - a.raisedAt);
}

/** How long ago a referral was sent, as elapsed time, never a clock face. */
export function sentAgo(raisedAt: Instant, now: Instant): string {
  const minutes = Math.max(0, now - raisedAt);
  if (minutes < 60) return "less than an hour ago";
  if (minutes < MINUTES_PER_DAY) {
    const hours = Math.floor(minutes / 60);
    return `${hours === 1 ? "1 hour" : `${hours} hours`} ago`;
  }
  return `${elapsedDaysPhrase(Math.floor(minutes / MINUTES_PER_DAY))} ago`;
}

/** A place the referral went. A ward is never named (Q26, D-657). */
function sentPlaceName({ destination }: CommunitySentAddressing): string {
  return destination.kind === "psychiatric_ward" ? "A ward" : referralDestinationLabel(destination);
}

/** One place the referral went and its answer. */
export function sentPlaceLine(addressing: CommunitySentAddressing): string {
  return `${sentPlaceName(addressing)}: ${addressing.answer}`;
}

/** D-77 group A: what one place was asked for. An ED arm always names its purpose, as
 *  `referralDestinationLabel` requires, so a review request never reads as a bed request. */
function askedFor(destination: ReferralDestination): string {
  switch (destination.kind) {
    case "psychiatric_ward":
      return destination.secureBedNeeded ? "Ward bed, locked" : "Ward bed";
    case "emergency_department":
      return `ED, ${referralPurposeLabel(destination.purpose).toLowerCase()}`;
    case "community_team":
      return "Community team";
  }
}

/** D-77 group A: what the referral asked for, once per kind of request. */
export function sentAskedFor(referral: CommunitySentReferral): string {
  return [...new Set(referral.addressings.map((addressing) => askedFor(addressing.destination)))].join(" and ");
}

/** D-77 group A: where it was sent, as one short line. */
export function sentToLine(referral: CommunitySentReferral): string {
  const places = referral.addressings;
  if (places.length === 1) {
    const only = places[0]!;
    return `Asked ${only.destination.kind === "psychiatric_ward" ? "1 ward" : sentPlaceName(only)}`;
  }
  return places.every(({ destination }) => destination.kind === "psychiatric_ward")
    ? `Asked ${places.length} wards`
    : `Asked ${places.length} places`;
}

export type SentAnswerTone = "accepted" | "declined" | "waiting" | "withdrawn";

const OUTCOME_WORD = {
  accepted: "Accepted",
  declined: "Declined",
  admitted: "Admitted",
  closed: "Closed by the emergency department",
} as const;

/**
 * The Answer column, in words and a tone. PJ-06 (Q26, D-497 item 2): what happened and its date, and
 * no ward, reason or clinical detail. The place lines carry each place's own answer.
 */
export function sentAnswer(referral: CommunitySentReferral, dayZero?: Date): { text: string; tone: SentAnswerTone } {
  if (referral.withdrawn) return { text: "Withdrawn.", tone: "withdrawn" };
  const { kind, at } = referral.outcome;
  if (kind !== "waiting") {
    const on = at !== undefined && dayZero ? ` ${perthDateLabel(at, dayZero, { day: "numeric", month: "short" })}` : "";
    return {
      text: `${OUTCOME_WORD[kind]}${on}.`,
      tone: kind === "admitted" ? "accepted" : kind === "closed" ? "waiting" : kind,
    };
  }
  // FE-37 (D-686): it says who it waits on, never the team that sent it. A ward stays unnamed (D-657).
  // No place is open once a journey carries the referral on.
  const open = referral.addressings.filter((addressing) => addressing.open);
  const only = open.length === 1 ? open[0]! : undefined;
  const waiting = only
    ? `Waiting on ${only.destination.kind === "psychiatric_ward" ? "a ward" : sentPlaceName(only)}.`
    : `Waiting on ${open.length} places.`;
  const declined = referral.addressings.filter((addressing) => addressing.state === "declined").length;
  if (open.length === 0) return { text: "Waiting for an answer.", tone: "waiting" };
  return declined > 0
    ? { text: `Declined by ${declined}. ${waiting}`, tone: "declined" }
    : { text: waiting, tone: "waiting" };
}

export type SentFilter = "all" | "waiting" | "answered";

/** Waiting means an answer is still to come. Answered means it has an outcome, dated in the Answer
 *  column. A withdrawn referral shows under All only. */
export function sentMatches(referral: CommunitySentReferral, filter: SentFilter): boolean {
  if (filter === "all") return true;
  if (referral.withdrawn) return false;
  return (filter === "waiting") === (referral.outcome.kind === "waiting");
}

/** Older community referrals that record no sending team: counted, never guessed onto a team. */
export function unattributedSentLine(count: number): string {
  return count === 1
    ? "1 older community referral does not record which team sent it, so it is not listed here."
    : `${count} older community referrals do not record which team sent them, so they are not listed here.`;
}
