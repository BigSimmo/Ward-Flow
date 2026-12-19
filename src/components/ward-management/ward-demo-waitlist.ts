import type { Instant } from "./ward-clock";
import type { Movement } from "./ward-model";

/**
 * WARD WAIT LIST AND PSYCHIATRY REVIEW DEMO (Josh, 9 Nov 2026): synthetic marks, so the ward's
 * Wait list and the ED "Awaiting review" stages show in the standard demo. Every figure here is
 * invented for the demonstration. Records missing from the seed, or no longer in the shape these
 * marks need, are left alone, so a changed fixture never breaks the seed.
 *
 * - WF-017 and WF-022, already asked of another adult ward, are each on Royal Perth Adult Secure's
 *   wait list. The live referral, the answer history and the wait-list mark are added, not a
 *   `declines` entry, so the seeded decline figures the statistics tests pin stay as they were.
 *   D-229 (stress test D1a-E-1): the live referral is added too, as the reducer's waitlist answer
 *   keeps it, so the ED board and person page show the wait list the ward shows.
 * - WF-010, already asked of Geraldton Adult Secure, is also asked of Royal Perth Adult Secure and
 *   nobody there has answered, so the Example ward desk has one waiting request to accept or decline
 *   (staff test, Josh 4 Dec 2026, D-347). Only `referredUnitIds` grows; no decline, wait-list mark or
 *   answer is added, so the seeded decline and wait-list figures stay as they were.
 * - At Peel ED, WF-020's registrar has seen the person and WF-319's review is asked for.
 */
const WAITLIST_UNIT_ID = "rph-adult-secure";
const WAITLIST_MOVEMENT_IDS = ["WF-017", "WF-022"] as const;
const WAITING_REQUEST_MOVEMENT_ID = "WF-010";
const REGISTRAR_SEEN_ID = "WF-020";
const REVIEW_ASKED_ID = "WF-319";
const INTERIM_PLAN_ID = "WF-020";

export function applyWaitlistDemoOverlay<T extends { movements: Movement[] }>(state: T, now: Instant): T {
  const movements = state.movements.map(withInterimPlanDemo(now)).map((movement): Movement => {
    if (movement.closure || movement.acceptedUnitId !== undefined) return movement;
    if (
      (WAITLIST_MOVEMENT_IDS as readonly string[]).includes(movement.id) &&
      movement.stage === "destination_review" &&
      movement.cohort === "Adult" &&
      movement.referredUnitIds.length > 0 &&
      !movement.referredUnitIds.includes(WAITLIST_UNIT_ID) &&
      !(movement.waitlistedUnitIds ?? []).includes(WAITLIST_UNIT_ID)
    ) {
      const at = Math.min(now - 30, movement.openedAt + 90);
      return {
        ...movement,
        referredUnitIds: [...movement.referredUnitIds, WAITLIST_UNIT_ID],
        waitlistedUnitIds: [...(movement.waitlistedUnitIds ?? []), WAITLIST_UNIT_ID],
        referralAnswerHistory: [
          ...(movement.referralAnswerHistory ?? []),
          { unitId: WAITLIST_UNIT_ID, at, answer: "waitlisted" },
        ],
      };
    }
    if (
      movement.id === WAITING_REQUEST_MOVEMENT_ID &&
      movement.stage === "destination_review" &&
      movement.cohort === "Adult" &&
      movement.referredUnitIds.length > 0 &&
      !movement.referredUnitIds.includes(WAITLIST_UNIT_ID)
    ) {
      return { ...movement, referredUnitIds: [...movement.referredUnitIds, WAITLIST_UNIT_ID] };
    }
    if (movement.examination || movement.psychReview) return movement;
    if (movement.id === REGISTRAR_SEEN_ID && movement.openedAt < now - 150)
      return { ...movement, psychReview: { requestedAt: now - 150, registrarSeenAt: now - 55 } };
    if (movement.id === REVIEW_ASKED_ID && movement.openedAt < now - 35)
      return { ...movement, psychReview: { requestedAt: now - 35 } };
    return movement;
  });
  return { ...state, movements };
}

/**
 * Item 127 mock-up: WF-020 (over 24 hours in ED) has an interim plan recorded at 9:40 by the Mental
 * health liaison nurse; WF-023, also over 24 hours, has none, so both states show.
 */
function withInterimPlanDemo(now: Instant) {
  return (movement: Movement): Movement => {
    if (movement.id !== INTERIM_PLAN_ID || movement.closure || movement.escalationCalls) return movement;
    if (movement.openedAt >= now - 24 * 60) return movement;
    return {
      ...movement,
      escalationCalls: [
        {
          step: 3,
          roleCalled: "state_bed_desk",
          outcome: "agreed_plan",
          planOwner: "mental_health_liaison_nurse",
          at: now - 62,
          by: "ed",
        },
      ],
    };
  };
}
