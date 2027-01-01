import { encodeRecordAddress } from "./shell/ward-record-address";

/** A2-5: the Referrals board with this referral open (`ReferralBoard` reads `?referral=`). */
export function referralBoardHref(referralId: string): string {
  return `/bedchart/referrals?${new URLSearchParams({ referral: encodeRecordAddress(referralId) }).toString()}`;
}
