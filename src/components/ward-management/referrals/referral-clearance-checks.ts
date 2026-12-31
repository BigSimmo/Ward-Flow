/**
 * The medical clearance checklist words on their own, so the referral board's panels can label the
 * checks without loading the whole referral submission validator (#1467).
 */
/**
 * Medical clearance, item by item (ward referrals). Each item is answered or left unrecorded.
 * Q28n (clinical sitting 26 Dec 2026): Josh accepted these six as the agreed list. No item is a
 * ground for refusal.
 */
export const CLEARANCE_CHECKS = [
  "examination",
  "bloods",
  "ecg",
  "drugScreen",
  "breathAlcohol",
  "observations",
] as const;
export type ClearanceCheck = (typeof CLEARANCE_CHECKS)[number];
export const CLEARANCE_CHECK_LABELS: Record<ClearanceCheck, string> = {
  examination: "Physical examination",
  bloods: "Bloods",
  ecg: "ECG",
  drugScreen: "Urine drug screen",
  breathAlcohol: "Breath alcohol",
  observations: "Observations stable",
};
export const CLEARANCE_STATUSES = ["done", "to_follow", "not_done"] as const;
export type ClearanceStatus = (typeof CLEARANCE_STATUSES)[number];
export const CLEARANCE_STATUS_LABELS: Record<ClearanceStatus, string> = {
  done: "Done",
  to_follow: "To follow",
  not_done: "Not done",
};
export type ClearanceChecklist = Partial<Record<ClearanceCheck, ClearanceStatus>>;

/**
 * R2-13-09 (clinical sitting 26 Dec 2026, Q1): the items recorded as still owed, "ECG to follow, bloods
 * not done", for every page that shows medical clearance. An item nobody answered is left out.
 */
export function clearanceOutstandingWords(checklist: ClearanceChecklist | undefined): string | undefined {
  if (!checklist) return undefined;
  const items = CLEARANCE_CHECKS.flatMap((check) => {
    const status = checklist[check];
    return status && status !== "done"
      ? [`${CLEARANCE_CHECK_LABELS[check]} ${CLEARANCE_STATUS_LABELS[status].toLowerCase()}`]
      : [];
  });
  return items.length > 0 ? items.join(", ") : undefined;
}
