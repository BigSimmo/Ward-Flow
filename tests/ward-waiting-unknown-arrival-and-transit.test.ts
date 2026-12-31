import { describe, expect, it } from "vitest";

import { bedMeetingSheet } from "@/components/ward-management/capacity/bed-meeting-derivations";
import { delayGroups, isOverOnceCollected } from "@/components/ward-management/delays/delays-derivations";
import {
  bandCounts,
  boardRows,
  ownerTiles,
  unrecordedCount,
  byWait,
  waitText,
  waitsOnWards,
} from "@/components/ward-management/delays/delays-board-model";
import { WAIT_BANDS } from "@/components/ward-management/delays/wait-bands";
import { isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import { rowReason } from "@/components/ward-management/delays/delays-board-stores";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { ED_ARRIVAL_NOT_RECORDED } from "@/components/ward-management/ward-shared-figures";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { collectedOnTheWayAt } from "@/components/ward-management/ward-stage-copy";

const seed = seedWardFlowState();
const groupsOf = (movements = seed.movements) =>
  delayGroups(movements, seed.units, NOW_ANCHOR, DEFAULT_DUE_SOON_THRESHOLDS);
const rows = boardRows(groupsOf(), NOW_ANCHOR);

describe("N-08: a wait with no arrival time is never shown as zero", () => {
  it("says so, and keeps the place it has always had, last in its group (R2-10-04 is open)", () => {
    const [longest] = [...rows].sort(byWait);
    const unknown = { ...rows[0]!, waited: 0, arrivalNotRecorded: true as const };
    expect(waitText(unknown)).toBe(ED_ARRIVAL_NOT_RECORDED);
    expect([longest!, unknown].sort(byWait).at(-1)).toBe(unknown);
  });

  it("has its own group and is not counted under 8 h", () => {
    const inEd = rows.find((row) => isWaitingInEd(row.movement))!;
    const unknown = { ...inEd, waited: 0, arrivalNotRecorded: true as const };
    expect(WAIT_BANDS.filter((band) => band.test(unknown)).map((band) => band.id)).toEqual(["noArrival"]);
    expect(bandCounts([unknown])).toEqual([0, 0, 0, 0]);
  });
});

describe("REG-17: a person on the road is not said to be awaiting transport or the bed", () => {
  const collected = seed.movements.filter((movement) => collectedOnTheWayAt(movement) !== undefined);

  it("the Waiting row says when they were collected", () => {
    expect(collected.length, "the seed has someone in transit").toBeGreaterThan(0);
    const row = rows.find((candidate) => candidate.movement.id === collected[0]!.id)!;
    expect(rowReason(row, NOW_ANCHOR, () => "Awaiting transport")).toMatch(/^In transit since /);
  });

  it("the bed meeting lists them apart, and loses nobody", () => {
    const delays = bedMeetingSheet({
      ...seed,
      now: NOW_ANCHOR,
      thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
      service: null,
      nameOf: () => "",
      namedHolds: seed.movements,
    }).delays;
    const counted = delays.groups.reduce((sum, row) => sum + row.count, 0);
    expect(counted).toBe(groupsOf().reduce((sum, group) => sum + group.movements.length, 0));
    expect(delays.groups.find((row) => row.cause === "in_transit")?.count).toBe(
      groupsOf()
        .filter((group) => isOverOnceCollected(group.cause))
        .flatMap((group) => group.movements)
        .filter((movement) => collectedOnTheWayAt(movement) !== undefined).length,
    );
  });
});

describe("REG-77: a site desk's figure counts only people waiting on its own wards", () => {
  it("counts the accepting ward, or an asked ward still to answer, and nobody else's", () => {
    const row = { ...rows[0]!, owner: "wards" as const };
    const here = { ...row, movement: { ...row.movement, acceptedUnitId: "ward-a", referredUnitIds: ["ward-b"] } };
    expect(waitsOnWards(here, new Set(["ward-a"]))).toBe(true);
    expect(waitsOnWards(here, new Set(["ward-b"]))).toBe(false);
    expect(waitsOnWards({ ...here, owner: "transport" as never }, new Set(["ward-a"]))).toBe(false);
  });
});

describe("N-08: the band bar's counts add up", () => {
  it("counts the people in no band, so bands plus unrecorded is everyone on the tile", () => {
    const mixed = rows.map((row, index) =>
      index === 0 ? { ...row, waited: 0, arrivalNotRecorded: true as const } : row,
    );
    expect(unrecordedCount(mixed)).toBe(unrecordedCount(rows) + (rows[0]!.arrivalNotRecorded ? 0 : 1));
    for (const tile of ownerTiles(mixed)) {
      expect(tile.bands.reduce((sum, n) => sum + n, 0) + tile.unrecorded).toBe(tile.rows.length);
    }
  });
});
