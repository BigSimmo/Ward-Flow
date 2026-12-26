import { describe, expect, it } from "vitest";
import { shortlistVerdict } from "@/components/ward-management/ward-derivations";
import { placementFit, type EligibilityVerdict } from "@/components/ward-management/ward-eligibility";
import type { Unit } from "@/components/ward-management/ward-model";

/** A bed gate the movement path passes only so the ward may accept and wait (R2-4-6). */
const acceptAndWait: EligibilityVerdict = {
  eligible: true,
  gates: [{ gate: "allocatable_bed", pass: true, info: true, detail: "0 ready, no bed now" }],
};
const ward = (isClosed: boolean) => ({ name: "Test ward", isClosed, allocatable: { value: 1 } }) as unknown as Unit;

describe("a ward with no bed ready on a fit list", () => {
  it("reads as no bed now, never as a plain fit", () => {
    expect(placementFit(shortlistVerdict({ security: "Open" }, ward(false), acceptAndWait, () => 0)).kind).toBe(
      "no_bed",
    );
  });
  it("reads as no bed now when the ward is closed", () => {
    expect(placementFit(shortlistVerdict({ security: "Open" }, ward(true), acceptAndWait)).kind).toBe("no_bed");
  });
});
