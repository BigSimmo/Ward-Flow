import { describe, expect, it } from "vitest";

import { askedLine } from "@/components/ward-management/alerts/ask-wards";

describe("ask wards offline wording", () => {
  it("says the ward is told for one ward and the wards are told for several", () => {
    expect(askedLine(1, 0, false)).toBe("Saved here. The ward is told when you're back online.");
    expect(askedLine(3, 0, false)).toBe("Saved here. The wards are told when you're back online.");
    expect(askedLine(2, 1, false)).toContain("The wards are told");
    expect(askedLine(2, 0, true)).toMatch(/^Asked 2 wards\./u);
  });
});
