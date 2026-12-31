/**
 * Item 120 (Josh, 14 Dec 2026 review): the result of a 7-day follow-up, kept, optional, on
 * the community team's contact record (`RECORD_CLINICAL_CONTACT`). D-686 took away the Midland sample
 * page's picker; the live community team page records it (D-562 item 14, community-seven-day-follow-up.tsx).
 * One closed list and the person's UMRN; never a typed note. Nothing is pre-picked (D-71).
 */
export const CLINICAL_FOLLOW_UP_RESULTS = ["seen", "phone", "dna", "rebooked"] as const;
export type ClinicalFollowUpResult = (typeof CLINICAL_FOLLOW_UP_RESULTS)[number];

export const CLINICAL_FOLLOW_UP_WORDS: Record<ClinicalFollowUpResult, string> = {
  seen: "Seen",
  // Q25 (clinical sitting 26 Dec 2026): a phone call counts, as its own answer.
  phone: "Spoke by phone",
  dna: "Did not attend",
  rebooked: "Rebooked",
};

/** The synthetic UMRN shape (`UM` and six digits). Anything else is refused, so no typed text is kept. */
export const FOLLOW_UP_UMRN = /^UM\d{6}$/u;

export type ClinicalFollowUp = { umrn: string; result: ClinicalFollowUpResult };

export function isClinicalFollowUp(value: unknown): value is ClinicalFollowUp {
  if (typeof value !== "object" || value === null) return false;
  const { umrn, result } = value as Record<string, unknown>;
  return (
    typeof umrn === "string" &&
    FOLLOW_UP_UMRN.test(umrn) &&
    (CLINICAL_FOLLOW_UP_RESULTS as readonly unknown[]).includes(result) &&
    Object.keys(value).length === 2
  );
}
