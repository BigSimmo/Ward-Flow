import { describe, expect, it } from "vitest";

import { releaseActionLabel, releaseDatePast } from "@/components/ward-management/discharges/discharge-release-actions";
import { toggledSet } from "@/components/ward-management/handover/handover-sheet-parts";

// 13 Dec 2026 audit, lists set (D-436): the new row logic behind FLOW-19 and V2-24.
describe("FLOW-19: a discharge row's action says what it does", () => {
  const expected = { state: "expected" as const, blocker: null, expectedAt: 1_000 };

  it("names the chase after the blocker", () => {
    expect(releaseActionLabel({ ...expected, blocker: "Awaiting transport" }, true, true, 500)).toBe("Chase hold-up");
  });

  it("asks for a new date once the expected date has passed, and confirms only a date still ahead", () => {
    expect(releaseActionLabel(expected, true, true, 1_500)).toBe("Set new date");
    expect(releaseActionLabel(expected, true, true, 500)).toBe("Confirm date");
    expect(releaseDatePast(expected, 1_500)).toBe(true);
    expect(releaseDatePast(expected, undefined)).toBe(false);
  });

  it("offers Open where the desk cannot change dates, past or not", () => {
    expect(releaseActionLabel(expected, false, true, 1_500)).toBe("Open");
  });
});

describe("V2-24: a handover group's Show more toggles only that group", () => {
  it("adds an id that is absent and removes one that is present, leaving the input untouched", () => {
    const start: ReadonlySet<string> = new Set(["act"]);
    expect([...toggledSet(start, "due")].sort()).toEqual(["act", "due"]);
    expect([...toggledSet(start, "act")]).toEqual([]);
    expect([...start]).toEqual(["act"]);
  });
});
