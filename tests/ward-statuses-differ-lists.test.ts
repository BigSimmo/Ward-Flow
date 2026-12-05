import { describe, expect, it } from "vitest";

import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { legalStatusesDifferBothRecorded } from "@/components/ward-management/ward-stay-legal";

describe("H-32 list mark: Statuses differ needs both sources recorded and different", () => {
  it("is quiet when either side is not recorded, and when they match", () => {
    expect(legalStatusesDifferBothRecorded({ legalStatus: "Voluntary" }, { legalStatus: undefined })).toBe(false);
    expect(legalStatusesDifferBothRecorded({ legalStatus: "Voluntary" }, { legalStatus: "Not recorded" })).toBe(false);
    expect(legalStatusesDifferBothRecorded({ legalStatus: "Voluntary" }, { legalStatus: "Voluntary" })).toBe(false);
    expect(legalStatusesDifferBothRecorded(undefined, { legalStatus: "Voluntary" })).toBe(false);
  });

  it("marks two recorded, different statuses", () => {
    expect(
      legalStatusesDifferBothRecorded({ legalStatus: "Voluntary" }, { legalStatus: "Involuntary inpatient" }),
    ).toBe(true);
  });

  it("marks few demo rows, and never a Voluntary journey whose record has no status", () => {
    const seed = seedWardFlowState();
    const open = seed.movements.filter((movement) => !movement.closure);
    const marked = open.filter((movement) =>
      legalStatusesDifferBothRecorded(
        movement,
        resolveSubjectPatient(movement, { patients: seed.patients, referrals: seed.referrals }).patient,
      ),
    );
    expect(marked.length).toBeLessThan(open.length / 3);
    for (const movement of open) {
      const patient = resolveSubjectPatient(movement, { patients: seed.patients, referrals: seed.referrals }).patient;
      if (patient?.legalStatus === undefined) {
        expect(legalStatusesDifferBothRecorded(movement, patient)).toBe(false);
      }
    }
  });
});
