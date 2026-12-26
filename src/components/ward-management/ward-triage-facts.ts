/**
 * A signed triage's risk and legal status in words, each with its source and day (clinical sitting
 * 26 Dec 2026, Q2 and Q3). Same rules as `ward-recorded-facts.ts`; its own file so a screen that reads
 * no triage does not load the triage lists.
 */
import { FACT_NOT_RECORDED, type RecordedFact } from "@/components/ward-management/ward-recorded-facts";
import { LEGAL, triagesFor } from "@/components/ward-management/triage/triage-legal-and-latest";
import type { TriageSignedRecord } from "@/components/ward-management/triage/triage-record";
import { FACTOR_NAME } from "@/components/ward-management/triage/triage-risk-areas";

/** The risks a signed triage marked present, by name; past ones are said to be past. */
export function triageRiskWords(record: Pick<TriageSignedRecord, "riskFlags">): string {
  const names = (part: string) =>
    record.riskFlags.filter((key) => key.includes(part)).map((key) => FACTOR_NAME[key] ?? key);
  const current = names(".now.");
  const past = names(".bg.");
  return (
    [current.join(", "), past.length ? `Past: ${past.join(", ")}` : ""].filter(Boolean).join(". ") ||
    "No risk flags marked present"
  );
}

const TRIAGE_LEGAL_NAME: Readonly<Record<string, string>> = Object.fromEntries(LEGAL);

/** The legal status chosen on a signed triage. "Not yet recorded" is the form's own answer. */
export function triageLegalWords(record: Pick<TriageSignedRecord, "legal">): string {
  return TRIAGE_LEGAL_NAME[record.legal] ?? FACT_NOT_RECORDED;
}

export function triageFacts(record: TriageSignedRecord): { risk: RecordedFact; legal: RecordedFact } {
  return {
    risk: {
      source: "triage",
      words: triageRiskWords(record),
      at: record.at,
      present: record.riskFlags.length > 0,
    },
    legal: {
      source: "triage",
      words: triageLegalWords(record),
      at: record.at,
      present: record.legal !== "nyr" && TRIAGE_LEGAL_NAME[record.legal] !== undefined,
    },
  };
}

/** The last signed triage's risk and legal status, or undefined when none is on record. */
export function lastTriageFacts(
  triages: readonly TriageSignedRecord[] | undefined,
  patientId: string | undefined,
): ReturnType<typeof triageFacts> | undefined {
  const latest = triagesFor(triages, patientId)[0];
  return latest ? triageFacts(latest) : undefined;
}
