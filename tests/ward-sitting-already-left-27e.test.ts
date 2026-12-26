import { describe, expect, it } from "vitest";

import { ALREADY_LEFT_REASONS } from "../src/components/ward-management/ward-clinical-reasons";
import { INVOLUNTARY_DEPARTURE_NEXT_STEP } from "../src/components/ward-management/ward-discharge-records";
import { seedWardFlowState, wardFlowReducer } from "../src/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

/**
 * Clinical sitting 26 Dec 2026, Q27e: the stop on discharging an involuntary person stays. Someone
 * who has already left can still be recorded, with a reason picked from the list.
 */
describe("recording an involuntary person who has already left", () => {
  const seed = seedWardFlowState();
  const admission = seed.admissions.find((each) => {
    const patient = seed.patients.find((candidate) => candidate.id === each.patientId);
    return each.state === "occupied" && patient?.legalStatus === "Involuntary inpatient";
  })!;
  const leave = (alreadyLeftReason?: string) =>
    wardFlowReducer(seed, {
      type: "RECORD_LEAVING",
      role: "ward",
      now: NOW_ANCHOR,
      admissionId: admission.id,
      actingUnitId: admission.unitId,
      leavingDestination: "discharged-to-the-community",
      ...(alreadyLeftReason === undefined ? {} : { alreadyLeftReason: alreadyLeftReason as never }),
    });

  it("still stops without a reason, and says where the paper is recorded", () => {
    const after = leave();
    expect(after.admissions).toEqual(seed.admissions);
    expect(after.rejections.at(-1)!.reason).toMatch(/involuntary/u);
    expect(INVOLUNTARY_DEPARTURE_NEXT_STEP).toMatch(/My ward, under Going to/u);
  });

  it("refuses a reason that is not on the list", () => {
    const after = leave("Went home");
    expect(after.admissions).toEqual(seed.admissions);
    expect(after.rejections).toHaveLength(seed.rejections.length + 1);
  });

  it.each(ALREADY_LEFT_REASONS)("records them as gone, keeping the reason: %s", (reason) => {
    const after = leave(reason);
    expect(after.rejections).toHaveLength(seed.rejections.length);
    expect(after.admissions.find((each) => each.id === admission.id)).toMatchObject({
      state: "departed",
      alreadyLeftReason: reason,
    });
  });
});
