import type { DueSoonThresholds, Instant } from "@/components/ward-management/ward-clock";
import {
  formEndsWithinWords,
  legalEndMarks,
  RECORDED_END_TIME_PASSED_SHORT,
} from "@/components/ward-management/ward-legal-end-time";
import type { Movement } from "@/components/ward-management/ward-model";

/**
 * Clinical sitting 26 Dec 2026, Q9 and Q10: Handover warns before a typed form end, amber within 3
 * hours and red within 1 hour or once past, naming the form. The earliest end leads. Never a count
 * down (D-93).
 */
export function handoverFormEnd(
  row: { movement?: Movement },
  now: Instant,
  thresholds: DueSoonThresholds | undefined,
): { text: string; tone: "danger" | "warning" } | undefined {
  if (!row.movement || !thresholds) return undefined;
  const mark = legalEndMarks(row.movement, now, thresholds).sort((a, b) => a.dueAt - b.dueAt)[0];
  if (!mark) return undefined;
  const words =
    mark.standing === "passed" ? RECORDED_END_TIME_PASSED_SHORT : formEndsWithinWords(mark.standing, thresholds);
  return {
    // The form on file is named beside its own time already; a replaced one is named here.
    text: mark.earlierIndex === undefined ? words : `${mark.formWords}: ${words.toLowerCase()}`,
    tone: mark.standing === "soon" ? "warning" : "danger",
  };
}
