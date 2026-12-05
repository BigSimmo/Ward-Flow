import { describe, expect, it } from "vitest";

import {
  NO_BED_MAP_FILTERS,
  bedMapFiltersOn,
  wardMatchesBedMapFilters,
} from "@/components/ward-management/capacity/capacity-bed-map-filters";
import { unitHasLockedBeds, unitHasOpenBeds } from "@/components/ward-management/ward-bed-designation";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";

const { units } = seedWardFlowState();

describe("Capacity bed map filters (R2b)", () => {
  it("passes every ward with no filter on", () => {
    expect(bedMapFiltersOn(NO_BED_MAP_FILTERS)).toBe(false);
    expect(units.every((unit) => wardMatchesBedMapFilters(unit, NO_BED_MAP_FILTERS))).toBe(true);
  });

  it("narrows by age group to that cohort only", () => {
    const youth = units.filter((unit) => wardMatchesBedMapFilters(unit, { ...NO_BED_MAP_FILTERS, age: "Youth" }));
    expect(youth.length).toBeGreaterThan(0);
    expect(youth.length).toBeLessThan(units.length);
    expect(youth.every((unit) => unit.cohort === "Youth")).toBe(true);
  });

  it("keeps a mixed ward under both Locked and Open", () => {
    const locked = units.filter((unit) => wardMatchesBedMapFilters(unit, { ...NO_BED_MAP_FILTERS, bed: "locked" }));
    const open = units.filter((unit) => wardMatchesBedMapFilters(unit, { ...NO_BED_MAP_FILTERS, bed: "open" }));
    expect(locked.every(unitHasLockedBeds)).toBe(true);
    expect(open.every(unitHasOpenBeds)).toBe(true);
    const mixed = units.filter((unit) => unitHasLockedBeds(unit) && unitHasOpenBeds(unit));
    for (const unit of mixed) {
      expect(locked).toContain(unit);
      expect(open).toContain(unit);
    }
  });

  it("lets a Female or Male choice drop only the ward designated for the other sex", () => {
    const women = { ...NO_BED_MAP_FILTERS, gender: "Female" } as const;
    for (const unit of units) {
      const expected = unit.sexDesignation !== "Male only";
      expect(wardMatchesBedMapFilters(unit, women)).toBe(expected);
    }
  });

  it("combines the three filters", () => {
    const filters = { age: "Adult", bed: "locked", gender: "Male" } as const;
    for (const unit of units) {
      const expected = unit.cohort === "Adult" && unitHasLockedBeds(unit) && unit.sexDesignation !== "Female only";
      expect(wardMatchesBedMapFilters(unit, filters)).toBe(expected);
    }
  });
});
