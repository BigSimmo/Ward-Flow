import { describe, expect, it } from "vitest";
import { bedTurnaround } from "@/components/ward-management/reports/bed-turnaround";
import type { BedRelease } from "@/components/ward-management/ward-model";

// 42a (Josh approved 4 Dec 2026): discharge-to-ready time. Synthetic releases only.
function release(id: string, changes: Partial<BedRelease>): BedRelease {
  return {
    id,
    unitId: "u1",
    admissionId: `a-${id}`,
    state: "discharged",
    expectedAt: 0,
    waitingOn: null,
    blocker: null,
    blockedBy: null,
    preparing: false,
    preparationNote: null,
    confirmedAt: 100,
    confirmedBy: "Synthetic ward",
    ...changes,
  };
}

describe("bedTurnaround", () => {
  const units = new Set(["u1"]);

  it("takes the median and longest from leaving to ready, for beds marked ready in the window", () => {
    const result = bedTurnaround(
      [
        release("r1", { readyAt: 160 }),
        release("r2", { readyAt: 220 }),
        release("r3", { readyAt: 400 }),
      ],
      units,
      0,
      1000,
    );
    expect(result).toEqual({ count: 3, typicalMinutes: 120, longestMinutes: 300 });
  });

  it("leaves out beds not yet ready, other wards, other weeks and a ready mark before the departure", () => {
    const result = bedTurnaround(
      [
        release("r1", {}),
        release("r2", { readyAt: 150, unitId: "u2" }),
        release("r3", { readyAt: 5000 }),
        release("r4", { readyAt: 50 }),
        release("r5", { readyAt: 130, state: "confirmed" }),
      ],
      units,
      0,
      1000,
    );
    expect(result).toEqual({ count: 0, typicalMinutes: null, longestMinutes: null });
  });
});
