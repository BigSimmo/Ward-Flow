import { describe, expect, it } from "vitest";

import { nextStepLine } from "@/components/ward-management/patients/patient-next-line";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import type { SenderMovementPartialView } from "@/components/ward-management/ward-partial-view-contract";

const base = seedWardFlowState().movements[0]!;
const asked = {
  ...base,
  closure: undefined,
  escalation: undefined,
  acceptedUnitId: undefined,
  stage: "destination_review",
  referredUnitIds: ["a", "b", "c"],
  waitlistedUnitIds: [],
  referralAnswerHistory: [],
  declines: [],
  withdrawnReferrals: [],
} as unknown as Movement;
const listed = {
  ...asked,
  waitlistedUnitIds: ["a", "b", "c"],
  referralAnswerHistory: ["a", "b", "c"].map((unitId) => ({ unitId, at: 1, answer: "waitlisted" })),
} as unknown as Movement;
const sender = (fields: Partial<SenderMovementPartialView>): SenderMovementPartialView => ({
  id: base.id,
  kind: "sender",
  visibleUntil: null,
  destinationStatus: "awaiting_answer",
  nextStep: "wait",
  progress: "awaiting_answer",
  ...fields,
});

describe("item 51: the person's one next-step line follows the Movements rule (D-675)", () => {
  it("names the ward while a ward owes an answer", () => {
    expect(nextStepLine(asked, NOW_ANCHOR, undefined, "Bed agreed")).toBe(
      "Next step: Ward answer · Waiting on: Receiving ward",
    );
  });
  it("says how many wards wait-listed them, and to ask more (D-677)", () => {
    expect(nextStepLine(listed, NOW_ANCHOR, undefined, "Bed agreed")).toBe(
      "Next step: Ask more wards · Wait-listed by 3 wards · Waiting on: Coordinator",
    );
  });
  it("reads the sender's summary when the wards asked are left out of its copy", () => {
    const masked = { ...asked, referredUnitIds: [] } as Movement;
    expect(nextStepLine(masked, NOW_ANCHOR, sender({}), "Bed agreed")).toContain("Waiting on: Receiving ward");
    expect(nextStepLine(masked, NOW_ANCHOR, sender({ nextStep: "refer" }), "Bed agreed")).toBe(
      "Next step: Ask more wards · Waiting on: Coordinator",
    );
  });
  it("names no one when this desk's copy cannot say", () => {
    const masked = { ...asked, referredUnitIds: [] } as Movement;
    expect(nextStepLine(masked, NOW_ANCHOR, null, "Bed agreed")).toBe(
      "Next step: Bed agreed · Waiting on: no one named",
    );
    expect(nextStepLine(masked, NOW_ANCHOR, null, undefined)).toBeNull();
  });
});
