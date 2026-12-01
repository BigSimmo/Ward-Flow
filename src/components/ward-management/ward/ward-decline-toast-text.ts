import { WAITLIST_INSTEAD_OF_DECLINE_REASONS } from "@/components/ward-management/ward-legal-clock";

/**
 * "No suitable bed" and "Bed pulled for earlier referral" put the referral on this ward's waitlist
 * in the engine, so the toast says so rather than "declined".
 *
 * Its own file (phone size, 13 Nov 2026): the Ward screen reads only this line, and importing it from
 * `ward-answer-feedback.tsx` pulled that file and the answer view's stylesheet map onto the Ward
 * page's first load (about 9 KB before compression).
 */
/** Whether a ward's decline reason waitlists the referral rather than declining it. */
export function declineReasonWaitlists(reason: string | undefined): boolean {
  return Boolean(reason && (WAITLIST_INSTEAD_OF_DECLINE_REASONS as readonly string[]).includes(reason));
}

/** D-271 (2): the reason list says which reasons waitlist, under the reason itself. */
export const DECLINE_REASON_WAITLIST_HINT = "Adds to this ward's waiting list";

export function declineToastText(reason: string | undefined, who?: string) {
  const waitlisted = declineReasonWaitlists(reason);
  // 16 Nov walk: the toast names the person, as Accept's does ("Accepted … in principle.").
  if (who) return waitlisted ? `Referral for ${who} waitlisted for this ward.` : `Referral declined for ${who}.`;
  return waitlisted ? "Referral waitlisted for this ward." : "Referral declined.";
}
