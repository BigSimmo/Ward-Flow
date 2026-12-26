import { readLastReferrerContact } from "./referral-draft-store";
import { referralContactSendError, type ReferralContact } from "./referral-submission";
import { cleanReferralContact } from "./referral-text-clean";

/** True when the sender's details are complete and the same as on the last referral sent from this tab. */
export function referrerUnchangedSinceLastSend(contact: ReferralContact): boolean {
  const lastSent = readLastReferrerContact<ReferralContact>();
  if (lastSent === null) return false;
  const current = cleanReferralContact(contact);
  const before = cleanReferralContact(lastSent);
  const unchanged = (["name", "role", "phone", "email", "location"] as const).every(
    (key) => (current[key] ?? "") === (before[key] ?? ""),
  );
  return unchanged && referralContactSendError(current) === null;
}
