import { describe, expect, it } from "vitest";

import { bedSquaresNotes } from "@/components/ward-management/bed-squares";
import { display } from "@/components/ward-management/governance-shared";

describe("wording lane (wp3)", () => {
  it("B7: a ward over its beds says by how many", () => {
    expect(bedSquaresNotes({ overBy: 2 }).map((note) => note.text)).toContain("over by 2");
    expect(bedSquaresNotes({ overBy: 0 })).toEqual([]);
  });

  it("H-04: a blank text never reads as a recorded fact", () => {
    expect(display("")).toBe("Not recorded");
    expect(display("   ")).toBe("Not recorded");
    expect(display(null)).toBe("Not recorded");
    expect(display("1A")).toBe("1A");
  });
});
