import { describe, expect, it } from "vitest";

import { FUZZ_BUILDER_WEIGHTS } from "./helpers/ward-engine-fuzz";

/** L15-3: late builders have weight 0 and sit last, so earlier seeds keep their random streams. */
describe("fuzz builder order", () => {
  it("has no positive weight after the first zero weight", () => {
    const firstZero = FUZZ_BUILDER_WEIGHTS.indexOf(0);
    expect(firstZero).toBeGreaterThan(0);
    expect(FUZZ_BUILDER_WEIGHTS.slice(firstZero).every((weight) => weight === 0)).toBe(true);
  });
});
