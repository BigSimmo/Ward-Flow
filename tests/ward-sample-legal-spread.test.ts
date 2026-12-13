import { describe, expect, it } from "vitest";
import { generatedOccupantPatients, wardAdmissions } from "@/components/ward-management/ward-admissions-seed";
import { sampleOccupantLegalStatus } from "@/components/ward-management/ward-sample-legal-status";
import { unitAuthorisation } from "@/components/ward-management/ward-authorisation";

/*
 * D-439 (MIND-8, Josh 13 Dec 2026): the synthetic sample shows both voluntary and involuntary legal
 * status, so legal-status chips and the transport pre-fill can be seen behaving both ways. The mix is
 * deterministic, and no generated involuntary stay sits on a ward not authorised for one.
 */
describe("the sample's legal status spread (D-439)", () => {
  it("steps through a fixed cycle, and only an authorised ward takes an involuntary occupant", () => {
    expect([0, 1, 2, 3, 4, 5].map((index) => sampleOccupantLegalStatus(index, true))).toEqual([
      "Involuntary inpatient",
      "Voluntary",
      "Voluntary",
      "Involuntary inpatient",
      "Voluntary",
      "Involuntary inpatient",
    ]);
    expect(sampleOccupantLegalStatus(0, false)).toBe("Voluntary");
  });

  it("gives every generated occupant a status, both kinds present, the same on every build", () => {
    const statuses = generatedOccupantPatients.map((patient) => patient.legalStatus);
    expect(statuses.every((status) => status === "Voluntary" || status === "Involuntary inpatient")).toBe(true);
    expect(statuses).toContain("Voluntary");
    expect(statuses).toContain("Involuntary inpatient");
    expect(generatedOccupantPatients.map((patient) => patient.legalStatus)).toEqual(statuses);
  });

  it("keeps involuntary occupants on register wards, with no confirmed discharge", () => {
    for (const patient of generatedOccupantPatients) {
      if (patient.legalStatus !== "Involuntary inpatient") continue;
      const stay = wardAdmissions.find((admission) => admission.patientId === patient.id);
      expect(stay, `${patient.id} has a stay`).toBeDefined();
      expect(unitAuthorisation({ id: stay!.unitId }), `${patient.id} is on a register ward`).toBe("on_register");
      expect(stay!.state).toBe("occupied");
      expect(stay!.dischargeConfirmedAt).toBeNull();
    }
  });
});
