import { describe, expect, it } from "vitest";

import { pastLimit, type QueueEntry } from "@/components/ward-management/alerts/alerts-queue";

const entry = (tone: string, detail: string): QueueEntry =>
  ({ item: { id: "a", title: "Transport", tone, detail, movementId: "m1" }, group: "act" }) as unknown as QueueEntry;

describe("past its limit (psychology audit P22)", () => {
  it("is an act-now alert whose detail says overdue", () => {
    expect(pastLimit(entry("danger", "Booked car is 20 min overdue"))).toBe(true);
    expect(pastLimit(entry("danger", "Leaves in 10 min"))).toBe(false);
  });
});
