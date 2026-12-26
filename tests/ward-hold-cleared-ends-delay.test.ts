import { describe, expect, it } from "vitest";

import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import { delayedBedDaysByReason } from "@/components/ward-management/ward-delayed-discharge";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";

/** FE-68 (D-707): clearing a hold-up ends the clinically ready delay, keeps the days lost, and undoes. */
const DAY = MINUTES_PER_DAY;
const NOW = 10 * 60;

function heldUp() {
  const seeded = seedWardFlowState();
  const release = seeded.bedReleases.find(
    (row) =>
      row.state === "expected" &&
      seeded.admissions.some(
        (stay) => stay.id === row.admissionId && stay.state === "occupied" && stay.arrivedAt! < -5 * DAY,
      ),
  )!;
  const state: WardFlowState = {
    ...seeded,
    bedReleases: seeded.bedReleases.map((row) =>
      row.id === release.id ? { ...row, blocker: "Awaiting accommodation", blockedBy: "Ward" } : row,
    ),
    admissions: seeded.admissions.map((stay) =>
      stay.id === release.admissionId
        ? {
            ...stay,
            blockReason: "Awaiting accommodation",
            clinicallyReadySince: -3 * DAY,
            delayedDischargeReason: "NDIS",
            delayedDischargeOwner: "social_work",
            delayedDischargeChaseBy: DAY,
          }
        : stay,
    ),
  };
  // Non-vacuity: the held-up state itself is one the store accepts.
  expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(state)))).toBe(true);
  const stayOf = (from: WardFlowState) => from.admissions.find((stay) => stay.id === release.admissionId)!;
  const clear = (endsDelay?: true) =>
    wardFlowReducer(state, {
      type: "CLEAR_BED_RELEASE_BLOCK",
      role: "ward",
      now: NOW,
      releaseId: release.id,
      actingUnitId: release.unitId,
      ...(endsDelay ? { endsDelay } : {}),
    });
  const daysLost = (from: WardFlowState, to: number) =>
    delayedBedDaysByReason([stayOf(from)], [release.unitId], { from: -10 * DAY, to }).network;
  return { state, release, stayOf, clear, daysLost };
}

describe("clearing a hold-up from Decisions", () => {
  it("clears the stored delay reason, stops the count there and keeps the days already lost", () => {
    const { state, stayOf, clear, daysLost } = heldUp();
    const cleared = clear(true);
    expect(stayOf(cleared)).toMatchObject({
      blockReason: null,
      clinicallyReadySince: null,
      delayedDischargeReason: null,
      delayedDischargeOwner: null,
      delayedDischargeChaseBy: null,
      endedDischargeDelays: [{ since: -3 * DAY, endedAt: NOW, reason: "NDIS" }],
    });
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(cleared)))).toBe(true);
    // Up to the clear the count is the same as before it; five days on it has not grown.
    expect(daysLost(cleared, NOW)).toEqual(daysLost(state, NOW));
    expect(daysLost(cleared, NOW + 5 * DAY).bedDays).toBe(daysLost(state, NOW).bedDays);
    expect(daysLost(state, NOW + 5 * DAY).bedDays).toBeGreaterThan(daysLost(state, NOW).bedDays);
  });

  it("leaves the delay alone when the bed record's own picker clears the hold-up", () => {
    const { stayOf, clear } = heldUp();
    expect(stayOf(clear())).toMatchObject({ blockReason: null, delayedDischargeReason: "NDIS" });
  });

  it("Undo restores the hold-up and the delay exactly", () => {
    const { state, release, stayOf, clear } = heldUp();
    const undone = wardFlowReducer(clear(true), {
      type: "UNDO_RELEASE_STEP",
      role: "ward",
      now: NOW + 1,
      releaseId: release.id,
      actingUnitId: release.unitId,
    });
    expect(undone.rejections).toHaveLength(0);
    expect(stayOf(undone)).toEqual(stayOf(state));
    expect(undone.bedReleases.find((row) => row.id === release.id)).toEqual(
      state.bedReleases.find((row) => row.id === release.id),
    );
  });

  it("never counts a day twice when a new delay is dated back over an ended one", () => {
    const { state, stayOf, release } = heldUp();
    const again = {
      ...stayOf(state),
      clinicallyReadySince: -5 * DAY,
      delayedDischargeReason: "Several" as const,
      endedDischargeDelays: [{ since: -3 * DAY, endedAt: -DAY, reason: "NDIS" as const }],
    };
    const { rows, bedDays } = delayedBedDaysByReason([again], [release.unitId], { from: -10 * DAY, to: 0 }).network;
    expect(rows.find((row) => row.reason === "NDIS")?.bedDays).toBe(2);
    expect(rows.find((row) => row.reason === "Several")?.bedDays).toBe(3);
    expect(bedDays).toBe(5);
  });
});
