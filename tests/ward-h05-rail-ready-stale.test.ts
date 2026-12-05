import { describe, expect, it } from "vitest";

import { readyBedsByWard } from "../src/components/ward-management/ward-bed-states";
import { BED_COUNT_FRESH_MINUTES } from "../src/components/ward-management/ward-clinical-values";
import { seedWardFlowState } from "../src/components/ward-management/ward-flow-reducer";
import { wardNavCounts } from "../src/components/ward-management/ward-nav-counts";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "../src/components/ward-management/ward-clock";
import { NOW_ANCHOR, wardSites } from "../src/components/ward-management/ward-sites";

const state = seedWardFlowState();
const now = NOW_ANCHOR;

const railReady = (units: typeof state.units) =>
  wardNavCounts({
    movements: state.movements,
    units,
    sites: wardSites,
    referrals: state.referrals,
    bedReleases: state.bedReleases,
    leaveBeds: [],
    admissions: state.admissions,
    now,
    thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
  } as Parameters<typeof wardNavCounts>[0]).capacity;

describe("H-05: the rail's Ready total leaves out wards with a stale bed count", () => {
  const fresh = state.units.map((unit) => ({
    ...unit,
    allocatable: { ...unit.allocatable, confirmedAt: now },
  }));
  const target = readyBedsByWard(fresh, state.admissions, state.bedReleases, [])[0];

  it("has a ward with a ready bed to test against", () => {
    expect(target).toBeDefined();
  });

  it("drops a stale ward from the total and its breakdown, and matches Capacity's stale rule", () => {
    const before = railReady(fresh);
    const staleUnits = fresh.map((unit) =>
      unit.id === target.unit.id
        ? { ...unit, allocatable: { ...unit.allocatable, confirmedAt: now - BED_COUNT_FRESH_MINUTES - 1 } }
        : unit,
    );
    const after = railReady(staleUnits);
    expect(after?.value).toBe((before?.value ?? 0) - target.ready);
    expect(after?.readyWards?.some((ward) => ward.unit.id === target.unit.id)).toBe(false);
    expect(after?.readyWards?.reduce((sum, ward) => sum + ward.ready, 0)).toBe(after?.value);
  });
});
