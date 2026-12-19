/**
 * REFERRAL OWNER AND CALL LOG (fix plan item 4, Josh "yes to all", 21 Oct 2026).
 *
 * Who is chasing a front-door referral, and every call made about it: which ward, team or referrer
 * was rung, when, by which desk, and what they said. Both are closed lists, chosen and never typed,
 * so nothing here stops device saving (D-18). Owners and callers are DESKS, never people, the same
 * rule `decidedBy` and the action-list claims follow.
 *
 * This file holds only the closed lists and their types, importing nothing but the ward root's
 * `ward-referral-contact.ts`, so `ward-model.ts` can name them without pulling screen code into the
 * model's import graph. The selectors are in
 * `referral-owner-and-calls-model.ts`.
 *
 * Neither record answers the referral. A ward saying yes on the phone is a call outcome; the
 * ward's answer is still recorded on its own copy (`ACCEPT_REFERRAL` or `DECLINE_REFERRAL`), and
 * the decision clock keeps running until it is. No ward is suggested from either record (D-71).
 */

/** The desks a referral can be assigned to. The coordinator assigns to any; the others take it themselves. */
export const REFERRAL_OWNER_DESKS = ["coordinator", "ed", "community"] as const;
export type ReferralOwnerDesk = (typeof REFERRAL_OWNER_DESKS)[number];

// The call's closed lists and words live at the ward root (`ward-referral-contact.ts`), because the
// Tools call log and the coordinator's call sheet say them too. Re-exported here for this file's readers.
export {
  REFERRAL_CONTACT_OUTCOMES,
  REFERRAL_CONTACT_OUTCOME_IDS,
  REFERRAL_CONTACT_TARGET_KINDS,
  referralContactOutcomeLabel,
  type ReferralContactOutcome,
  type ReferralContactTarget,
} from "../ward-referral-contact";
