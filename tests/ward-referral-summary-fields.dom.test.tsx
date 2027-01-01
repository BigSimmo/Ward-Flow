import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { isbarText } from "@/components/ward-management/referrals/referral-board-sheets";
import { ReferralSummarySheet } from "@/components/ward-management/referrals/referral-summary-sheet";
import { UNIDENTIFIED_REFERRAL_PREFIX } from "@/components/ward-management/referrals/referral-inbox";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Referral } from "@/components/ward-management/ward-model";
import { DEFAULT_REPLY_RULES } from "@/components/ward-management/referrals/referral-due";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * #836: the referral form's Clinical presentation card writes Reason for referral to
 * `intake.reasonForReferral` and Patient story to `referral.history` (RECEIVE_REFERRAL in the
 * drawer). The board's Summary sheet read only the reason, so a story typed in the form never
 * reached the receiving desk's summary, and a blank field read "not recorded" without naming it.
 */

afterEach(cleanup);

const withIntake = seedWardFlowState().referrals.find((referral) => referral.intake !== undefined)!;

/** The Background line of the copied summary, which the receiving desk pastes into its own notes. */
function background(referral: Referral): string {
  const copy = isbarText(referral, "Test Person", "UM100001", "34 F", NOW_ANCHOR, DEFAULT_REPLY_RULES);
  return copy.split("\n").find((line) => line.startsWith("Background: ")) ?? "";
}

describe("Referral summary (ISBAR) reads what the referral form wrote (#836)", () => {
  it("has a seeded referral with an intake, so the cases below are not vacuous", () => {
    expect(withIntake).toBeDefined();
  });

  it("shows the patient story and the reason for referral together", () => {
    const text = background({
      ...withIntake,
      history: "Synthetic story line one\nline two",
      intake: { ...withIntake.intake!, reasonForReferral: "Synthetic reason" },
    });
    expect(text).toContain("On the referral letter, Synthetic reason.");
    expect(text).toContain("Patient story: Synthetic story line one line two.");
    expect(text).not.toContain("Reason for referral not recorded.");
    expect(text).not.toContain("Patient story not recorded.");
  });

  it("shows the story when only the story was written, and names the blank reason", () => {
    const text = background({
      ...withIntake,
      history: "Synthetic story only",
      intake: { ...withIntake.intake!, reasonForReferral: "" },
    });
    expect(text).toContain("Reason for referral not recorded.");
    expect(text).toContain("Patient story: Synthetic story only.");
  });

  it("names the blank story field rather than a bare 'not recorded'", () => {
    const text = background({ ...withIntake, history: "", intake: { ...withIntake.intake!, reasonForReferral: "R" } });
    expect(text).toContain("Patient story not recorded.");
  });

  it("leaves the unidentified label, already in Identify, out of the story", () => {
    const text = background({
      ...withIntake,
      patientId: undefined,
      history: `${UNIDENTIFIED_REFERRAL_PREFIX}synthetic description\nSynthetic story`,
    });
    expect(text).toContain("Patient story: Synthetic story.");
    expect(text).not.toContain(UNIDENTIFIED_REFERRAL_PREFIX);
  });

  it("says none were ticked when the form recorded no risk flags", () => {
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <ReferralSummarySheet
          open
          onClose={() => undefined}
          initialTab="full"
          referral={{ ...withIntake, intake: { ...withIntake.intake!, riskFlags: [] } }}
          name="Test Person"
          umrn="UM100001"
          demographics="34 F"
          now={NOW_ANCHOR}
        />
      </WardFlowProvider>,
    );
    expect(screen.getByText(/Risk flags: None ticked on the referral\./)).toBeInTheDocument();
  });

  it("keeps recorded requirements separate from recommendations in the copied summary", () => {
    const referral = { ...withIntake, history: "Synthetic narrative with a colon: retained in full." };
    expect(background(referral)).toContain("Synthetic narrative with a colon: retained in full.");
    const copy = isbarText(referral, "Test Person", "UM100001", "34 F", NOW_ANCHOR, DEFAULT_REPLY_RULES);
    expect(copy).toContain("Recommendation: No separate recommendation recorded.");
    expect(copy).toContain("Bed and transport requirements:");
  });
});
