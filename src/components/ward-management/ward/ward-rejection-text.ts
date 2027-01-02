import { GENDER_NO_LONGER_SUITS_REFUSAL } from "@/components/ward-management/ward-change-reasons";
import { refusalReasonText } from "@/components/ward-management/ward-refusal-words";
import {
  GENDER_DESIGNATION_PRIVACY_SENTENCE,
  type EligibilityGate,
} from "@/components/ward-management/ward-eligibility";

export const WARD_GATE_LABELS: Record<EligibilityGate, string> = {
  acuity: "Acuity",
  age: "Age band",
  allocatable_bed: "Allocatable bed",
  authorisation: "Authorisation",
  capacity_freshness: "Capacity freshness",
  cohort: "Cohort",
  forensic: "Forensic bed",
  legal_status: "Legal status",
  locked_bed_free: "Locked bed free",
  prior_decline: "Prior decline",
  security: "Security",
  gender_designation: "Bed designation",
  sex_mix: "Gender mix",
  specialling: "Observation staff",
};

// The reducer's front-door refusal: "<ward> is not eligible for movement <id> — failed gate <key>: <detail>".
// A saved refusal names "this referral" where the record id was (`withoutRecordNumbers`).
const ENGINE_REFUSAL =
  /^(.+?) (?:is not eligible for movement [^—]+?|(?:does not|cannot) accept (?:this referral|referral \S+)) — failed gate ([a-z_]+): (.+)$/su;

/**
 * A reducer refusal as a ward or ED screen shows it. Gender and sex wording collapses to the one
 * generic sentence, the gate key becomes its label, the record id drops out and dashes become commas.
 */
export function wardSafeRejectionReason(reason: string): string {
  const lower = reason.toLowerCase();
  if (lower.includes("non-binary")) return GENDER_DESIGNATION_PRIVACY_SENTENCE;
  if (lower.includes("no longer suits this patient")) return GENDER_NO_LONGER_SUITS_REFUSAL;
  const match = ENGINE_REFUSAL.exec(reason);
  if (match?.[2] === "gender_designation") {
    // The gate's own detail names the designation ("female only"), so it never reaches the ward,
    // as in `wardFacingGateDetail`. The reducer's closing instruction, if any, still shows.
    const next = /(?:^|\. )(This (?:placement|is not) .+)$/su.exec(match[3])?.[1];
    return next ? `${GENDER_DESIGNATION_PRIVACY_SENTENCE} ${next}` : GENDER_DESIGNATION_PRIVACY_SENTENCE;
  }
  // R-BEDS-14: one line saying why and what next, never a gate name or raw minutes.
  return match ? refusalReasonText(reason) : reason.replace(/ — /g, ", ");
}
