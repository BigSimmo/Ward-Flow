import { replaceSearchParams, useLocationSearch } from "@/components/ward-management/ward-url-state";

import {
  BED_MAP_AGE_OPTIONS,
  BED_MAP_BED_OPTIONS,
  BED_MAP_GENDER_OPTIONS,
  NO_BED_MAP_FILTERS,
  type BedMapFilters,
} from "./capacity-bed-map-filters";

const OPTIONS = {
  age: BED_MAP_AGE_OPTIONS,
  bed: BED_MAP_BED_OPTIONS,
  gender: BED_MAP_GENDER_OPTIONS,
} as const;

/** Only a listed option is ever read, so a mistyped address reads as Any. */
export function bedMapFiltersFromSearch(search: string): BedMapFilters {
  const params = new URLSearchParams(search);
  const read = <K extends keyof BedMapFilters>(key: K): BedMapFilters[K] =>
    (OPTIONS[key] as readonly { id: BedMapFilters[K] }[]).find((option) => option.id === params.get(`map-${key}`))
      ?.id ?? NO_BED_MAP_FILTERS[key];
  return { age: read("age"), bed: read("bed"), gender: read("gender") };
}

function writeBedMapFilters(filters: BedMapFilters) {
  const value = (key: keyof BedMapFilters) => (filters[key] === "any" ? null : filters[key]);
  replaceSearchParams({ "map-age": value("age"), "map-bed": value("bed"), "map-gender": value("gender") });
}

/**
 * REG-194: the Bed map's Age, Bed and Gender filters live in the web address, as Waiting's do, so a
 * reload keeps them. They describe wards, never a person.
 */
export function useBedMapFilters(): [BedMapFilters, (next: BedMapFilters) => void] {
  return [bedMapFiltersFromSearch(useLocationSearch()), writeBedMapFilters];
}
