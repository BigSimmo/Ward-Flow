import { describe, expect, it } from "vitest";

import { GENDER_NO_LONGER_SUITS_REFUSAL } from "../src/components/ward-management/ward-change-reasons";
import { GENDER_DESIGNATION_PRIVACY_SENTENCE } from "../src/components/ward-management/ward-eligibility";
import {
  OVERRIDE_REASON_REQUIRED,
  seedWardFlowState,
  wardFlowReducer,
} from "../src/components/ward-management/ward-flow-reducer";
import { refusalReasonText } from "../src/components/ward-management/ward-refusal-words";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";
import { wardSafeRejectionReason } from "../src/components/ward-management/ward/ward-rejection-text";

// Josh's phone, 22 Oct 2026: the ward answer card showed "capacity_freshness: Last confirmed 308 min ago — stale".
describe("wardSafeRejectionReason", () => {
  it("names the gate by its label and drops the record id and dashes", () => {
    const reason =
      "FSH Older Adult is not eligible for movement WF-009 — failed gate capacity_freshness: " +
      `Last confirmed 308 min ago, stale. This placement ${OVERRIDE_REASON_REQUIRED}.`;
    const text = wardSafeRejectionReason(reason);
    // R-BEDS-14 (design lane C, 14 Nov 2026): one line, why then what next, keeping the override route.
    expect(text).toBe("Bed count 5 h old. Add an override reason, or ask the ward to confirm its count.");
    expect(text).not.toMatch(/_|—|WF-009/u);
  });

  it("reads the referral refusals the same way", () => {
    expect(
      wardSafeRejectionReason(
        "Ward A cannot accept referral R-1 — failed gate allocatable_bed: 0 allocatable. This is not something a recorded reason can override.",
      ),
    ).toBe("Ward A has no Ready bed now. Ask the ward to confirm its count, or choose another ward.");
  });

  // CodeRabbit review on #584: the bed designation gate's detail ("female only") reached the ward.
  it("never shows the bed designation gate's own detail", () => {
    const text = wardSafeRejectionReason(
      "Ward A is not eligible for movement WF-009 — failed gate gender_designation: female only. " +
        `This placement ${OVERRIDE_REASON_REQUIRED}.`,
    );
    expect(text).toBe(`${GENDER_DESIGNATION_PRIVACY_SENTENCE} This placement ${OVERRIDE_REASON_REQUIRED}.`);
    expect(text).not.toMatch(/female|gender_designation/iu);
    expect(
      wardSafeRejectionReason("Ward A cannot accept referral R-1 — failed gate gender_designation: male only"),
    ).toBe(GENDER_DESIGNATION_PRIVACY_SENTENCE);
  });

  it("keeps the gender and sex wording off the ward screens", () => {
    expect(wardSafeRejectionReason("Placement refused: Non-binary placement record missing")).toBe(
      GENDER_DESIGNATION_PRIVACY_SENTENCE,
    );
    expect(wardSafeRejectionReason("The bed designation no longer suits this patient (female only).")).toBe(
      GENDER_NO_LONGER_SUITS_REFUSAL,
    );
  });

  it("leaves any other refusal as written", () => {
    expect(wardSafeRejectionReason("No bed is free.")).toBe("No bed is free.");
  });
});

// General audit fault 35: a saved refusal says "this referral" where the record id was, and the old
// pattern let the engine's own words ("failed gate capacity_freshness") reach the ward.
describe("a refusal the engine made", () => {
  it("reads as one plain line when the ward's count is out of date", () => {
    const state = seedWardFlowState();
    const refused = wardFlowReducer(state, {
      type: "ACCEPT_REFERRAL",
      destinationKind: "psychiatric_ward",
      role: "coordinator",
      now: NOW_ANCHOR + 24 * 60,
      referralId: "RF-OPEN-01",
      unitId: "fre-adult-open",
    });
    const reason = refused.rejections.at(-1)!.reason;
    expect(reason).toContain("this referral — failed gate capacity_freshness");
    for (const said of [wardSafeRejectionReason(reason), refusalReasonText(reason)]) {
      expect(said).toMatch(/Ask the ward to confirm its count/u);
      expect(said).not.toMatch(/failed gate|capacity_freshness/u);
    }
  });
});
