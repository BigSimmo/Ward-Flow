import type { ReferralIntakeDetails } from "./referral-submission";

/** MR-25: the one wording for the triage and RAMP answer, on every screen and in the letter. */
export function triageAndRampWords(
  intake: Pick<ReferralIntakeDetails, "triageAndRampCompleted" | "triageAndRampNotAnswered">,
): "Completed" | "Not completed" | "Not recorded" {
  if (intake.triageAndRampCompleted) return "Completed";
  return intake.triageAndRampNotAnswered ? "Not recorded" : "Not completed";
}
