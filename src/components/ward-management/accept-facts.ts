/**
 * THE FIVE FACTS SHOWN BEFORE A WARD ACCEPTS (clinical sitting 26 Dec 2026, Q4): date of birth, legal
 * status, risk, observation level and medical clearance, in that order, on every card, row and last
 * step that shows them. Each is read from the record as it stands; nothing is inferred or computed.
 * A missing fact says "Not recorded". The risks are ticks made at referral, never an assessment.
 *
 * Kept free of the seeded letters and the triage record, so a phone page can hold it. Who may see a
 * referral is decided before this file.
 */
import { riskFlagsWords } from "@/components/ward-management/referral-risk-flags";
import { legalFormNowWords } from "@/components/ward-management/ward-legal-form-progression";
import { classifyLegalStatus } from "@/components/ward-management/ward-legal-status";
import type { Movement } from "@/components/ward-management/ward-model";
import {
  observationIsRecorded,
  observationSummary,
  type Observation,
} from "@/components/ward-management/ward-observation";

const NOT_RECORDED = "Not recorded";

export type AcceptFact = {
  key: "born" | "legal" | "risk" | "observation" | "clearance";
  label: "Born" | "Legal" | "Risk" | "Observation" | "Clearance";
  value: string;
  /** False for "Not recorded" and "None ticked on the referral", which read quieter. */
  recorded: boolean;
};

/** What the five facts are read from. Leave out anything the record does not hold. */
export type AcceptFactsSource = {
  /** The patient record's date, "1988-06-27". */
  dateOfBirth?: string;
  /** Legal status and form already in words; see `movementLegalWords`. */
  legal?: string;
  /** Undefined means there is no risk record to read; empty means none was ticked. */
  risk?: { flags: readonly string[]; noKnownRisks?: boolean };
  /** Said in place of the risks when this desk may not see the referral. */
  riskWithheld?: string;
  observation?: Observation;
  clearance?: string;
};

/** "27/06/1988" from the patient record's "1988-06-27". */
export function bornWords(dateOfBirth: string | undefined): string | undefined {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateOfBirth ?? "");
  return parts ? `${parts[3]}/${parts[2]}/${parts[1]}` : undefined;
}

/** "Detained awaiting examination, Form 1A". `formBeside` drops the form where a tag already names it (SA-26). */
export function movementLegalWords(
  movement: Pick<Movement, "legalForm" | "legalStatus">,
  formBeside = false,
): string | undefined {
  const status =
    movement.legalStatus && classifyLegalStatus(movement.legalStatus) !== "not_recorded"
      ? movement.legalStatus
      : undefined;
  const form = legalFormNowWords(movement);
  if (!status) return form;
  return form && !formBeside ? `${status}, ${form}` : status;
}

/** A referral's own legal answer: "Voluntary" or the form it named ("Form 1A"). */
export function referralLegalWords(legalStatus: string | undefined): string | undefined {
  const words = legalStatus?.trim();
  return words && classifyLegalStatus(words) !== "not_recorded" ? words : undefined;
}

/** Someone's recorded answer first, then the answer given when the referral was sent (D-211: pending is not a stop). */
export function clearanceWords(
  recorded: { cleared: boolean } | undefined,
  atReferral?: { cleared: boolean },
): string | undefined {
  if (recorded) return recorded.cleared ? "Cleared" : "Not medically cleared";
  if (atReferral) return atReferral.cleared ? "Cleared" : "Not yet cleared";
  return undefined;
}

export function acceptFacts(source: AcceptFactsSource): AcceptFact[] {
  const fact = (key: AcceptFact["key"], label: AcceptFact["label"], value: string | undefined): AcceptFact => ({
    key,
    label,
    value: value ?? NOT_RECORDED,
    recorded: value !== undefined,
  });
  const { risk, observation } = source;
  const riskWords = risk ? riskFlagsWords(risk.flags, risk.noKnownRisks) : source.riskWithheld;
  return [
    fact("born", "Born", bornWords(source.dateOfBirth)),
    fact("legal", "Legal", source.legal),
    {
      ...fact("risk", "Risk", riskWords),
      recorded: risk !== undefined && (risk.flags.length > 0 || risk.noKnownRisks === true),
    },
    fact(
      "observation",
      "Observation",
      observation && observationIsRecorded(observation) ? observationSummary(observation) : undefined,
    ),
    fact("clearance", "Clearance", source.clearance),
  ];
}
