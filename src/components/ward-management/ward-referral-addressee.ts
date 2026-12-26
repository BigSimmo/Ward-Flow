import { communityTeamSlug } from "@/components/ward-management/community/community-derivations";
import type { Addressee, Referral } from "@/components/ward-management/ward-model";
import { siteByCode } from "@/components/ward-management/ward-sites";

/**
 * Who referred this front-door request, resolved to a role at a place, or `undefined`:
 * `ed_medical` to its origin site's ED (`RECEIVE_REFERRAL` guarantees one), and `community` to the
 * team recorded as sending it (REG-48). FD-23 (addendum §1.3) requires a decline to reach the
 * referrer's own team and no other, so a source that names no team stays unresolved.
 */
export function referralReferrer(referral: Referral): Addressee | undefined {
  if (referral.source === "community" && referral.sendingTeamName !== undefined)
    return { role: "community", placeId: communityTeamSlug(referral.sendingTeamName) };
  if (referral.source !== "ed_medical") return undefined;
  const edId = siteByCode(referral.originSiteCode)?.emergencyDepartment?.id;
  return edId === undefined ? undefined : { role: "ed", placeId: edId };
}
