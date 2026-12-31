import { WAITLIST_INSTEAD_OF_DECLINE_REASONS } from "@/components/ward-management/ward-legal-clock";

/**
 * "No suitable bed" and "Bed pulled for earlier referral" keep the request open rather than declining
 * it, usually with a place on this ward's wait list, so the toast says "no bed yet", never "declined".
 *
 * R2-7-14 (Josh, 26 Dec 2026): the words are the same with or without a wait list place, so they never
 * tell this ward that other wards already have the person waiting.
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
export const DECLINE_REASON_WAITLIST_HINT = "May add to this ward's waiting list";

export function declineToastText(reason: string | undefined, who?: string) {
  const waitlisted = declineReasonWaitlists(reason);
  // 16 Nov walk: the toast names the person, as Accept's does ("Accepted … in principle.").
  if (who) return waitlisted ? `No bed yet recorded for ${who}.` : `Referral declined for ${who}.`;
  return waitlisted ? "No bed yet recorded." : "Referral declined.";
}
