import { beforeEach, describe, expect, it } from "vitest";
import { contactSavedLine } from "@/components/ward-management/community/use-community-contact-save";
import {
  CLINICAL_FOLLOW_UP_RESULTS,
  CLINICAL_FOLLOW_UP_WORDS,
  isClinicalFollowUp,
} from "@/components/ward-management/ward-clinical-follow-up";

/**
 * Clinical sitting 26 Dec 2026, Q25: a phone call counts as follow-up, as its own answer. The Midland
 * demo page that showed the 7-day follow-up picker was removed on main (D-686); its screen test went with it.
 */
describe("Spoke by phone (clinical sitting 26 Dec 2026, Q25)", () => {
  beforeEach(() => window.localStorage.clear());

  it("is its own answer, second after Seen, and older results still load", () => {
    expect(CLINICAL_FOLLOW_UP_RESULTS.map((r) => CLINICAL_FOLLOW_UP_WORDS[r])).toEqual([
      "Seen",
      "Spoke by phone",
      "Did not attend",
      "Rebooked",
    ]);
    for (const result of ["seen", "phone", "dna", "rebooked"])
      expect(isClinicalFollowUp({ umrn: "UM200288", result })).toBe(true);
    expect(isClinicalFollowUp({ umrn: "UM200288", result: "texted" })).toBe(false);
  });

  it("says what was saved and for whom", () => {
    expect(contactSavedLine({ umrn: "UM200288", result: "phone" }, "Thornbury, Cleo")).toBe(
      "Saved for Thornbury, Cleo: Spoke by phone.",
    );
    expect(contactSavedLine(undefined, "Thornbury, Cleo")).toContain("still needs follow-up");
    expect(contactSavedLine(undefined, undefined)).toContain("does not record patient");
  });
});
