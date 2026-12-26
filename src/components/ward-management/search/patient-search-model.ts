// The patient search page's pure parts: the wait bands, the Show facets and the row counts
// the page and its sections share. Moved out of `patient-search.tsx` for the line cap.
import type { PatientSearchResult } from "@/components/ward-management/ward-derivations";
import { CENSUS_HIGHLIGHTS, type CensusGroup, type CensusHighlight, type CensusRow } from "./patient-census";
import { waitedHours } from "./search-filters";

export { waitedHours };

export function highlightTest(highlight: CensusHighlight | null): (row: CensusRow) => boolean {
  const chip = CENSUS_HIGHLIGHTS.find((entry) => entry.id === highlight);
  return chip ? chip.test : () => false;
}

export function countGroups(rows: readonly CensusRow[]): Record<CensusGroup, number> {
  const counts: Record<CensusGroup, number> = { ask: 0, wait: 0, found: 0, move: 0, ward: 0, off: 0 };
  for (const row of rows) counts[row.group] += 1;
  return counts;
}

export function resultId(result: PatientSearchResult): string {
  return result.kind === "movement" ? result.movement.id : result.referral.id;
}
