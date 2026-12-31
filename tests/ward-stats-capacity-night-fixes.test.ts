import { describe, expect, it } from "vitest";

import { askedToConfirmAt } from "@/components/ward-management/ward-asked-to-confirm";
import { ASK_CONFIRM_BEDS } from "@/components/ward-management/alerts/ask-wards";
import type { BroadcastAlert } from "@/components/ward-management/alerts/ward-broadcast-model";
import { NO_BED_MAP_FILTERS } from "@/components/ward-management/capacity/capacity-bed-map-filters";
import { bedMapFiltersFromSearch } from "@/components/ward-management/capacity/use-bed-map-filters";
import { hoursLabel } from "@/components/ward-management/statistics/statistics-bands";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

describe("N-41: a band label never rounds its limit away", () => {
  it("says minutes under an hour and beside whole hours", () => {
    expect([15, 60, 90, 240].map(hoursLabel)).toEqual(["15 min", "1 h", "1 h 30 min", "4 h"]);
  });
});

describe("REG-117: a ward asked either way reads as asked", () => {
  const now = NOW_ANCHOR;
  const seeded = seedWardFlowState().units[0]!;
  const unit = { ...seeded, allocatable: { ...seeded.allocatable, confirmedAt: now - 300 } };
  const alert = {
    id: "BA-1",
    title: ASK_CONFIRM_BEDS.title,
    status: "active",
    dispatchedAt: now - 20,
    expiresAt: now + 100,
    targetUnitIds: [unit.id],
  } as unknown as BroadcastAlert;

  it("finds a broadcast ask made from Tools", () => {
    expect(askedToConfirmAt(unit, [], [alert], now)).toBe(now - 20);
    expect(askedToConfirmAt(unit, [], [], now)).toBeUndefined();
  });

  it("clears once the ward confirms", () => {
    const answered = { ...unit, allocatable: { ...unit.allocatable, confirmedAt: now - 5 } };
    expect(askedToConfirmAt(answered, [], [alert], now)).toBeUndefined();
  });
});

describe("REG-194: the bed map filters read from the address", () => {
  it("keeps the three filters and ignores an unknown value", () => {
    expect(bedMapFiltersFromSearch("?map-age=Adult&map-bed=locked&map-gender=Female")).toEqual({
      age: "Adult",
      bed: "locked",
      gender: "Female",
    });
    expect(bedMapFiltersFromSearch("?map-age=nonsense")).toEqual(NO_BED_MAP_FILTERS);
  });
});
