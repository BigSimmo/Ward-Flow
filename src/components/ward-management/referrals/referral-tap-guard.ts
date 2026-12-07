/**
 * A second tap this soon after a decision is the same double tap (audit CS3-08, STRESS-2). Kept in its
 * own module so the referral board does not load the lazy match panel's state hook, which keeps its
 * own copy (a journey-reviewed file); tests/ward-referral-tap-guard.test.ts keeps the two equal.
 */
export const ACCEPT_SECOND_TAP_GUARD_MS = 600;
