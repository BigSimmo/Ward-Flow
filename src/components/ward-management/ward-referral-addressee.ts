import { communityTeamSlug } from "@/components/ward-management/community/community-derivations";
import type { Addressee, Notice, Referral } from "@/components/ward-management/ward-model";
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

const SENDER_ACCEPTANCE_WITHDRAWN = "The acceptance of this referral was withdrawn. It is waiting for an answer again.";
const SENDER_ONE_DECLINED = "One of the places asked declined this referral.";

/**
 * What a community team that sent a referral is told of its answer: the answer alone, with no ward
 * name and no decline reason (Josh, 26 December 2026, question 26, D-499). Every other referrer keeps
 * the full sentence.
 */
export function referrerAnswerSentence(
  referrer: Addressee,
  referral: Referral,
  answer: "accepted" | "declined" | "acceptance withdrawn",
  full: string,
): string {
  if (referrer.role !== "community") return full;
  if (answer === "acceptance withdrawn") return SENDER_ACCEPTANCE_WITHDRAWN;
  if (answer === "declined" && referral.destinations.length > 1) return SENDER_ONE_DECLINED;
  return `This referral was ${answer}.`;
}

/**
 * The same rule for a sentence already stored, which may name a ward or give a reason (D-657 item 3).
 * A kind that carries neither, such as a late arrival, keeps its words.
 */
export function communitySenderSentence(kind: Notice["kind"], stored: string): string {
  switch (kind) {
    case "bed_pull_released":
      return "The bed for this referral was released. It is waiting for a bed again.";
    case "acceptance_withdrawn_referrer":
      return SENDER_ACCEPTANCE_WITHDRAWN;
    case "accepted_in_principle":
    case "referral_accepted_referrer":
      return "This referral was accepted.";
    case "referral_declined":
      return stored === SENDER_ONE_DECLINED ? stored : "This referral was declined.";
    case "referral_waitlisted":
      return "A place asked has no bed yet. This referral is still open.";
    default:
      return stored;
  }
}
