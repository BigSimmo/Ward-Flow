import { describe, expect, it } from "vitest";
import { midlandLiveFigures } from "@/components/ward-management/community/team-2026/midland-live-figures";

describe("ROLES-10 (D-443): team home counts match Statistics", () => {
  it("counts nothing, and does not throw, with no admissions", () => {
    expect(midlandLiveFigures([], [], 0)).toEqual({ homeIn7Days: 0, datesPassed: 0 });
  });
  it("returns zeros for an unknown team", () => {
    expect(midlandLiveFigures([], [], 0, "no-such-team")).toEqual({ homeIn7Days: 0, datesPassed: 0 });
  });
});
