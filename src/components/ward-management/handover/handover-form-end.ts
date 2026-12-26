import type { Instant } from "@/components/ward-management/ward-clock";
import { NO_END_TIME_RECORDED } from "@/components/ward-management/ward-legal-form-progression";
import { typedTimePhrase } from "@/components/ward-management/ward-legal-time-as-typed";

import type { HandoverRow } from "./handover-model";

/**
 * MR-15 (clinical sitting, 26 Dec 2026): the form and its typed end for a narrow Handover row, as the
 * wide board shows them: "Form 1A ends 3:42 pm", "Form 1A ended", or that no end time was recorded.
 */
export function handoverFormEndWords(
  row: Pick<HandoverRow, "formCode" | "formDueAt" | "formEnded">,
  now: Instant,
  dayZero?: Date,
): string | undefined {
  if (!row.formCode) return undefined;
  const form = `Form ${row.formCode}`;
  if (row.formEnded) return `${form} ended`;
  if (row.formDueAt === undefined) return `${form}, ${NO_END_TIME_RECORDED.toLowerCase()}`;
  return `${form} ${typedTimePhrase(row.formDueAt, now, dayZero)}`;
}

/** The narrow row's second line: UMRN, tier, status, then the form and its typed end. */
export function handoverRowSub(row: HandoverRow, status: string, now: Instant, dayZero?: Date): string {
  return [row.umrn, `T${row.tier}`, status, handoverFormEndWords(row, now, dayZero)].filter(Boolean).join(" · ");
}
