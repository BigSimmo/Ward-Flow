import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import type { Referral } from "@/components/ward-management/ward-model";
import {
  OVERDUE_AFTER_ANY_TIER_MINUTES,
  OVERDUE_AFTER_MINUTES_BY_TIER,
  WARD_ANSWER_TARGET_MINUTES,
} from "@/components/ward-management/ward-operational-defaults";
import { referralClocks, referralNeedsDecision } from "@/components/ward-management/ward-referrals";
import { durMinutes } from "@/components/wf";
import { referralNoReplyWaits, type NoReplyRules } from "@/components/ward-management/ward-referral-no-reply";

/** What a referral's due time is read against: the reply limit, each team's hours, and the board's day zero. */
export type ReplyRules = NoReplyRules & { dayZero?: Date };

/**
 * D-566: a referral that asks only community teams. Its tier says how soon first contact is wanted
 * (D-122), not how fast the team must answer, so the ward tier limits never apply to it. One that
 * also asks a ward or an emergency department keeps its tier limit.
 *
 * Read from the copy this desk holds. A sending ward's copy names no team it asked, so the follow-up
 * it typed on the community form says what the referral was. A community team's copy holds only its
 * own line, so the team reads its own reply limit and is never told that a ward was asked too.
 */
export function asksOnlyCommunity(referral: Pick<Referral, "destinations" | "intake">): boolean {
  const open = referral.destinations.filter((arm) => arm.withdrawnAt === undefined);
  const asked = open.length > 0 ? open : referral.destinations;
  if (asked.length === 0) return referral.intake?.needs?.kind === "community";
  return asked.every((arm) => arm.destination.kind === "community_team");
}

export type ReferralDue = {
  /** Read against the community reply limit, not a tier limit. */
  community: boolean;
  limitMinutes: number;
  /** Minutes counted against the limit: a community team's open hours only, once they are entered. */
  countedMinutes: number;
  /** Left out when no answer is owed, or when the team, and so its hours, is not on this desk's copy. */
  dueAt: Instant | undefined;
  /** The community team is closed now, so its time is not running. */
  teamClosed: boolean;
  /** Only the team's open hours are counted. */
  openHoursOnly: boolean;
  overdue: boolean;
  /** How far past the limit, counted the same way. Zero while inside it. */
  overdueMinutes: number;
};

/**
 * When a referral's answer is due. Wards and emergency departments: the tier's own window, or the
 * any-tier one if that is shorter. Community only (D-566): the reply limit in Settings, by the same
 * count as the "No reply from" line, so the two can never disagree. Josh's defaults, not legal limits.
 */
export function referralDue(referral: Referral, now: Instant, rules: ReplyRules): ReferralDue {
  const clocks = referralClocks(referral, now);
  if (asksOnlyCommunity(referral)) {
    // The sending ward's copy (see `asksOnlyCommunity`): the wait is the referral's own. Once any team's
    // hours are entered this desk cannot tell whether they apply, so it gives no due time, never a wrong one.
    if (referral.destinations.length === 0) {
      const limitMinutes = rules.referralDecisionTargetMinutes;
      const known = Object.keys(rules.communityTeamHours ?? {}).length === 0;
      const overdue = known && clocks.sinceReferralRunning && clocks.sinceReferral > limitMinutes;
      return {
        community: true,
        limitMinutes,
        countedMinutes: clocks.sinceReferral,
        dueAt: known ? referral.raisedAt + limitMinutes : undefined,
        teamClosed: false,
        openHoursOnly: false,
        overdue,
        overdueMinutes: overdue ? clocks.sinceReferral - limitMinutes : 0,
      };
    }
    const waits = referralNoReplyWaits(referral, now, rules, [], rules.dayZero);
    const first = waits.length > 0 ? waits.reduce((a, b) => (b.dueAt < a.dueAt ? b : a)) : undefined;
    const limitMinutes = rules.referralDecisionTargetMinutes;
    const countedMinutes = first?.waitedMinutes ?? 0;
    const overdue = clocks.sinceReferralRunning && first?.pastLimit === true;
    return {
      community: true,
      limitMinutes,
      countedMinutes,
      dueAt: first?.dueAt,
      teamClosed: first?.closedUntil !== undefined,
      openHoursOnly: first?.openHoursOnly === true,
      overdue,
      overdueMinutes: overdue ? countedMinutes - limitMinutes : 0,
    };
  }
  const limitMinutes = Math.min(OVERDUE_AFTER_MINUTES_BY_TIER[referral.urgency], OVERDUE_AFTER_ANY_TIER_MINUTES);
  const overdue = clocks.sinceReferralRunning && clocks.sinceReferral >= limitMinutes;
  return {
    community: false,
    limitMinutes,
    countedMinutes: clocks.sinceReferral,
    dueAt: referral.raisedAt + limitMinutes,
    teamClosed: false,
    openHoursOnly: false,
    overdue,
    overdueMinutes: overdue ? clocks.sinceReferral - limitMinutes : 0,
  };
}

/** When a referral just sent is due, for its receipt; nothing where no due time is known. */
export function sentDueText(
  referral: Referral | undefined,
  tier: Referral["urgency"] | undefined,
  from: Instant,
  now: Instant,
  rules: ReplyRules,
): string | undefined {
  const community = referral && asksOnlyCommunity(referral) ? referralDue(referral, now, rules).dueAt : undefined;
  const dueAt = community ?? (tier === undefined ? undefined : from + OVERDUE_AFTER_MINUTES_BY_TIER[tier]);
  return dueAt === undefined ? undefined : formatInstantWithDay(dueAt, now);
}

/** "due in 1 h", "due now", or "due when the team opens" for a closed team with no time left. */
export function dueWords({ dueAt, teamClosed }: Pick<ReferralDue, "dueAt" | "teamClosed">, now: Instant): string {
  if (dueAt === undefined) return "no due time";
  if (dueAt > now) return `due in ${durMinutes(dueAt - now)}`;
  return teamClosed ? "due when the team opens" : "due now";
}

/**
 * Overdue once the running referral clock passes its limit (`referralDue`). A community referral is
 * late at 72 hours too (D-338), even while its team is closed, as the list shows it.
 */
export function isReferralOverdue(referral: Referral, now: Instant, rules: ReplyRules): boolean {
  const due = referralDue(referral, now, rules);
  return due.overdue || (due.community && referralNeedsDecision(referral, now));
}

/** The service default limit, for a caller with no board open. */
export const DEFAULT_REPLY_RULES: ReplyRules = { referralDecisionTargetMinutes: WARD_ANSWER_TARGET_MINUTES };
