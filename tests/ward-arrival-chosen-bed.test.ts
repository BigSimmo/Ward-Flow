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

/*
 * MR-21, D-808 (Josh, 1 Jan 2027): when no bed is ready, check-in records no bed. The person shows as
 * arrived and waiting for a bed until the ward places them, and the counts still include them.
 */
describe("MR-21: no bed ready at check-in", () => {
  const full: WardFlowState = {
    ...seed,
    units: seed.units.map((candidate) =>
      candidate.id === unitId
        ? {
            ...candidate,
            isClosed: false,
            empty: { ...candidate.empty, value: 0 },
            allocatable: { ...candidate.allocatable, value: 0 },
          }
        : candidate,
    ),
  };
  const before = full.units.find((candidate) => candidate.id === unitId)!;
  const after = wardFlowReducer(full, {
    type: "PATIENT_ARRIVED",
    role: "ward",
    now: NOW_ANCHOR,
    actingUnitId: unitId,
    movementId: movement.id,
  } as WardFlowEvent);
  const stay = after.admissions.find((candidate) => candidate.movementId === movement.id);
  const journey = after.movements.find((candidate) => candidate.id === movement.id)!;
  const ward = after.units.find((candidate) => candidate.id === unitId)!;

  it("records the arrival with no bed number, waiting for a bed", () => {
    expect(after.rejections.length).toBe(full.rejections.length);
    expect(stay).toMatchObject({ state: "occupied", unitId });
    expect(stay?.bedNumber).toBeUndefined();
    expect(journey.stage).toBe("arrived");
    expect(journey.blocker).toBe("Arrived — Bed Turnaround");
  });

  it("keeps the person in view: counted on the ward and listed as on the ward without a bed", () => {
    expect(ward.empty.value).toBe(before.empty.value);
    expect(ward.allocatable.value).toBe(before.allocatable.value);
    expect(
      after.admissions.filter((candidate) => candidate.unitId === unitId && candidate.state === "occupied").length,
    ).toBe(
      full.admissions.filter((candidate) => candidate.unitId === unitId && candidate.state === "occupied").length + 1,
    );
    expect(staysWithoutBed([stay!], unitId, [{ bedNumber: 1, status: "occupied" } as BedItem])).toEqual([stay]);
  });

  it("lets the ward then place them in a bed", () => {
    const free = numbers.find(
      (bed) =>
        !after.admissions.some(
          (other) => other.unitId === unitId && other.bedNumber === bed && ["occupied", "pulled"].includes(other.state),
        ),
    );
    expect(free).toBeDefined();
    const placed = wardFlowReducer(after, {
      type: "PLACE_IN_BED",
      role: "ward",
      now: NOW_ANCHOR + 60_000,
      admissionId: stay!.id,
      actingUnitId: unitId,
      bedNumber: free!,
    } as WardFlowEvent);
    expect(placed.rejections.length).toBe(after.rejections.length);
    expect(placed.admissions.find((candidate) => candidate.id === stay!.id)?.bedNumber).toBe(free);
  });
});

describe("MR-21: a bed held before the ward closed is still used (D-808)", () => {
  it("seats the person in their still-free held bed when the ward has closed since", () => {
    const lowest = stayOf(arrive())!.bedNumber!;
    const closed: WardFlowState = {
      ...world,
      units: world.units.map((candidate) =>
        candidate.id === unitId
          ? { ...candidate, isClosed: true, allocatable: { ...candidate.allocatable, value: 0 } }
          : candidate,
      ),
      movements: world.movements.map((candidate) =>
        candidate.id === movement.id ? { ...candidate, heldBedNumber: lowest } : candidate,
      ),
    };
    const after = wardFlowReducer(closed, {
      type: "PATIENT_ARRIVED",
      role: "ward",
      now: NOW_ANCHOR,
      actingUnitId: unitId,
      movementId: movement.id,
    } as WardFlowEvent);
    expect(after.rejections.length).toBe(closed.rejections.length);
    expect(stayOf(after)?.bedNumber).toBe(lowest);
  });
});
