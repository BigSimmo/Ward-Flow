import { describe, expect, it } from "vitest";
import { acceptedAskedAt, acceptedDecisionAt } from "@/components/ward-management/pull-bed-facts";

type Entry = Parameters<typeof acceptedAskedAt>[0];

function entry(arm: Record<string, unknown>, raisedAt: number): Entry {
  return {
    unitId: "unit-1",
    referral: {
      raisedAt,
      destinations: [{ state: "accepted", destination: { kind: "psychiatric_ward", unitId: "unit-1" }, ...arm }],
    },
  } as unknown as Entry;
}

describe("P5: an accepted row with no decision time still has a known wait", () => {
  it("falls back to the ward's ask time, then the referral's raised time", () => {
    const noDecision = entry({ referredAt: 500 }, 100);
    expect(acceptedDecisionAt(noDecision)).toBeUndefined();
    expect(acceptedAskedAt(noDecision)).toBe(500);
    expect(acceptedAskedAt(entry({}, 100))).toBe(100);
  });
});
