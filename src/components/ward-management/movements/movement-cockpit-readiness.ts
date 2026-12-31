import { RECORDED_END_TIME_PASSED } from "@/components/ward-management/ward-legal-end-time";
import { type DueSoonThresholds, type Instant } from "@/components/ward-management/ward-clock";
import { currentLegalPosition, currentLegalStanding } from "@/components/ward-management/ward-legal-form-progression";
import type { LegalForm } from "@/components/ward-management/ward-model";

/*
 * The cockpit's readiness and transport sentences, moved out of `movement-workspace-cockpit.tsx`
 * (H-0283, 27 Oct 2026) unchanged.
 */

export function formReadinessState(
  legalForm: LegalForm | undefined,
  now: Instant,
  thresholds: DueSoonThresholds,
): string {
  if (!legalForm) return "Not ready — no legal form recorded.";
  // Audit H4 (14 Nov 2026): the one current legal position. A form a person recorded as ended is
  // never read as live, and its old typed end never as a passed deadline.
  if (currentLegalPosition({ legalForm }).ended) return "Recorded as ended.";
  const standing = currentLegalStanding({ legalForm }, now, thresholds);
  if (standing === "none") return "Recorded. No end time.";
  if (standing === "passed") return RECORDED_END_TIME_PASSED;
  if (standing === "urgent" || standing === "soon") return "Recorded. End time close.";
  return "Recorded. End time ahead.";
}
