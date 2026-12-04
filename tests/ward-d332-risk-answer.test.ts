import { describe, expect, it } from "vitest";

import {
  NO_KNOWN_RISKS_KEY,
  riskAnswered,
  riskFlagsWords,
  toggleRiskDraft,
} from "@/components/ward-management/referral-risk-flags";
import { isRecoverableReferralDraft } from "@/components/ward-management/referrals/referral-draft-validation";
import { observationAt } from "@/components/ward-management/ward-observation";
import { speciallingGate } from "@/components/ward-management/ward-eligibility";

describe("D-332 item 4: risk answer", () => {
  it("reads untouched, explicit none and ticks apart", () => {
    expect(riskFlagsWords([], undefined)).toBe("None ticked on the referral");
    expect(riskFlagsWords([], true)).toBe("No known risks");
    expect(riskFlagsWords(["suicide", "securityEscort"], undefined)).toBe(
      "Suicide or self-harm, Needs security escort",
    );
  });
  it("needs a tick or No known risks, and the two exclude each other", () => {
    expect(riskAnswered({ aggression: false })).toBe(false);
    expect(riskAnswered({ oldDraftFlag: true })).toBe(false);
    expect(riskAnswered({ oldDraftFlag: true, aggression: true })).toBe(true);
    const none = toggleRiskDraft({ aggression: true, suicide: false }, NO_KNOWN_RISKS_KEY);
    expect(none).toEqual({ aggression: false, suicide: false, noKnownRisks: true });
    expect(riskAnswered(none)).toBe(true);
    expect(toggleRiskDraft(none, "suicide")).toEqual({ aggression: false, suicide: true, noKnownRisks: false });
    expect(typeof isRecoverableReferralDraft).toBe("function");
  });
});

describe("D-332 item 5: specialling sentence", () => {
  it("says the ward has no specialling staff, information only", () => {
    const gate = speciallingGate(observationAt("two_staff"), { speciallingCapacity: 0 });
    expect(gate.info).toBe(true);
    expect(gate.detail).toContain("not staffed for specialling");
  });
});
