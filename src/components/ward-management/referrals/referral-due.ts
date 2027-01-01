import type { Instant } from "@/components/ward-management/ward-clock";
import type { Referral } from "@/components/ward-management/ward-model";
import {
  OVERDUE_AFTER_ANY_TIER_MINUTES,
  OVERDUE_AFTER_MINUTES_BY_TIER,
  WARD_ANSWER_TARGET_MINUTES,
} from "@/components/ward-management/ward-operational-defaults";
import { referralClocks } from "@/components/ward-management/ward-referrals";
import { referralNoReplyWaits, type NoReplyRules } from "./referral-no-reply";

/** What a referral's due time is read against: the reply limit, each team's hours, and the board's day zero. */
export type ReplyRules = NoReplyRules & { dayZero?: Date };

/**
 * D-566: a referral that asks only community teams. Its tier says how soon first contact is wanted
 * (D-122), not how fast the team must answer, so the ward tier limits never apply to it. One that
 * also asks a ward or an emergency department keeps its tier limit.
 */
export function asksOnlyCommunity(referral: Pick<Referral, "destinations">): boolean {
  const asked = referral.destinations.filter((arm) => arm.withdrawnAt === undefined);
  return asked.length > 0 && asked.every((arm) => arm.destination.kind === "community_team");
}

export type ReferralDue = {
  /** Read against the community reply limit, not a tier limit. */
  community: boolean;
  limitMinutes: number;
  /** Minutes counted against the limit: a community team's open hours only, once they are entered. */
  countedMinutes: number;
  dueAt: Instant;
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
    const waits = referralNoReplyWaits(referral, now, rules, [], rules.dayZero);
    const first = waits.length > 0 ? waits.reduce((a, b) => (b.dueAt < a.dueAt ? b : a)) : undefined;
    const limitMinutes = rules.referralDecisionTargetMinutes;
    const countedMinutes = first?.waitedMinutes ?? 0;
    const overdue = clocks.sinceReferralRunning && first?.pastLimit === true;
    return {
      community: true,
      limitMinutes,
      countedMinutes,
      dueAt: first?.dueAt ?? referral.raisedAt + limitMinutes,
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
    overdue,
    overdueMinutes: overdue ? clocks.sinceReferral - limitMinutes : 0,
  };
}

/** Overdue once the running referral clock passes its limit (`referralDue`). Home and the list share it. */
export function isReferralOverdue(referral: Referral, now: Instant, rules: ReplyRules): boolean {
  return referralDue(referral, now, rules).overdue;
}

/** The service default limit, for a caller with no board open. */
export const DEFAULT_REPLY_RULES: ReplyRules = { referralDecisionTargetMinutes: WARD_ANSWER_TARGET_MINUTES };
