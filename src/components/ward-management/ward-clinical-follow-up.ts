/**
 * Item 120 (Josh, 14 Dec 2026 review): the result of a 7-day follow-up, picked in the community team's
 * Record contact sheet and kept, optional, on the contact record itself (`RECORD_CLINICAL_CONTACT`).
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

/** The newest recorded follow-up result for each UMRN, from the contact records this desk can see. */
export function latestFollowUps(
  contacts: readonly { at: number; followUp?: ClinicalFollowUp }[],
): Map<string, { result: ClinicalFollowUpResult; at: number }> {
  const out = new Map<string, { result: ClinicalFollowUpResult; at: number }>();
  for (const contact of contacts) {
    if (!contact.followUp) continue;
    const seen = out.get(contact.followUp.umrn);
    // Append-only: a later entry at the same instant is the newer one.
    if (!seen || contact.at >= seen.at)
      out.set(contact.followUp.umrn, { result: contact.followUp.result, at: contact.at });
  }
  return out;
}
