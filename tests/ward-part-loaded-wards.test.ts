import { describe, expect, it } from "vitest";

import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { readyBedsWords, wardNavCounts, type WardNavCountInput } from "@/components/ward-management/ward-nav-counts";
import { wardsNotLoaded, wardsNotLoadedText, wardsUnknownText } from "@/components/ward-management/ward-not-loaded";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { scenarioWardNetwork, WARD_SCENARIOS } from "@/components/ward-management/ward-scenarios";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { loadScenarioNetworks } from "@/components/ward-management/ward-scenario-network-loader";

const seed = seedWardFlowState();
const { sites } = scenarioWardNetwork(seed.scenario);

function capacity(units: typeof seed.units, scope?: WardNavCountInput["scope"]) {
  return wardNavCounts({
    movements: seed.movements,
    units,
    sites,
    referrals: seed.referrals,
    bedReleases: seed.bedReleases,
    leaveBeds: seed.leaveBeds,
    admissions: seed.admissions,
    now: NOW_ANCHOR,
    thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
    ...(scope ? { scope } : {}),
  }).capacity!;
}

describe("a ward that did not load is unknown, never 0 (BL-23, D-715)", () => {
  it("finds nothing missing in any scenario's own seed", async () => {
    await loadScenarioNetworks();
    for (const scenario of WARD_SCENARIOS)
      expect(wardsNotLoaded(scenarioWardNetwork(scenario).sites, seedWardFlowState(scenario).units)).toEqual([]);
  });

  it("names the missing ward, and leaves the whole list still loading to the existing Unknown", () => {
    const [gone, ...rest] = seed.units;
    expect(wardsNotLoaded(sites, rest).map((unit) => unit.id)).toEqual([gone!.id]);
    expect(wardsNotLoaded(sites, [])).toEqual([]);
    expect(wardsNotLoaded(sites, undefined)).toEqual([]);
  });

  it("says the shared ready figure leaves the ward out", () => {
    const full = capacity(seed.units);
    expect(full.wardsUnknown).toBeUndefined();
    expect(readyBedsWords(full, 0).noun).toBe("beds ready now");
    const part = capacity(seed.units.slice(1));
    expect(part.wardsUnknown).toBe(1);
    expect(part.unknown).toBeUndefined();
    expect(readyBedsWords(part, 0).noun).toBe("beds ready now, 1 ward unknown");
  });

  it("reads Unknown for a desk whose only ward did not load, not 0", () => {
    const gone = seed.units[0]!;
    const own = capacity(seed.units.slice(1), { kind: "ward", unitIds: [gone.id] });
    expect(own.unknown).toBe(true);
    expect(readyBedsWords(own, 0).figure).toBe("Unknown");
    // Another ward's desk has nothing missing of its own.
    expect(capacity(seed.units.slice(1), { kind: "ward", unitIds: [seed.units[1]!.id] }).wardsUnknown).toBeUndefined();
  });

  it("words one, several and many wards", () => {
    const names = ["A", "B", "C", "D", "E"].map((name) => ({ name }));
    expect(wardsNotLoadedText([])).toBe("");
    expect(wardsNotLoadedText(names.slice(0, 1))).toBe(
      "A did not load. Its beds are unknown and left out of every total.",
    );
    expect(wardsNotLoadedText(names.slice(0, 2))).toMatch(/^A and B did not load\. Their beds are/u);
    expect(wardsNotLoadedText(names.slice(0, 4))).toMatch(/^A, B, C and 1 more ward did not load\./u);
    expect(wardsNotLoadedText(names)).toMatch(/^A, B, C and 2 more wards did not load\./u);
    expect([wardsUnknownText(0), wardsUnknownText(1), wardsUnknownText(2)]).toEqual([
      "",
      "1 ward unknown",
      "2 wards unknown",
    ]);
  });
});
