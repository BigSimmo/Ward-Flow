/**
 * RECORDED LEGAL STATUS AND RISK IN WORDS (clinical sitting 26 Dec 2026, Q2 and Q3).
 *
 * One place for what a screen says about a legal status or a risk, and where it was recorded. A
 * missing record and a "none" answer never read the same: "Not recorded" (no record to read), "None
 * ticked on the referral" (a referral with nothing ticked), "No known risks" (the sender's own answer).
 * Every fact from a referral or a triage carries its source and day, so an old one reads as old.
 * Nothing here is inferred, compared or computed, and no legal time is worked out.
 *
 * Whether a desk may see a referral or a triage is decided before this file: hand in only records
 * from the desk's scoped workspace.
 */
import { perthDateLabel, type Instant } from "@/components/ward-management/ward-clock";
import { riskFlagsWords } from "@/components/ward-management/referral-risk-flags";
import {
  currentLegalPosition,
  FORM_RECORDED_ENDED,
  legalEndMissing,
  legalFormNowWords,
  NO_END_TIME_RECORDED,
} from "@/components/ward-management/ward-legal-form-progression";
import { typedTimeLine } from "@/components/ward-management/ward-legal-time-as-typed";
import { classifyLegalStatus, noFormWords } from "@/components/ward-management/ward-legal-status";
import type { Movement } from "@/components/ward-management/ward-model";
import { LEGAL, triagesFor, type TriageSignedRecord } from "@/components/ward-management/triage/triage-record";
import { FACTOR_NAME } from "@/components/ward-management/triage/triage-risk-data";

export const FACT_NOT_RECORDED = "Not recorded";
/** Nothing is open and no community order is on file. The app cannot tell that none exists. */
export const NO_CURRENT_ORDER_RECORDED = "No current order recorded";

export type RecordedFactSource = "referral" | "triage";

export type RecordedFact = {
  source: RecordedFactSource;
  /** The fact as recorded, or one of the fixed words above. */
  words: string;
  /** When the referral was raised or the triage signed. */
  at: Instant;
  /** A risk is ticked, or a status is recorded. False for "None ticked on the referral" and the like. */
  present: boolean;
  /** Said after the source: "Form 1A". */
  detail?: string;
};

/** "26 Dec", on the board's Perth calendar; another year adds the year. */
export function recordedFactDay(at: Instant, dayZero: Date): string {
  const year: Intl.DateTimeFormatOptions = { year: "numeric" };
  const day: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  const sameYear = perthDateLabel(at, dayZero, year) === perthDateLabel(0, dayZero, year);
  return perthDateLabel(at, dayZero, sameYear ? day : { ...day, ...year });
}

/** "From the referral, 26 Dec · Form 1A" or "From triage, 26 Dec". */
export function recordedFactSource(fact: Pick<RecordedFact, "source" | "at" | "detail">, dayZero: Date): string {
  const from = fact.source === "referral" ? "From the referral" : "From triage";
  return `${from}, ${recordedFactDay(fact.at, dayZero)}${fact.detail ? ` · ${fact.detail}` : ""}`;
}

/** Risk in words. `flags` undefined means there is no referral to read. */
export function recordedRiskWords(flags: readonly string[] | undefined, noKnownRisks?: boolean): string {
  return flags === undefined ? FACT_NOT_RECORDED : riskFlagsWords(flags, noKnownRisks);
}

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

/** What a referral recorded. A status that only names a form ("Form 1A") is said once. */
export function referralLegalFact(
  legalStatus: string | undefined,
  at: Instant,
  formWords?: string,
): RecordedFact | undefined {
  const words = legalStatus?.trim();
  if (!words || classifyLegalStatus(words) === "not_recorded") return undefined;
  return {
    source: "referral",
    words,
    at,
    present: true,
    ...(formWords && !words.includes(formWords) ? { detail: formWords } : {}),
  };
}

export type CurrentLegalWords = {
  /** "Involuntary inpatient", or "Not recorded". */
  status: string;
  /** "Form 3B", "Form 3B ended", "No form" (voluntary only) or "Form not recorded". */
  form: string;
  /** Both on one line: "Involuntary inpatient · Form 3B". */
  line: string;
};

/** The current legal status and form in words, for any desk's row or card. */
export function currentLegalWords(
  movement: Pick<Movement, "legalForm" | "legalStatus"> | undefined,
): CurrentLegalWords {
  const status = movement?.legalStatus ?? FACT_NOT_RECORDED;
  const form = legalFormNowWords(movement) ?? noFormWords(movement?.legalStatus);
  return { status, form, line: `${status} · ${form}` };
}

/**
 * MR-15 (clinical sitting 26 Dec 2026, Q1): one phrase for a current form's typed end, on every page
 * that names the form: "Ends 3:42 pm", "Ended 3:42 pm", "No end time recorded", or that a person
 * recorded the form ended. A typed time only (D-93). Undefined when no form is current.
 */
export function formEndWords(
  movement: Pick<Movement, "legalForm" | "legalStatus" | "stage" | "examination"> | undefined,
  now: number,
  dayZero: Date | undefined,
): string | undefined {
  if (!movement?.legalForm) return undefined;
  const position = currentLegalPosition(movement);
  if (position.ended) return FORM_RECORDED_ENDED;
  if (position.dueAt !== undefined) return typedTimeLine(position.dueAt, now, dayZero);
  return legalEndMissing(movement) ? NO_END_TIME_RECORDED : undefined;
}

/** The last signed triage's risk and legal status, or undefined when none is on record. */
export function lastTriageFacts(
  triages: readonly TriageSignedRecord[] | undefined,
  patientId: string | undefined,
): ReturnType<typeof triageFacts> | undefined {
  const latest = triagesFor(triages, patientId)[0];
  return latest ? triageFacts(latest) : undefined;
}

/** The clearance items a referral recorded as to follow or not done, for screens outside Referrals. */
export { clearanceOutstandingWords } from "@/components/ward-management/referrals/referral-clearance-checks";
