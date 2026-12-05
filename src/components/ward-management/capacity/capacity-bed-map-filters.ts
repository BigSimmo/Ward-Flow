import { COHORTS, type Cohort } from "../ward-model-vocabulary";
import { unitHasLockedBeds, unitHasOpenBeds } from "../ward-bed-designation";
import { sexDesignationAccepts } from "../ward-eligibility";
import type { Unit } from "../ward-model";

/**
 * R2b (5 Dec 2026): the Bed map's Age, Bed and Gender filters. Unlike the highlight chips, which only
 * light wards, these narrow the map to the wards that match, and the map's head says "3 of 19 wards".
 * They read the same ward facts as Find a bed (cohort, designated beds, sex designation), so the two
 * agree. Gender narrows by the ward's sex designation only, as Find a bed's "Ward for" does.
 */
export type BedMapFilters = {
  age: "any" | Cohort;
  bed: "any" | "locked" | "open";
  gender: "any" | "Female" | "Male";
};

export const NO_BED_MAP_FILTERS: BedMapFilters = { age: "any", bed: "any", gender: "any" };

export const BED_MAP_AGE_OPTIONS: { id: BedMapFilters["age"]; label: string }[] = [
  { id: "any", label: "All" },
  ...COHORTS.map((cohort) => ({ id: cohort, label: cohort })),
];

export const BED_MAP_BED_OPTIONS: { id: BedMapFilters["bed"]; label: string }[] = [
  { id: "any", label: "Any" },
  { id: "locked", label: "Locked" },
  { id: "open", label: "Open" },
];

export const BED_MAP_GENDER_OPTIONS: { id: BedMapFilters["gender"]; label: string }[] = [
  { id: "any", label: "Any" },
  { id: "Female", label: "Female" },
  { id: "Male", label: "Male" },
];

export const bedMapFiltersOn = (filters: BedMapFilters): boolean =>
  filters.age !== "any" || filters.bed !== "any" || filters.gender !== "any";

/** A mixed ward has both kinds of bed, so it stays in under Locked and under Open. */
export function wardMatchesBedMapFilters(unit: Unit, filters: BedMapFilters): boolean {
  if (filters.age !== "any" && unit.cohort !== filters.age) return false;
  if (filters.bed === "locked" && !unitHasLockedBeds(unit)) return false;
  if (filters.bed === "open" && !unitHasOpenBeds(unit)) return false;
  if (filters.gender !== "any" && !sexDesignationAccepts(unit.sexDesignation, filters.gender)) return false;
  return true;
}
