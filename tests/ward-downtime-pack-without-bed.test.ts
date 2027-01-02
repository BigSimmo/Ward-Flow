import { describe, expect, it } from "vitest";

import { downtimePack } from "@/components/ward-management/reports/downtime-pack";
import { wardStaysWithoutBed } from "@/components/ward-management/ward-bed-list-pack-rows";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

describe("downtime pack: people on the ward without a bed (MR-21)", () => {
  it("names a stay that no bed in the ward's list shows", () => {
    const state = seedWardFlowState();
    const unit = state.units.find((item) =>
      state.admissions.some((stay) => stay.unitId === item.id && stay.state === "occupied"),
    )!;
    const template = state.admissions.find((stay) => stay.unitId === unit.id && stay.state === "occupied")!;
    // One more person than the ward has beds, so at least one has no bed to be shown in.
    const extra = Array.from(
      { length: unit.beds + 1 },
      (_, index) =>
        ({
          ...template,
          id: `EXTRA-${index}`,
          bedNumber: undefined,
          movementId: undefined,
        }) as unknown as typeof template,
    );
    const admissions = [...state.admissions, ...extra];
    const inputs = {
      admissions,
      bedReleases: state.bedReleases,
      leaveBeds: state.leaveBeds,
      movements: state.movements,
      now: NOW_ANCHOR,
      dayZero: new Date("2027-01-02T00:00:00+08:00"),
      resolvePatientIdentity: () => ({ name: "Synthetic person", umrn: undefined }),
      thresholds: undefined,
    };
    const without = wardStaysWithoutBed({ ...inputs, unit } as never);
    expect(without.length).toBeGreaterThan(0);

    const pack = downtimePack({
      ...state,
      admissions,
      bedUnits: [unit],
      now: NOW_ANCHOR,
      identify: (subject) => subject.id,
      withoutBed: () => without,
    });
    expect(pack.wards[0]!.withoutBed?.map((line) => line.person)).toEqual(without.map((stay) => stay.id));
  });
});
