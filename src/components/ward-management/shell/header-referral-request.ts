import { decodeRecordAddress } from "./ward-record-address";
import type { ReferralSheetCategory, ReferralSheetRequest } from "../referrals/referral-sheet-link";

/** The person whose page, or triage, is open at `pathname`. Nobody anywhere else. */
export function personIdOnPage(pathname: string): string | undefined {
  const segment = /^\/bedchart\/people\/([^/?#]+)(?:\/triage)?\/?$/u.exec(pathname)?.[1];
  const id = segment === undefined ? null : decodeRecordAddress(segment);
  return id?.startsWith("PT-") ? id : undefined;
}

/**
 * REG-125: what the header's New referral asks for. On a person's page or triage it carries that
 * person, so nobody has to find them again; the slide-out still checks them against the record.
 */
export function headerReferralRequest(category: ReferralSheetCategory): ReferralSheetRequest {
  const personId = personIdOnPage(window.location.pathname);
  return personId === undefined ? { category } : { category, personId };
}
