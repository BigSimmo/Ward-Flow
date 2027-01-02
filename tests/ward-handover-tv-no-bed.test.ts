import { describe, expect, it } from "vitest";

import { wardClinicalRows } from "@/components/ward-management/bed-meeting/tv-clinical-derivations";
import { needsWatching } from "@/components/ward-management/handover/needs-watching";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { staysWithNoBed } from "@/components/ward-management/ward-ready-bed-numbers";

describe("a person checked in without a bed (audit 29)", () => {
  it("is never shown in a bed on Handover or the ward TV", () => {
    const state = seedWardFlowState();
    const { admissions, bedReleases, leaveBeds, movements, referrals, patients } = state;
    const unit = state.units.find((item) => admissions.some((s) => s.unitId === item.id && s.state === "occupied"))!;
    const template = admissions.find((stay) => stay.unitId === unit.id && stay.state === "occupied")!;
    // More people than beds, each on constant observation, so the last of them have no bed.
    const extra = Array.from(
      { length: unit.beds },
      (_, index) =>
        ({
          ...template,
          id: `EXTRA-${String(index).padStart(2, "0")}`,
          bedNumber: undefined,
          movementId: null,
          referralId: null,
          patientId: `EXTRA-PATIENT-${index}`,
          observation: { level: "arms_length" } as unknown as (typeof admissions)[number]["observation"],
          arrivedAt: NOW_ANCHOR,
        }) as unknown as typeof template,
    );
    const stays = [...admissions.filter((stay) => stay.unitId === unit.id), ...extra];
    const noBed = staysWithNoBed(unit, stays, bedReleases, leaveBeds, movements, referrals);
    expect(noBed.size).toBeGreaterThan(0);

    const watching = needsWatching({
      stays,
      rows: [],
      units: [unit],
      leaveBeds,
      movements,
      patients,
      referrals,
      bedReleases,
      now: NOW_ANCHOR,
      thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
    });
    const rows = wardClinicalRows({
      unit,
      admissions: stays,
      leaveBeds,
      bedReleases,
      movements,
      patients,
      referrals,
      now: NOW_ANCHOR,
      nameOf: (subject) => subject.id,
    });
    for (const id of noBed) {
      expect(rows.find((row) => row.key === id)?.bed).toBe("No bed");
    }
    expect(watching.filter((row) => row.place === "No bed recorded")).toHaveLength(
      [...noBed].filter((id) => extra.some((stay) => stay.id === id)).length,
    );
  });
});
