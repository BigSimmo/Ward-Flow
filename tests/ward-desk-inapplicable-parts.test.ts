import { describe, expect, it } from "vitest";

import { deskHidesPart, type DeskPart } from "@/components/ward-management/desk-inapplicable-parts";
import { WARD_ACCESS_ROLES, type WardAccessRole } from "@/components/ward-management/ward-role-access";

/**
 * Item 21 (18 Dec 2026): each desk leaves out the parts it cannot use. One expectation per desk, so a
 * new desk (or a changed list) fails here until its row is written down on purpose.
 */
const EXPECTED: Record<WardAccessRole, readonly DeskPart[]> = {
  coordinator: [],
  ward: [],
  ed: [],
  community: [],
  bed_manager: [],
  executive: [],
  officer: ["bedsNearlyFull"],
  admin: ["bedsNearlyFull", "capturedEvents"],
};
const PARTS: readonly DeskPart[] = ["bedsNearlyFull", "capturedEvents"];

describe("parts hidden per desk", () => {
  it("names every desk", () => {
    expect([...WARD_ACCESS_ROLES].sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  for (const role of WARD_ACCESS_ROLES) {
    it(`${role} desk hides exactly ${EXPECTED[role].join(", ") || "nothing"}`, () => {
      for (const part of PARTS) expect(deskHidesPart(role, part)).toBe(EXPECTED[role].includes(part));
    });
  }
});
