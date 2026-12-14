import { describe, expect, it } from "vitest";

import { occupiedBeds } from "@/components/ward-management/statistics/statistics-occupancy";
import { overLineLabel as railOverLine } from "@/components/ward-management/shell/ward-rail-parts";
import { overLineLabel as nextOverLine } from "@/components/ward-management/shell-next/next-rail-parts";
import { BED_ALERT_THRESHOLD_PERCENT } from "@/components/ward-management/shell/ward-service-bed-alerts";
import {
  countWardsAtBedAlertLine,
  deskWardsAtBedAlertLine,
  wardIsAtBedAlertLine,
  wardsAtBedAlertLineIn,
} from "@/components/ward-management/ward-bed-alert-wards";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";

// Role audit 14 Dec 2026 (D-445): the sidebar pill and the Statistics hero count the same wards.
describe("wards at or over the bed alert line", () => {
  it("counts a ward from its whole percent, and never a ward with no beds", () => {
    expect(wardIsAtBedAlertLine({ beds: 100, inUse: BED_ALERT_THRESHOLD_PERCENT })).toBe(true);
    expect(wardIsAtBedAlertLine({ beds: 100, inUse: BED_ALERT_THRESHOLD_PERCENT - 1 })).toBe(false);
    expect(wardIsAtBedAlertLine({ beds: 0, inUse: 0 })).toBe(false);
  });

  it("gives the hero's count and the pill's count on the same data", () => {
    const { units, admissions, bedReleases, leaveBeds } = seedWardFlowState();
    // The hero's own route: each ward's rate from `occupiedBeds`, then the shared test.
    const hero = units.filter((unit) => {
      const figure = occupiedBeds([unit], admissions ?? [], [...bedReleases], leaveBeds);
      return wardIsAtBedAlertLine({ beds: unit.beds, inUse: figure.inUse });
    }).length;
    const pillCount = wardsAtBedAlertLineIn(units, admissions ?? [], bedReleases);
    expect(pillCount).toBe(hero);
    for (const pill of [railOverLine([], pillCount), nextOverLine([], undefined, pillCount)]) {
      expect(pill.over).toBe(hero);
      expect(pill.label).toBe(`${hero === 0 ? "None" : hero} at or over ${BED_ALERT_THRESHOLD_PERCENT}% full`);
    }
  });

  it("says one ward over the line even when no health service row is over it", () => {
    const wards = [
      { beds: 20, inUse: 20 },
      { beds: 20, inUse: 10 },
      { beds: 20, inUse: 10 },
    ];
    const over = countWardsAtBedAlertLine(wards);
    expect(over).toBe(1);
    expect(railOverLine([{ key: "metro", name: "Metro", counts: "", percent: 66 }], over).label).toBe(
      `1 at or over ${BED_ALERT_THRESHOLD_PERCENT}% full`,
    );
  });

  it("keeps counting the service rows on a desk that holds no wards (ED, team, jobs)", () => {
    const { admissions, bedReleases } = seedWardFlowState();
    const wardsOver = deskWardsAtBedAlertLine([], admissions ?? [], bedReleases);
    expect(wardsOver).toBeUndefined();
    const metroOver = { key: "metro", name: "Metro", counts: "", percent: BED_ALERT_THRESHOLD_PERCENT };
    expect(railOverLine([metroOver], wardsOver).over).toBe(1);
    expect(nextOverLine([metroOver], undefined, wardsOver).over).toBe(1);
  });
});
