import { describe, expect, it } from "vitest";

import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { arrivalRecordedWords } from "@/components/ward-management/ward/ward-coming-and-going-rows";
import { bedAtCheckIn, staysWithoutBed } from "@/components/ward-management/ward/ward-bed-at-check-in";
import type { BedItem } from "@/components/ward-management/ward/ward-bed-tone";

/* MR-21: check-in with no bed pulled puts the person in the bed the ward chose. Synthetic records only. */
const seed = seedWardFlowState();
const movement = seed.movements.find(
  (candidate) =>
    !candidate.closure &&
    candidate.stage === "moving" &&
    candidate.transport?.collectedAt !== undefined &&
    candidate.admissionId === undefined &&
    candidate.acceptedUnitId !== undefined,
)!;
const unitId = movement.acceptedUnitId!;
const world: WardFlowState = {
  ...seed,
  units: seed.units.map((unit) =>
    unit.id === unitId
      ? {
          ...unit,
          isClosed: false,
          empty: { ...unit.empty, value: Math.max(3, unit.empty.value) },
          allocatable: { ...unit.allocatable, value: Math.max(3, unit.allocatable.value) },
        }
      : unit,
  ),
};
const unit = world.units.find((candidate) => candidate.id === unitId)!;
const numbers = Array.from({ length: unit.beds }, (_, index) => index + 1);
const arrive = (bedNumber?: number) =>
  wardFlowReducer(world, {
    type: "PATIENT_ARRIVED",
    role: "ward",
    now: NOW_ANCHOR,
    actingUnitId: unitId,
    movementId: movement.id,
    ...(bedNumber === undefined ? {} : { bedNumber }),
  } as WardFlowEvent);
const stayOf = (state: WardFlowState) => state.admissions.find((stay) => stay.movementId === movement.id);

describe("MR-21: the bed at check-in", () => {
  it("seats the person in the bed the ward chose, not the lowest free one", () => {
    const lowest = stayOf(arrive())!.bedNumber;
    const chosen = numbers.find((bed) => bed !== lowest && stayOf(arrive(bed)) !== undefined)!;
    expect(chosen).toBeDefined();
    const after = arrive(chosen);
    expect(after.rejections.length).toBe(world.rejections.length);
    expect(stayOf(after)?.bedNumber).toBe(chosen);
  });

  it("refuses a taken bed and one the ward does not have, and records no arrival", () => {
    const taken = world.admissions.find(
      (stay) => stay.unitId === unitId && stay.state === "occupied" && stay.bedNumber !== undefined,
    )?.bedNumber;
    for (const bed of [taken, unit.beds + 1]) {
      if (bed === undefined) continue;
      const after = arrive(bed);
      expect(after.rejections.length).toBe(world.rejections.length + 1);
      expect(stayOf(after)).toBeUndefined();
    }
  });

  const bed = (over: Partial<BedItem>): BedItem => ({ bedNumber: 1, status: "ready", ...over }) as BedItem;

  it("asks for a bed only when none is pulled and one is ready", () => {
    expect(bedAtCheckIn(movement, [bed({})])).toEqual({ kind: "choose" });
    expect(bedAtCheckIn(movement, [bed({ heldFor: "Someone else" })])).toEqual({ kind: "none" });
    expect(bedAtCheckIn(movement, [bed({ bedNumber: 7, status: "incoming", movementId: movement.id })])).toEqual({
      kind: "pulled",
      bedNumber: 7,
    });
  });

  it("names the chosen bed in the arrival message", () => {
    expect(arrivalRecordedWords("Gianna", movement, [], 7)).toBe("Gianna arrived in Bed 07");
  });

  it("lists a checked-in person whom no bed shows", () => {
    const after = arrive();
    const stay = stayOf(after)!;
    expect(staysWithoutBed([stay], unitId, [bed({ status: "closed" })])).toEqual([stay]);
    expect(staysWithoutBed([stay], unitId, [bed({ status: "occupied", admissionId: stay.id })])).toEqual([]);
  });
});
