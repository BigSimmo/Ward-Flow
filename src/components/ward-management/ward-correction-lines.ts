// The words for a correction's old and new values (clinical sitting 26 Dec 2026, Q11). Screens only:
// the engine keeps the facts (`ward-correction-facts.ts`) and never loads these labels.
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { EXAMINER_LABEL, type ExaminerRole } from "@/components/ward-management/ward-examination-record";
import { examinationOutcomeLabel } from "@/components/ward-management/ward-legal-forms";
import type { LegalFormExpiryCorrectionReason } from "@/components/ward-management/ward-model-vocabulary";
import type { CorrectedFact, CorrectedField } from "@/components/ward-management/ward-record-corrections";
import {
  restrictivePracticeLabel,
  wardIncidentLabel,
} from "@/components/ward-management/restrictive-practice/restrictive-practice-view";

export const CORRECTED_FIELD_LABEL: Record<CorrectedField, string> = {
  outcome: "Outcome",
  happened: "When it happened",
  examined_at: "Time of the examination",
  examined_by: "Who examined",
  practice: "What was in use",
  started: "Started",
  ended: "Ended",
  incident: "Incident",
  incident_at: "Time of the incident",
  ed_arrival: "ED arrival time",
  crew_arrived: "Crew arrived",
  crew_handed_over: "Handed over",
  crew_released: "Crew released",
};

/** The older end time reasons in the sitting's words, so every correction reads the same way. */
export function correctionReasonLabel(reason: LegalFormExpiryCorrectionReason | null | undefined): string {
  if (reason === "transcription_error") return "Typing mistake";
  if (reason === "paper_rechecked") return "Checked against the paper form";
  return reason ?? "Not recorded";
}

function valueLabel(field: CorrectedField, value: string): string {
  if (field === "outcome") return examinationOutcomeLabel(value);
  if (field === "examined_by") return EXAMINER_LABEL[value as ExaminerRole] ?? "Not recorded";
  if (field === "practice") return restrictivePracticeLabel(value);
  return wardIncidentLabel(value);
}

function sideText(field: CorrectedField, side: CorrectedFact["from"], now: Instant): string {
  if (side.at !== undefined) return formatInstantWithDay(side.at, now);
  return side.value === undefined ? "Not recorded" : valueLabel(field, side.value);
}

/** "Started", "9:10 am", "8:50 am": the label, the old value and the new one. */
export function correctedFactText(fact: CorrectedFact, now: Instant): { label: string; from: string; to: string } {
  return {
    label: CORRECTED_FIELD_LABEL[fact.field],
    from: sideText(fact.field, fact.from, now),
    to: sideText(fact.field, fact.to, now),
  };
}
