import { describe, expect, it } from "vitest";
import { arrivalRecordedWords } from "@/components/ward-management/ward/ward-coming-and-going-rows";
import { pullBlockedReason } from "@/components/ward-management/ward/ward-pull-blocked";
import type { BedItem } from "@/components/ward-management/ward/ward-bed-tone";
import type { Movement, Unit } from "@/components/ward-management/ward-model";

// U6 (friction review, 30 Nov 2026): the arrival toast names the bed when it is known, and the Pull
// the bed reason says "ready", not "allocatable". Synthetic records only.
const movement = { id: "MV-SYN-1", admissionId: "AD-SYN-1" } as unknown as Movement;
const incoming = { status: "incoming", bedNumber: 7, admissionId: "AD-SYN-1" } as unknown as BedItem;

describe("arrivalRecordedWords", () => {
  it("names the pulled bed", () => {
    expect(arrivalRecordedWords("Test Person", movement, [incoming])).toBe("Test Person arrived in Bed 07");
  });
  it("falls back to the plain line when no bed is known", () => {
    expect(arrivalRecordedWords("Test Person", movement, [])).toBe("Arrival recorded for Test Person");
  });
});

describe("pullBlockedReason", () => {
  it("says no bed is ready, in the ward's words", () => {
    const unit = { id: "u-syn", name: "Synthetic Ward", allocatable: { value: 0 } } as unknown as Unit;
    const accepted = { acceptedUnitId: "u-syn" } as unknown as Movement;
    expect(pullBlockedReason(accepted, unit)).toBe("No bed ready on this ward.");
  });
});
