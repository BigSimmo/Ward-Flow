import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { wardAdmissions } from "@/components/ward-management/ward-admissions-seed";
import { bedReleases, leaveBeds, referrals, wardMovements } from "@/components/ward-management/ward-movements";
import { activeWardNetwork, allUnits, NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { readyBedsNow, totalReadyBedsNow } from "@/components/ward-management/ward-bed-states";
import { lockedBedsFree } from "@/components/ward-management/ward-bed-designation";
import { unitHealthService } from "@/components/ward-management/ward-service-scope";
import { bedSummaryText } from "@/components/ward-management/tools/ward-bed-summary";
import { DEFAULT_BED_FINDER_FILTERS, findBeds } from "@/components/ward-management/tools/ward-bed-finder";

const seed = {
  units: allUnits(),
  admissions: wardAdmissions,
  movements: wardMovements,
  referrals,
  bedReleases,
  leaveBeds,
  now: NOW_ANCHOR,
  thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
  network: activeWardNetwork(),
};

// D-115 item 3: the named holds every ready figure leaves out.
const holds = [...wardMovements, ...referrals];

describe("Tools sheet, Copy bed summary", () => {
  // NA3-05 (audit 26 Oct 2026): the figure Home, Capacity and the rail print, not the older
  // `capacityBreakdown().availableNow` this test used to compare against.
  it("states the same ready count as every other screen, with total beds", () => {
    const ready = totalReadyBedsNow(seed.units, wardAdmissions, bedReleases, holds);
    const beds = seed.units.reduce((sum, unit) => sum + unit.beds, 0);
    expect(bedSummaryText(seed)).toContain(`Ready beds: ${ready} of ${beds}`);
  });

  it("is plain text a record system accepts and says it is synthetic", () => {
    const text = bedSummaryText(seed);
    expect(text).not.toMatch(/[;→←⇒—]/u);
    expect(text.split("\n").at(-1)).toBe("Synthetic prototype data. Not for clinical use.");
  });
});

// Audit 24-1 decision 1: legal status has no default, so each call below chooses one.
const VOLUNTARY = { ...DEFAULT_BED_FINDER_FILTERS, legalStatus: "voluntary" } as const;

describe("Tools sheet, Find a bed", () => {
  it("lists nothing until a legal status is chosen", () => {
    expect(DEFAULT_BED_FINDER_FILTERS.legalStatus).toBeUndefined();
    expect(findBeds(seed.units, wardAdmissions, bedReleases, DEFAULT_BED_FINDER_FILTERS, holds)).toEqual([]);
  });

  it("lists every open ward of the chosen age group, with its Ready count and recorded time", () => {
    const matches = findBeds(seed.units, wardAdmissions, bedReleases, VOLUNTARY, holds);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches).toHaveLength(seed.units.filter((unit) => !unit.isClosed && unit.cohort === "Adult").length);
    for (const match of matches) {
      expect(match.unit.cohort).toBe("Adult");
      expect(match.unit.isClosed).not.toBe(true);
      expect(match.free).toBe(readyBedsNow(match.unit, wardAdmissions, bedReleases, holds));
      expect(match.recordedAt).toBe(match.unit.allocatable.confirmedAt);
    }
  });

  // D-189 items 8(a) and 9(i): Involuntary narrows nothing while every ward's authorisation is "not
  // stated", so it lists exactly the Voluntary wards, the two flagged SJGS wards included.
  it("lists the same wards for Involuntary as for Voluntary, and keeps locked requests to free locked beds", () => {
    const matches = findBeds(
      seed.units,
      wardAdmissions,
      bedReleases,
      { ...DEFAULT_BED_FINDER_FILTERS, legalStatus: "involuntary", bed: "locked" },
      holds,
    );
    expect(matches.length).toBeGreaterThan(0);
    const voluntary = findBeds(
      seed.units,
      wardAdmissions,
      bedReleases,
      { ...DEFAULT_BED_FINDER_FILTERS, legalStatus: "voluntary", bed: "locked" },
      holds,
    );
    expect(matches.map((match) => match.unit.id)).toEqual(voluntary.map((match) => match.unit.id));
    expect(matches.some((match) => match.unit.authorised === false)).toBe(true);
    for (const match of matches) {
      expect(match.free).toBe(
        Math.min(lockedBedsFree(match.unit), readyBedsNow(match.unit, wardAdmissions, bedReleases, holds)),
      );
    }
  });

  it("never shows more beds than the board's Ready figure", () => {
    const ward = seed.units.find((unit) => !unit.isClosed && unit.cohort === "Adult" && unit.allocatable.value > 1)!;
    const crowded = { ...ward, empty: { ...ward.empty, value: 1 } };
    const [match] = findBeds([crowded], [], bedReleases, VOLUNTARY, []);
    expect(match?.free).toBe(1);
    const mixed = {
      ...ward,
      allocatable: { ...ward.allocatable, value: 4 },
      allocatableLocked: 2,
      empty: { ...ward.empty, value: 2 },
    };
    expect(findBeds([mixed], [], bedReleases, { ...VOLUNTARY, bed: "open" }, [])[0]?.free).toBe(2);
    // Every ward in scope is listed, so a ward with no Ready bed shows 0 rather than dropping out.
    const none = { ...ward, empty: { ...ward.empty, value: 0 } };
    expect(findBeds([none], [], bedReleases, VOLUNTARY, [])[0]?.free).toBe(0);
  });

  it("labels wards in the home service without moving them up the list", () => {
    const home = unitHealthService(seed.units[0]!)!;
    const matches = findBeds(seed.units, wardAdmissions, bedReleases, { ...VOLUNTARY, home }, holds);
    expect(matches.some((match) => match.home)).toBe(true);
    for (const match of matches) expect(match.home).toBe(match.service === home);
    const names = matches.map((match) => match.unit.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en-AU")));
    expect(matches.map((match) => match.unit.id)).toEqual(
      findBeds(seed.units, wardAdmissions, bedReleases, VOLUNTARY, holds).map((match) => match.unit.id),
    );
  });
});

describe("REG-244: the Tools area label is plain text", () => {
  it("has no filled pill that reads as a button", () => {
    const css = readFileSync("src/components/ward-management/shell-next/next-bar.module.css", "utf8");
    const rule = /\n\.toolsDesk \{([^}]*)\}/u.exec(css)?.[1];
    expect(rule).toBeDefined();
    expect(rule).not.toMatch(/background|border-radius|padding:/u);
  });
});
