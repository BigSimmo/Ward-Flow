// D-562 item 12: Patient History shows only the current gender answer, never earlier ones. Synthetic.
import { describe, expect, it } from "vitest";

import { genderLines } from "@/components/ward-management/ward-earlier-entries";
import type { Movement } from "@/components/ward-management/ward-model";

describe("History gender line", () => {
  it("shows the latest answer alone, at the time it was recorded", () => {
    const movement = {
      genderChanges: [
        { at: 1, by: "ed", to: "Male" },
        { at: 2, by: "ed", from: "Male", to: "Female" },
      ],
    } as unknown as Movement;
    expect(genderLines(movement)).toEqual([{ at: 2, text: "Gender recorded as Female" }]);
  });

  it("shows nothing when no gender was recorded on the journey", () => {
    expect(genderLines({} as Movement)).toEqual([]);
  });
});
