// 170: the CAD number box asks a phone for the number keyboard, and its pattern never refuses a
// number cadNumberProblem accepts. Synthetic values only.
import { describe, expect, it } from "vitest";

import { CAD_INPUT_PROPS, cadNumberProblem } from "@/components/ward-management/ward-cad-number";

describe("CAD number input", () => {
  it("is a numeric-keyboard text box, so a leading zero is kept", () => {
    expect(CAD_INPUT_PROPS.inputMode).toBe("numeric");
    const pattern = new RegExp(`^(?:${CAD_INPUT_PROPS.pattern})$`, "v");
    for (const ok of ["0123456", "CAD 40/7-2", "A1B2"]) {
      expect(cadNumberProblem(ok)).toBeUndefined();
      expect(pattern.test(ok)).toBe(true);
    }
    expect(pattern.test("12?34")).toBe(false);
  });
});
