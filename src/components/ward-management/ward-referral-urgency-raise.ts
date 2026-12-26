import { communityTeamSlug } from "@/components/ward-management/community/community-derivations";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-events";
import type { Referral } from "@/components/ward-management/ward-model";
import {
  URGENCY_CHANGE_REASONS,
  URGENCY_REASON_NOT_GIVEN,
  type UrgencyChangeReason,
} from "@/components/ward-management/ward-change-reasons";
import type { ReferralUrgencyRaise } from "@/components/ward-management/ward-referral-urgency-record";
import { isAwaitingAnswer } from "@/components/ward-management/ward-referrals";

/**
 * FE-19 (clinical sitting 26 Dec 2026): the sending team raises the urgency of its own request while
 * it still waits. `CHANGE_URGENCY` needs a journey, which starts only once a ward accepts, so a
 * waiting request had no way to be made more urgent (D-80 item 4 grants it with no such limit).
 * Raising only: it never lowers a level, never re-sorts by itself (D-71) and keeps the first level.
 */
export type RaiseReferralUrgencyEvent = {
  type: "RAISE_REFERRAL_URGENCY";
  role: WardFlowRole;
  now: Instant;
  referralId: string;
  urgency: 1 | 2 | 3;
  /** Recorded as `not_given` when absent, as for `CHANGE_URGENCY` (finding 15). */
  reason?: UrgencyChangeReason;
  /** The sending team, by name or page id. */
  actingPlaceId?: string;
};

/** The more urgent levels this waiting referral can be raised to, most urgent first. */
export function urgencyRaiseOptions(urgency: 1 | 2 | 3): readonly (1 | 2 | 3)[] {
  return ([1, 2, 3] as const).filter((level) => level < urgency);
}

/** The raised referral, or why it is refused. */
export function raisedReferral(
  referral: Referral,
  event: Omit<RaiseReferralUrgencyEvent, "type">,
): { referral: Referral } | { refusal: string } {
  if (event.role === "community") {
    const team = referral.sendingTeamName;
    const sent = referral.source === "community" && team !== undefined;
    const acting = event.actingPlaceId;
    if (!sent || (acting !== undefined && acting !== team && acting !== communityTeamSlug(team))) {
      return { refusal: "Only the team that sent this referral may raise its urgency." };
    }
  }
  if (referral.destinations.some((arm) => arm.destination.kind !== "community_team" && arm.state === "accepted")) {
    return { refusal: "This request has been accepted. Change the urgency on the accepted request." };
  }
  if (!referral.destinations.some((arm) => isAwaitingAnswer(arm))) {
    return { refusal: "This request is not waiting for an answer." };
  }
  if (!urgencyRaiseOptions(referral.urgency).includes(event.urgency)) {
    return { refusal: "Choose a more urgent level than the one recorded." };
  }
  if (event.reason !== undefined && !URGENCY_CHANGE_REASONS.includes(event.reason)) {
    return { refusal: "Choose a reason from the list." };
  }
  const raise: ReferralUrgencyRaise = {
    at: event.now,
    from: referral.urgency,
    to: event.urgency,
    by: event.role,
    reason: event.reason ?? URGENCY_REASON_NOT_GIVEN,
  };
  return {
    referral: { ...referral, urgency: event.urgency, urgencyRaises: [...(referral.urgencyRaises ?? []), raise] },
  };
}
