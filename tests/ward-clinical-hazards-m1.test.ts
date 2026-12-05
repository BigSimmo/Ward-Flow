import { describe, expect, it } from "vitest";

import { legalChangedSinceBooking, legalChangedSincePull } from "@/components/ward-management/ward-stay-legal";

const NOW = 1_000_000;
const change = {
  at: NOW - 30,
  from: "Voluntary",
  to: "Involuntary inpatient",
  by: "x",
  reason: "recorded_by_treating_team",
};

describe("Clinical hazards (5 Dec 2026)", () => {
  it("H-30: a status change after the booking or the pull is flagged; one before is not", () => {
    const open = { transport: { bookedAt: NOW - 100 }, closure: undefined } as never;
    expect(legalChangedSinceBooking({ ...(open as object), statusChanges: [change] } as never)).toBe(true);
    expect(
      legalChangedSinceBooking({ ...(open as object), statusChanges: [{ ...change, at: NOW - 300 }] } as never),
    ).toBe(false);
    expect(legalChangedSinceBooking({ statusChanges: [change], transport: undefined } as never)).toBe(false);
    const pulled = { stage: "pulled", stageChanges: [{ at: NOW - 100, to: "pulled" }] };
    expect(legalChangedSincePull({ ...pulled, statusChanges: [change] } as never)).toBe(true);
    expect(legalChangedSincePull({ ...pulled, statusChanges: [{ ...change, at: NOW - 500 }] } as never)).toBe(false);
  });
});
