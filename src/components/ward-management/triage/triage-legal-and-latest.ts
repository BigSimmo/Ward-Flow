import type { TriageSignedRecord } from "./triage-record";

/*
 * What a patient page reads from a signed triage, apart from the form's code lists
 * (`triage-record.ts`), so those lists stay off its first load (phone size limits).
 */

/**
 * Legal status in full words, as chosen on the form; nothing is computed or checked. A form number
 * or date is typed, so it is never on the record.
 */
export const LEGAL = [
  ["vol", "Voluntary"],
  // D-187 item 18 (TW-107): the approved status words (D-170 item 4, D-187 item 2), not tied to a form number.
  ["ref", "Referred for psychiatric examination"],
  ["det", "Detained"],
  ["cto", "Community treatment order"],
  ["ito", "Inpatient treatment order"],
  ["nyr", "Not yet recorded"],
] as const;

/** A person's signed triages, newest first. */
export function triagesFor(
  records: readonly TriageSignedRecord[] | undefined,
  patientId: string | undefined,
): TriageSignedRecord[] {
  if (!patientId) return [];
  return (records ?? []).filter((record) => record.patientId === patientId).sort((a, b) => b.at - a.at);
}
