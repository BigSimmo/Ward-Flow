import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import type { Referral } from "@/components/ward-management/ward-model";
import {
  OVERDUE_AFTER_ANY_TIER_MINUTES,
  OVERDUE_AFTER_MINUTES_BY_TIER,
  WARD_ANSWER_TARGET_MINUTES,
} from "@/components/ward-management/ward-operational-defaults";
import { referralClocks, referralNeedsDecision } from "@/components/ward-management/ward-referrals";
import { durMinutes } from "@/components/wf";
import {
  asksOnlyCommunity,
  referralNoReplyWaits,
  type NoReplyRules,
} from "@/components/ward-management/ward-referral-no-reply";
import type { SenderReferralPresentation } from "@/components/ward-management/ward-partial-view-presenters";

export { asksOnlyCommunity };

/**
 * What a referral's due time is read against: the reply limit, each team's hours, the board's day zero
 * and, on a sending desk, the outcome it is told about a referral whose answers its copy leaves out.
 */
export type ReplyRules = NoReplyRules & {
  dayZero?: Date;
  senderFor?: (referral: Referral) => SenderReferralPresentation;
};

/**
 * D-567: the sending desk has been told this referral was answered, withdrawn or closed, or cannot be
 * told now (null), where the screens say "Progress unavailable" and never claim it is late.
 */
function settledForSender(referral: Referral, rules: ReplyRules): boolean {
  const sent = rules.senderFor?.(referral);
  return (
    sent === null || (sent !== undefined && (sent.state !== "queued" || sent.withdrawn || sent.decidedAt !== null))
  );
}

/** Unanswered for 72 hours (D-338), never one the sending desk knows was settled. */
export function needsDecision(referral: Referral, now: Instant, rules: ReplyRules): boolean {
  return referralNeedsDecision(referral, now) && !settledForSender(referral, rules);
}

export type ReferralDue = {
  /** Read against the community reply limit, not a tier limit. */
  community: boolean;
  limitMinutes: number;
  /**
   * Minutes counted against the limit: a community team's open hours only, once they are entered.
   * Left out on a sending desk that is not told how many of its team's open hours have passed.
   */
  countedMinutes: number | undefined;
  /** Left out when no answer is owed, or when the team, and so its hours, is not on this desk's copy. */
  dueAt: Instant | undefined;
  /** The community team is closed now, so its time is not running. */
  teamClosed: boolean;
  /** Only the team's open hours are counted. */
  openHoursOnly: boolean;
  overdue: boolean;
  /** How far past the limit, counted the same way and left out the same way. Zero while inside it. */
  overdueMinutes: number | undefined;
};

/**
 * When a referral's answer is due. Wards and emergency departments: the tier's own window, or the
 * any-tier one if that is shorter. Community only (D-566): the reply limit in Settings, by the same
 * count as the "No reply from" line, so the two can never disagree. Josh's defaults, not legal limits.
 */
export function referralDue(referral: Referral, now: Instant, rules: ReplyRules): ReferralDue {
  const due = openReferralDue(referral, now, rules);
  return settledForSender(referral, rules) ? { ...due, dueAt: undefined, overdue: false, overdueMinutes: 0 } : due;
}

function openReferralDue(referral: Referral, now: Instant, rules: ReplyRules): ReferralDue {
  const clocks = referralClocks(referral, now);
  const reply = rules.senderFor?.(referral)?.communityReply;
  if (reply || asksOnlyCommunity(referral)) {
    // The sending ward's copy (see `asksOnlyCommunity`): the wait is the referral's own. Once any team's
    // hours are entered this desk cannot tell whether they apply, so it reads the due time it is sent
    // (D-567), and gives no due time, never a wrong one, where none was.
    if (referral.destinations.length === 0) {
      const limitMinutes = rules.referralDecisionTargetMinutes;
      const plain = Object.keys(rules.communityTeamHours ?? {}).length === 0;
      const dueAt = reply ? reply.dueAt : plain ? referral.raisedAt + limitMinutes : undefined;
      const openHoursOnly = reply?.openHoursOnly === true;
      const lateFrom = reply ? reply.lateFrom : dueAt;
      const overdue = typeof lateFrom === "number" && clocks.sinceReferralRunning && now > lateFrom;
      return {
        community: true,
        limitMinutes,
        countedMinutes: dueAt === undefined || openHoursOnly ? undefined : Math.max(0, now - dueAt + limitMinutes),
        dueAt,
        // The same words as the coordinator's while the limit has run out on a closed team.
        teamClosed: dueAt !== undefined && dueAt !== lateFrom,
        openHoursOnly,
        overdue,
        overdueMinutes: !overdue ? 0 : openHoursOnly ? undefined : now - dueAt!,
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
  const due = referral && referralDue(referral, now, rules);
  const dueAt =
    (due?.community ? due.dueAt : undefined) ??
    (tier === undefined ? undefined : from + OVERDUE_AFTER_MINUTES_BY_TIER[tier]);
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
  return due.overdue || (due.community && needsDecision(referral, now, rules));
}

/** The service default limit, for a caller with no board open. */
export const DEFAULT_REPLY_RULES: ReplyRules = { referralDecisionTargetMinutes: WARD_ANSWER_TARGET_MINUTES };
