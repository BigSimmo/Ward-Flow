import { describe, expect, it } from "vitest";

import { declineToastText } from "@/components/ward-management/ward/ward-answer-feedback";

/**
 * PC report reconciliation (26 Oct 2026): "No suitable bed" and "Bed pulled for earlier referral"
 * keep the request open in the engine, so the Ward answer toast must not say
 * "Referral declined" for them.
 */
describe("Ward answer decline toast wording", () => {
  it("says no bed yet for the two reasons that keep the request open", () => {
    expect(declineToastText("no_suitable_bed")).toBe("No bed yet recorded.");
    expect(declineToastText("bed_pulled_for_earlier_referral")).toBe("No bed yet recorded.");
  });

  it("says declined for any other reason", () => {
    expect(declineToastText("capability_mismatch")).toBe("Referral declined.");
    expect(declineToastText(undefined)).toBe("Referral declined.");
  });
});

describe("Ward decline toast names the person (16 Nov walk)", () => {
  it("names who was declined or waitlisted", () => {
    expect(declineToastText("capability_mismatch", "Testname, Alex")).toBe("Referral declined for Testname, Alex.");
    expect(declineToastText("no_suitable_bed", "Testname, Alex")).toBe("No bed yet recorded for Testname, Alex.");
  });
});
