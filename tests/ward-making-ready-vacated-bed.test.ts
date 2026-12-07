import { describe, expect, it } from "vitest";

import { bedStates } from "@/components/ward-management/ward-bed-states";
import { bedIsOccupied } from "@/components/ward-management/ward-admissions";
import { demoDayZero } from "@/components/ward-management/ward-clock";
import { seedWardFlowStateAt } from "@/components/ward-management/ward-flow-reducer";
import type { BedRelease } from "@/components/ward-management/ward-model";
import { createPatientResolver } from "@/components/ward-management/ward-patient-resolver";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { wardStaySeats } from "@/components/ward-management/ward/ward-bed-layout";
import { wardBedRoster } from "@/components/ward-management/ward/ward-screen-derivations";

/**
 * CARE-2: after a discharge the "Making ready" marker lands on the bed the discharged stay vacated,
 * found through the roster's own seat derivation (the stay records no bed number), not on the
 * lowest ready bed. Synthetic seed data only.
 */
describe("wardBedRoster: the Making ready marker", () => {
  it("sits on the vacated bed, not on the lowest ready bed", () => {
    const seed = seedWardFlowStateAt(0);
    const unit = seed.units.find((row) => row.id === "fsh-adult-secure")!;
    const current = seed.admissions.filter((row) => row.unitId === unit.id && bedIsOccupied(row));
    // Seats come from arrival order alone, so the last arrival holds the highest occupied seat.
    current.forEach((row) => {
      delete row.bedNumber;
      delete row.bedKind;
    });
    const leaver = [...current].sort((a, b) => (b.arrivedAt ?? 0) - (a.arrivedAt ?? 0))[0]!;
    const seatOfLeaver = wardStaySeats(unit, seed.admissions).get(leaver.id)!;
    // An earlier arrival has also left, with no release, so a lower bed is plainly free as well.
    const earlier = [...current].sort((a, b) => (a.arrivedAt ?? 0) - (b.arrivedAt ?? 0))[0]!;
    const admissions = seed.admissions.map((row) =>
      row.id === leaver.id || row.id === earlier.id ? { ...row, state: "departed" as const, leftAt: NOW_ANCHOR } : row,
    );
    const release: BedRelease = {
      ...seed.bedReleases[0]!,
      id: "WR-CARE2",
      unitId: unit.id,
      admissionId: leaver.id,
      state: "discharged",
      waitingOn: null,
      blocker: null,
      blockedBy: null,
      preparing: true,
      preparationNote: null,
    };
    const bedReleases = [...seed.bedReleases.filter((row) => row.id !== release.id), release];
    const { bedsList } = wardBedRoster({
      unit,
      unitLeaveBeds: seed.leaveBeds.filter((bed) => bed.unitId === unit.id),
      admissions,
      bedReleases,
      states: bedStates(unit, admissions, bedReleases, seed.leaveBeds, []),
      accepted: [],
      movements: seed.movements,
      resolvePatientIdentity: createPatientResolver(seed),
      now: NOW_ANCHOR,
      criteriaLedOn: false,
      patients: seed.patients,
      plannedAdmissions: seed.plannedAdmissions,
      dayZero: demoDayZero(new Date("2026-10-19T00:00:00Z")),
      wardReferralInbox: () => [],
    });
    const making = bedsList.filter((bed) => bed.preparing);
    const freeNumbers = bedsList.filter((bed) => bed.status === "ready").map((bed) => bed.bedNumber);
    expect(making).toHaveLength(1);
    expect(making[0]!.preparingReleaseId).toBe("WR-CARE2");
    // The test only proves something if the vacated seat is not simply the lowest free bed.
    expect(Math.min(...freeNumbers)).toBeLessThan(seatOfLeaver);
    expect(making[0]!.bedNumber).toBe(seatOfLeaver);
  });
});
