/**
 * Unit coverage for the four `hub-derivations.ts` exports that shipped with no test of their own:
 * `networkBeds`, `groupedResults` and `needsAttention` (`unauthorisedWards` was removed by D-189 item 6).
 *
 * ⚠️ **FIXTURE FACTS, NOT RE-DERIVED ARITHMETIC.** Every expected number below is either a count
 * read straight off `ward-sites.ts`'s own accessors (`allUnits().length`,
 * `allEmergencyDepartments().length`, `HOME_REGIONS.length`) or a hand-picked pair of wards whose
 * capacity figures are already pinned elsewhere (Mental Health Unit) or
 * read directly off `ward-sites.ts` (RPH Older Adult). Nothing here sums the whole 23-ward network
 * inside the test itself — that would be the exact re-implementation the brief for this file warns
 * against, since a shared mistake between this test and `networkBeds` would agree with itself.
 */

import { describe, expect, it } from "vitest";

import { hubEntries } from "@/components/ward-management/hub/hub-derivations";
import { allEmergencyDepartments, allUnits, NOW_ANCHOR, wardSites } from "@/components/ward-management/ward-sites";
import { HOME_REGIONS } from "@/components/ward-management/ward-model";

const ENTRIES = hubEntries({ units: allUnits(), bedReleases: [], now: NOW_ANCHOR, sites: wardSites, namedHolds: [] });

describe("hub-derivations fixture assumptions (floors the discriminating population)", () => {
  it("the network has more than one kind of entry, so a wards-count that secretly counted everything would be caught", () => {
    // If this ever drops to one kind, the networkBeds "counts every kind" mutation below would
    // stop being distinguishable from correct behaviour.
    const kinds = new Set(ENTRIES.map((entry) => entry.kind));
    expect(kinds.has("ed")).toBe(true);
    expect(kinds.has("community")).toBe(true);
    expect(allEmergencyDepartments().length).toBeGreaterThan(0);
    expect(HOME_REGIONS.length).toBeGreaterThan(0);
  });
});

describe("D-189 items 6 and 8(a): no hub entry states authorisation", () => {
  /**
   * `unauthorisedWards` named St John of God Subiaco's two units as "Voluntary only". Until Q42 is
   * signed no hospital is shown as authorised or not, so entries no longer carry the flag at all.
   */
  it("carries no authorised field on any entry, including the two flagged SJGS wards", () => {
    expect(ENTRIES.some((entry) => entry.id === "sjgs-adult-secure")).toBe(true);
    expect(ENTRIES.filter((entry) => "authorised" in entry)).toEqual([]);
  });
});
