/**
 * Fixed reason lists from the clinical sitting (Josh, 26 Dec 2026). Chosen from a list, never typed.
 * The sitting set where a reason is needed; these words are drafts he signs off with the held change.
 */

/** Q11: why a recorded legal, seclusion or incident entry is being corrected. */
export const ENTRY_CORRECTION_REASONS = [
  "Typing mistake",
  "Checked against the paper form",
  "Wrong option chosen",
  "Correct details came later",
] as const;
export type EntryCorrectionReason = (typeof ENTRY_CORRECTION_REASONS)[number];

/** Q12: why an event is being entered more than 24 hours after it happened. */
export const LATE_ENTRY_REASONS = ["Computer outage", "Paper form arrived later", "Missed at the time"] as const;
export type LateEntryReason = (typeof LATE_ENTRY_REASONS)[number];

/** Q27a: why a bed is pulled while the ED has recorded "Not medically cleared". */
export const NOT_CLEARED_PULL_REASONS = [
  "ED says the person is now cleared",
  "ED expects clearance before transfer",
  "Senior doctors at both sites agreed",
] as const;
export type NotClearedPullReason = (typeof NOT_CLEARED_PULL_REASONS)[number];

/** Q27b: why a referral goes to a ward for the other sex. The ward's own acceptance rule is unchanged. */
export const OTHER_SEX_WARD_REASONS = [
  "The ward agreed to consider it",
  "Placement decision made with the person",
  "Recorded sex is being corrected",
] as const;
export type OtherSexWardReason = (typeof OTHER_SEX_WARD_REASONS)[number];

/** Q27e and Q27g: the person has gone, so the record must accept it although starting the step now stops. */
export const ALREADY_LEFT_REASONS = ["Already left before this was recorded", "Paper seen, not yet entered"] as const;
export type AlreadyLeftReason = (typeof ALREADY_LEFT_REASONS)[number];

/** P6 (D-313 item 1): why a ward off the authorised register is asked for an involuntary person. */
export const UNAUTHORISED_WARD_REASONS = [
  "The ward agreed to consider it",
  "Legal status is being reviewed",
  "Authorisation is being checked with the hospital",
] as const;
export type UnauthorisedWardReason = (typeof UNAUTHORISED_WARD_REASONS)[number];

/** R2-39-03 (26 Dec 2026): why someone is in a bed out of area. */
export const OUT_OF_AREA_REASONS = [
  "No local bed",
  "Needed a specialist unit",
  "Person or family chose it",
  "Not recorded",
] as const;
export type OutOfAreaReason = (typeof OUT_OF_AREA_REASONS)[number];
