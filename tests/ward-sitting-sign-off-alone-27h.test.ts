import { describe, expect, it } from "vitest";

import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";
import { signOffAloneReason } from "../src/components/ward-management/ward-sign-off-alone";

/** Clinical sitting 26 Dec 2026, Q27h: who a group discharge sign-off leaves out, to be signed off alone. */
describe("left out of a group sign-off", () => {
  const base = {
    leave: undefined,
    expectedAt: NOW_ANCHOR + 60,
    criteria: undefined,
    eligibility: "voluntary" as const,
    now: NOW_ANCHOR,
  };

  it("keeps in someone here, in date and with no criteria", () => {
    expect(signOffAloneReason(base)).toBeNull();
  });

  it("leaves out anyone past their date", () => {
    expect(signOffAloneReason({ ...base, expectedAt: NOW_ANCHOR - 1 })).toBe("Past their date");
  });

  it("leaves out anyone with unmet criteria", () => {
    const criteria = { setAt: NOW_ANCHOR - 60, items: [{ metAt: NOW_ANCHOR - 30 }, { metAt: null }] } as never;
    expect(signOffAloneReason({ ...base, criteria })).toBe("Criteria 1 of 2 met");
  });

  it("leaves out anyone on leave, and gives both reasons in one sentence", () => {
    const leave = { expectedReturn: NOW_ANCHOR + 120, absentWithoutLeave: undefined } as never;
    const reason = signOffAloneReason({ ...base, leave, expectedAt: NOW_ANCHOR - 1 });
    expect(reason).toMatch(/leave.*, past their date$/iu);
  });
});
