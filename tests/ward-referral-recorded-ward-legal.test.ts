// D-562 item 9: the sending ward is offered the legal answer already on record to confirm. Synthetic only.
import { describe, expect, it } from "vitest";

import { recordedSendingWardLegal } from "@/components/ward-management/referrals/referral-record-prefill";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { Movement } from "@/components/ward-management/ward-model";
import type { Patient } from "@/components/ward-management/ward-patients";

const stay = {
  id: "AD-1",
  unitId: "U1",
  patientId: "P1",
  state: "occupied",
  movementId: "WF-1",
} as unknown as Admission;
// The stay is matched to the person through the shared resolver (D-14), so the synthetic person is on file.
const patients = [{ id: "P1", givenName: "Alex", familyName: "Testperson", umrn: "UM100001" }] as unknown as Patient[];
const movement = (over: Partial<Movement>) =>
  ({ id: "WF-1", legalStatus: "Involuntary inpatient", ...over }) as Movement;

function offered(over: Partial<Movement>, now = 1000) {
  return recordedSendingWardLegal(
    "U1",
    "P1",
    { admissions: [stay], movements: [movement(over)], patients, referrals: [] },
    now,
  );
}

describe("recordedSendingWardLegal", () => {
  it("offers the stay's current form", () => {
    expect(offered({ legalForm: { code: "6A" } as Movement["legalForm"] })).toBe("Form 6A");
  });

  it("offers Voluntary when that is what is recorded, and nothing for a status without a form", () => {
    expect(offered({ legalStatus: "Voluntary" })).toBe("Voluntary");
    expect(offered({})).toBeUndefined();
  });

  it("offers no form whose typed end time has passed", () => {
    expect(offered({ legalForm: { code: "6A", dueAt: 500 } as Movement["legalForm"] })).toBeUndefined();
  });

  it("offers nothing for a person who is not in a bed on that ward", () => {
    expect(
      recordedSendingWardLegal("U2", "P1", { admissions: [stay], movements: [], patients: [], referrals: [] }, 0),
    ).toBeUndefined();
  });
});
