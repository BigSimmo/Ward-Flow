import { describe, expect, it } from "vitest";

import { bedStates, networkNamedHolds } from "@/components/ward-management/ward-bed-states";
import { wardBedItems } from "@/components/ward-management/ward-bed-list-pack-rows";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { readyBedNumbers } from "@/components/ward-management/ward/ward-ready-bed-numbers";

const state = seedWardFlowState();
const { admissions, bedReleases, leaveBeds, movements, referrals } = state;

const boardBeds = (unit: (typeof state.units)[number]) =>
  wardBedItems({
    unit,
    admissions,
    bedReleases,
    leaveBeds,
    movements,
    now: NOW_ANCHOR,
    dayZero: new Date("2027-01-02T00:00:00+08:00"),
    criteriaLedOn: false,
    patients: state.patients,
    resolvePatientIdentity: () => ({ formalName: "Synthetic person" }) as never,
    wardReferralInbox: () => [],
  });

describe("Close a bed offers and accepts only beds the board shows as Ready", () => {
  it("reads the same Ready numbers as the ward board, on every ward", () => {
    for (const unit of state.units) {
      const board = boardBeds(unit)
        .filter((bed) => bed.status === "ready" && !bed.heldFor)
        .map((bed) => bed.bedNumber);
      expect(
        [...readyBedNumbers(unit, admissions, bedReleases, leaveBeds, movements, [])].sort((a, b) => a - b),
        unit.id,
      ).toEqual(board);
    }
  });

  it("refuses a bed already shown Closed, so the ready bed stays", () => {
    const found = state.units.flatMap((unit) => {
      const beds = boardBeds(unit);
      const closed = beds.find((bed) => bed.status === "closed");
      return closed && beds.some((bed) => bed.status === "ready" && !bed.heldFor)
        ? [{ unit, bed: closed.bedNumber }]
        : [];
    })[0]!;
    const ready = () =>
      bedStates(found.unit, admissions, bedReleases, leaveBeds, networkNamedHolds(movements, referrals)).ready;
    const before = ready();
    const next = wardFlowReducer(state, {
      type: "SET_BED_CLOSED",
      role: "ward",
      now: NOW_ANCHOR,
      unitId: found.unit.id,
      actingUnitId: found.unit.id,
      bedNumber: found.bed,
      closed: true,
    });
    expect(next.units.find((unit) => unit.id === found.unit.id)!.closedBeds ?? []).toHaveLength(0);
    expect(next.rejections.at(-1)?.reason).toContain("is not Ready");
    expect(ready()).toBe(before);
  });
});
