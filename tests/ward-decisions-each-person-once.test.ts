import { describe, expect, it } from "vitest";

import { withStayPrompts, type ShiftTileItem } from "@/components/ward-management/board/ward-board-model";
import type { StrandedFlag } from "@/components/ward-management/ward-stranded";

const tile = (over: Partial<ShiftTileItem>): ShiftTileItem => ({
  key: "discharge-a",
  selectableKey: "a",
  label: "Expected discharge",
  when: "",
  chip: "2d overdue",
  text: "Expected out 2 days ago, still here.",
  acts: [],
  ...over,
});
const flag = (over: Partial<StrandedFlag>): StrandedFlag => ({
  admissionId: "a",
  reasons: ["date-passed"],
  days: 130,
  waitingOn: null,
  barrier: null,
  ...over,
});

describe("Decisions names each person once (SA-03, SA-04)", () => {
  it("adds the days in bed to a person's own row without repeating the passed date or the hold", () => {
    const [plain] = withStayPrompts(
      [tile({})],
      [flag({})],
      () => undefined,
      () => 130,
    );
    expect(plain!.text).toBe("Expected out 2 days ago, still here. 130 days in bed.");
    const [held] = withStayPrompts(
      [tile({ text: "Expected out today, still here. Awaiting accommodation." })],
      [flag({ reasons: ["ready-but-waiting"], waitingOn: "Awaiting accommodation" })],
      () => undefined,
      () => 1,
    );
    expect(held!.text).toBe("Expected out today, still here. Awaiting accommodation. 130 days in bed.");
  });

  it("keeps a flagged person who has no row of their own, and says a missing date", () => {
    const rows = withStayPrompts(
      [tile({})],
      [flag({}), flag({ admissionId: "b", reasons: ["no-expected-date"], days: 3 })],
      (id) => (id === "b" ? "Bed 4 · Sample, B" : undefined),
      () => 130,
    );
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({
      selectableKey: "b",
      subject: "Bed 4 · Sample, B",
      text: "No expected discharge date recorded yet. 3 days in bed.",
    });
  });
});
