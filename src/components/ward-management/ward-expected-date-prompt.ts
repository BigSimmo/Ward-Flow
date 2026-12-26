import type { Admission } from "@/components/ward-management/ward-admissions";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import type { Instant } from "@/components/ward-management/ward-clock";

/*
 * The no-date prompt on its own: every page's bell reads it, and the rest of `ward-stranded.ts` (the
 * delayed discharge rules) is only read by the ward and discharge screens (phone size limits).
 */

/**
 * D-339 item 4 (Josh, 1 Dec 2026): a stay with no expected discharge date is prompted once it is
 * this many hours old. A prompt only: nothing is blocked. Instants are minutes.
 */
export const NO_EXPECTED_DATE_PROMPT_HOURS = CLINICAL_VALUES.noExpectedDatePrompt.value;

/**
 * True when this admission is an occupied stay at least `NO_EXPECTED_DATE_PROMPT_HOURS` old with no
 * expected discharge date. The ward board, Home, the bed meeting agenda and the TV "No date set"
 * list all read this one rule.
 */
export function needsExpectedDatePrompt(admission: Admission, now: Instant): boolean {
  if (admission.state !== "occupied") return false;
  const expected = admission.expectedDischargeAt;
  if (expected !== null && expected !== undefined && Number.isFinite(expected)) return false;
  const arrivedAt = admission.arrivedAt;
  if (arrivedAt === null || !Number.isFinite(arrivedAt) || !Number.isFinite(now)) return false;
  return now - arrivedAt >= NO_EXPECTED_DATE_PROMPT_HOURS * 60;
}
