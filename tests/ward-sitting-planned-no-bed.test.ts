/** REG-62 (clinical sitting 26 Dec 2026): a booking heading to a full ward says so. Synthetic data only. */
import { describe, expect, it } from "vitest";

import { plannedBedAtRisk } from "@/components/ward-management/capacity/planned-bed-warning";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const NOW = NOW_ANCHOR;
const booking = { unitId: "ward-a", state: "booked" as const, expectedArrivalAt: NOW + 600 };
const leaving = (over: Partial<Admission> = {}) =>
  ({ unitId: "ward-a", state: "occupied", expectedDischargeAt: NOW + 300, ...over }) as Admission;

describe("a planned admission with no bed due", () => {
  it("warns when no bed is ready and nobody is due to leave before the booked time", () => {
    expect(plannedBedAtRisk(booking, 0, [], NOW)).toBe(true);
    expect(plannedBedAtRisk(booking, 0, [leaving({ expectedDischargeAt: NOW + 601 })], NOW)).toBe(true);
    expect(plannedBedAtRisk(booking, 0, [leaving({ unitId: "ward-b" })], NOW)).toBe(true);
    expect(plannedBedAtRisk(booking, 0, [leaving({ expectedDischargeAt: null })], NOW)).toBe(true);
  });

  it("stays quiet with a ready bed, a discharge due in time, a figure not in view or a closed booking", () => {
    expect(plannedBedAtRisk(booking, 1, [], NOW)).toBe(false);
    expect(plannedBedAtRisk(booking, 0, [leaving()], NOW)).toBe(false);
    expect(plannedBedAtRisk(booking, undefined, [], NOW)).toBe(false);
    expect(plannedBedAtRisk({ ...booking, state: "arrived" }, 0, [], NOW)).toBe(false);
  });
});
