// PJ-20 (D-766): a notice says which patient it is about, looked up when it is drawn, and only
// through records the desk already holds. Synthetic data only.
import { describe, expect, it } from "vitest";

import {
  NOTICE_PATIENT_NOT_SHOWN,
  noticeTextForDesk,
  resolveSubjectPatient,
  type PatientLookup,
} from "@/components/ward-management/ward-patient-resolver";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";

const seed = seedWardFlowState();
const movement = seed.movements.find((candidate) => resolveSubjectPatient(candidate, seed).patient)!;
const patient = resolveSubjectPatient(movement, seed).patient!;
const read = (notice: Parameters<typeof noticeTextForDesk>[0], lookup: PatientLookup) =>
  noticeTextForDesk(notice, (subject) => resolveSubjectPatient(subject, lookup));

describe("a notice names its patient (PJ-20, D-766)", () => {
  it("adds the UMRN when the stored words name nobody", () => {
    expect(read({ sentence: "Transport was cancelled.", about: { movementId: movement.id } }, seed)).toBe(
      `Transport was cancelled. (${patient.umrn})`,
    );
  });

  it("does not repeat a UMRN the words already carry", () => {
    const text = read({ sentence: `Bed released for ${movement.id}.`, about: { movementId: movement.id } }, seed);
    expect(text).toBe(`Bed released for ${patient.umrn}.`);
  });

  it("names a person whose UMRN is still to be allocated", () => {
    const patients = seed.patients.map((each) => (each.id === patient.id ? { ...each, umrn: "" } : each));
    const text = read({ sentence: "Clearance changed.", about: { movementId: movement.id } }, { ...seed, patients });
    expect(text).toBe(`Clearance changed. (${patient.familyName}, ${patient.givenName})`);
  });

  it("tells a desk that cannot see the patient so, with no name, UMRN or record number", () => {
    const hidden = { patients: [], referrals: [], movements: [] };
    for (const sentence of ["Transport was cancelled.", `Bed released for ${movement.id}.`]) {
      const text = read({ sentence, about: { movementId: movement.id } }, hidden);
      expect(text).toContain(NOTICE_PATIENT_NOT_SHOWN);
      for (const secret of [patient.umrn, patient.familyName, patient.givenName, movement.id, "UMRN not recorded"])
        expect(text).not.toContain(secret);
    }
  });

  it("leaves a notice about no patient alone", () => {
    expect(read({ sentence: "Ward reopened.", about: {} }, seed)).toBe("Ward reopened.");
  });
});
