import { describe, expect, it } from "vitest";

import { bedSquaresNotes, bedSquaresTag } from "@/components/ward-management/bed-squares";
import { wardAdmissionRules } from "@/components/ward-management/ward-admission-rules";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";

/* MR-19: a closed ward and a one-sex ward say so. */
describe("MR-19: closed and one-sex wards", () => {
  const unit = { ...seedWardFlowState().units[0]!, isClosed: false, admissionsClosure: undefined };

  it("keeps Mixed for some locked beds, and names the locks when the ward takes one sex", () => {
    const ward = { cohort: "Adult", beds: 20, lockedBeds: 8 };
    expect(bedSquaresTag({ ...ward, sexDesignation: "Undesignated" })).toBe("Adult · Mixed");
    expect(bedSquaresTag({ ...ward, sexDesignation: "Male only" })).toBe("Adult · Locked and open · Male only");
  });

  it("says the closure and the sex rule together, and nothing when neither applies", () => {
    expect(wardAdmissionRules({ ...unit, sexDesignation: "Undesignated" })).toBeNull();
    expect(wardAdmissionRules({ ...unit, sexDesignation: "Female only" })).toBe("Female only");
    expect(wardAdmissionRules({ ...unit, isClosed: true, sexDesignation: "Male only" })).toMatch(
      /^Closed to admissions.* · Male only$/,
    );
  });

  it("puts the closure first on the ward card's note line, in the warning tone", () => {
    expect(bedSquaresNotes({ closedToAdmissions: "Closed to admissions", closed: 2 })[0]).toEqual({
      text: "Closed to admissions",
      tone: "warning",
    });
  });
});
