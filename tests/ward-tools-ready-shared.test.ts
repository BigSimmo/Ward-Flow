/**
 * Mechanism review (1 Dec 2026), item 1: the Tools sheet reads the one shared Ready (`readyBedsNow`,
 * NA3-05). With a bed pulled for one person and a bed named for an accepted referral, the copied bed
 * summary and the Tools messages print the same Ready as `readyBedsNow` summed over the wards, never
 * the older capacity figure that still offered a pulled bed. A regression test only. Synthetic data only.
 */
import { describe, expect, it } from "vitest";

import { bedSummaryText } from "@/components/ward-management/tools/ward-bed-summary";
import { operationalMessage } from "@/components/ward-management/tools/ward-tool-messages";
import { readyBedsNow } from "@/components/ward-management/ward-bed-states";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { activeWardNetwork, NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const seed = seedWardFlowState();
// RF-005 accepted into a ward's bed 1 names that bed (the same case tests/ward-d115-named-holds-everywhere.test.ts uses).
const state = wardFlowReducer(seed, {
  type: "ACCEPT_REFERRAL",
  role: "ward",
  now: NOW_ANCHOR,
  referralId: "RF-005",
  destinationKind: "psychiatric_ward",
  unitId: "bty-older-adult",
  actingUnitId: "bty-older-adult",
  bedNumber: 1,
} as Parameters<typeof wardFlowReducer>[1]);
const holds = [...state.movements, ...state.referrals];
const input = {
  units: state.units,
  admissions: state.admissions,
  movements: state.movements,
  referrals: state.referrals,
  bedReleases: state.bedReleases,
  leaveBeds: state.leaveBeds,
  now: NOW_ANCHOR,
  thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
  network: activeWardNetwork(),
};

describe("Tools Ready is the shared Ready", () => {
  const summed = state.units.reduce(
    (sum, unit) => sum + readyBedsNow(unit, state.admissions, state.bedReleases, holds),
    0,
  );

  it("has a pulled bed and a named bed in the records, or this file is vacuous", () => {
    expect(state.movements.some((movement) => !movement.closure && movement.stage === "pulled")).toBe(true);
    expect(state.rejections.length, "the acceptance was taken").toBe(seed.rejections.length);
    const without = state.units.reduce(
      (sum, unit) => sum + readyBedsNow(unit, state.admissions, state.bedReleases, []),
      0,
    );
    expect(summed).toBeLessThan(without);
  });

  it("the copied bed summary prints readyBedsNow summed", () => {
    expect(bedSummaryText(input)).toContain(`Ready beds: ${summed} of `);
  });

  it("the Tools messages print the same Ready", () => {
    for (const id of ["escalation", "meeting"] as const) {
      const lines = operationalMessage(id, input).groups.flatMap((group) => group.lines);
      expect(
        lines.some((line) => line.startsWith(`Ready beds: ${summed} of `)),
        id,
      ).toBe(true);
    }
  });
});
