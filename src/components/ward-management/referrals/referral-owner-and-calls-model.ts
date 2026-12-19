import { CHROME_ROLE_LABELS } from "@/components/ward-management/ward-chrome-role";
import { type Instant } from "@/components/ward-management/ward-clock";
import type { Referral, ReferralContactEntry, ReferralOwnerEntry } from "@/components/ward-management/ward-model";
import { referralState } from "@/components/ward-management/ward-referrals";

import type { ReferralOwnerDesk } from "./referral-owner-and-calls";
import { minutesAgoLabel } from "@/components/ward-management/ward-referral-contact";

// The call words live at the ward root (`ward-referral-contact.ts`); re-exported for this file's readers.
export { minutesAgoLabel };
export { referralContactTargetLabel } from "@/components/ward-management/ward-referral-contact";

/** Read-only selectors over a referral's owner history and call log (`referral-owner-and-calls.ts`). */

export function referralOwnerLabel(owner: ReferralOwnerDesk): string {
  return CHROME_ROLE_LABELS[owner];
}

/** The desk that has the referral now, or `undefined` when nobody has been assigned. */
export function currentReferralOwner(referral: Pick<Referral, "ownerHistory">): ReferralOwnerEntry | undefined {
  return referral.ownerHistory?.at(-1);
}

/** The latest call logged on the referral, or `undefined` when none has been. */
export function lastReferralContact(referral: Pick<Referral, "contactLog">): ReferralContactEntry | undefined {
  return referral.contactLog?.at(-1);
}

/**
 * Why a referral can no longer be assigned or have calls logged, or `undefined` while it is still
 * being worked: once a destination accepted, or once the referrer took every copy back.
 */
export function referralClosedForFollowUp(referral: Referral): string | undefined {
  if (referralState(referral) === "accepted") return "This referral has been accepted.";
  if (referral.destinations.length > 0 && referral.destinations.every((arm) => arm.withdrawnAt !== undefined))
    return "The referrer has withdrawn this referral.";
  return undefined;
}

/**
 * The queue row's short line: "Owner Bed coordinator · last call 40m ago", either half alone,
 * or `undefined` when the referral has neither.
 */
export function referralFollowUpLine(referral: Referral, now: Instant): string | undefined {
  const owner = currentReferralOwner(referral);
  const call = lastReferralContact(referral);
  const parts = [
    owner ? `Owner ${referralOwnerLabel(owner.owner)}` : undefined,
    call ? `last call ${minutesAgoLabel(call.at, now)}` : undefined,
  ].filter((part): part is string => part !== undefined);
  if (parts.length === 0) return undefined;
  const line = parts.join(" · ");
  return `${line.charAt(0).toUpperCase()}${line.slice(1)}`;
}
