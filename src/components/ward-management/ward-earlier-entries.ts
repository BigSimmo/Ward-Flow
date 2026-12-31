// What a journey's entries said before they were corrected (clinical sitting 26 Dec 2026, Q11), in
// words for History. Reads the stored history only: nothing is worked out or guessed. Pure.
import { formatInstantWithDay, type Instant } from "./ward-clock";
import { legalFormReceiptCorrectionReasonLabels } from "./ward-change-reasons";
import { EXAMINER_LABEL, type Examined } from "./ward-examination-record";
import { examinationOutcomeInSentence } from "./ward-legal-forms";
import { typedClock } from "./ward-legal-time-as-typed";
import type { Movement } from "./ward-model";
import { genderLabel } from "./ward-model-vocabulary";
import type { EarlierEntry } from "./corrections/corrected-entry";

/** ". Examined by: Psychiatrist, 7:50 pm yesterday". Only what was recorded. */
export function examinedWords(examined: Examined | undefined, now: Instant): string {
  if (!examined) return "";
  const by = examined.by ? ` by: ${EXAMINER_LABEL[examined.by]}` : "";
  const at = examined.at === undefined ? "" : `, ${formatInstantWithDay(examined.at, now)}`;
  return by || at ? `. Examined${by}${at}` : "";
}

export function earlierExaminations(movement: Movement, now: Instant): EarlierEntry[] {
  return (movement.examinationCorrections ?? []).map(({ at, by, reason, previous }) => ({
    at,
    by,
    reason,
    text: `Psychiatric examination, ${examinationOutcomeInSentence(previous.outcome)}, ${formatInstantWithDay(previous.at, now)}${examinedWords(previous.examined, now)}`,
  }));
}

/** R2-14-1: each ED arrival time that a later one replaced, with when and by whom. */
export function earlierArrivals(movement: Movement, now: Instant): EarlierEntry[] {
  const history = movement.edArrivalHistory ?? [];
  return history.slice(1).flatMap((next, index) =>
    next.at === undefined || next.arrivedAt === history[index]!.arrivedAt
      ? []
      : [
          {
            at: next.at,
            by: next.by,
            text: `ED arrival time ${formatInstantWithDay(history[index]!.arrivedAt, now)}`,
          },
        ],
  );
}

/** A form's own times are shown as typed, with the day, never as an age or a countdown (D-93). */
export function earlierReceipts(movement: Movement, now: Instant, dayZero: Date): EarlierEntry[] {
  return (movement.legalFormReceiptCorrections ?? []).map(({ at, by, reason, receivedAt }) => ({
    at,
    by,
    text: `Form received ${typedClock(receivedAt, now, dayZero)}. ${legalFormReceiptCorrectionReasonLabels[reason]}`,
  }));
}

/** D-562 item 12: only the current gender answer, when it was last recorded; earlier answers are not shown. */
export function genderLines(movement: Movement): { at: Instant; text: string }[] {
  const latest = movement.genderChanges?.at(-1);
  return latest ? [{ at: latest.at, text: `Gender recorded as ${genderLabel(latest.to)}` }] : [];
}

/** Each end time a person typed from the paper, a correction folded into the entry it corrected. */
export function endTimeLines(
  movement: Movement,
  now: Instant,
  dayZero: Date,
): { at: Instant; text: string; earlier: EarlierEntry[] }[] {
  const lines: { at: Instant; dueAt: Instant; what: string; earlier: EarlierEntry[] }[] = [];
  const reasons = movement.legalFormExpiryCorrections ?? [];
  for (const entry of movement.legalFormExpiryHistory ?? []) {
    const last = lines.at(-1);
    if (entry.basis === "correction") {
      // The first correction of an end time whose own entry was never kept starts its own line.
      const previous = reasons.find((row) => row.at === entry.at && row.dueAt === entry.dueAt);
      const line = last ?? { at: entry.at, dueAt: entry.dueAt, what: "End time on the form", earlier: [] };
      const was = last?.dueAt ?? previous?.previousDueAt;
      if (!last) lines.push(line);
      if (was !== undefined)
        line.earlier.push({
          at: entry.at,
          by: entry.by as EarlierEntry["by"],
          reason: previous?.reason,
          text: `${line.what} ${typedClock(was, now, dayZero)}`,
        });
      line.dueAt = entry.dueAt;
      continue;
    }
    lines.push({
      at: entry.at,
      dueAt: entry.dueAt,
      what: entry.basis === "extension" ? "Extension to" : "End time on the form",
      earlier: [],
    });
  }
  return lines.map(({ at, dueAt, what, earlier }) => ({
    at,
    text: `${what} ${typedClock(dueAt, now, dayZero)}`,
    earlier,
  }));
}
