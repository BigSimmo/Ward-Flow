import { describe, expect, it } from "vitest";

import { communitySexLabel } from "@/components/ward-management/community/community-sex-label";

describe("the sex a community list prints", () => {
  it("prints M or F only for Male or Female", () => {
    expect(communitySexLabel("Male")).toBe("M");
    expect(communitySexLabel("Female")).toBe("F");
  });

  it("prints nothing when no sex is recorded, never F or undefined", () => {
    expect(communitySexLabel(undefined)).toBe("");
    expect(communitySexLabel(null)).toBe("");
    expect(communitySexLabel("Not recorded")).toBe("");
  });

  it("prints any other recorded term in full", () => {
    expect(communitySexLabel("Another term")).toBe("Another term");
  });
});
