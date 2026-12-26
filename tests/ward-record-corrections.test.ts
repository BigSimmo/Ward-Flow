import { describe, expect, it } from "vitest";

import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/*
 * Josh, 26 Dec 2026: "Identity, discharge, left ward. The recording desk or coordinator can correct
 * these. The old entry stays, marked Corrected." Synthetic people only.
 */
const now = NOW_ANCHOR;
const seed = seedWardFlowState();
const saved = (state: WardFlowState) => JSON.parse(JSON.stringify(state)) as WardFlowState;
const refusal = (before: WardFlowState, after: WardFlowState) =>
  after.rejections.length > before.rejections.length ? after.rejections.at(-1)?.reason : undefined;

describe("A departure recorded in error (R2-14-7)", () => {
  const leave = (state: WardFlowState, stay: { id: string; unitId: string }) =>
    wardFlowReducer(state, {
      type: "RECORD_LEAVING",
      role: "ward",
      now,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
      leavingDestination: "discharged-to-the-community",
      bedReadyNow: true,
    });
  // A stay whose departure leaves exactly one more empty bed, with a bed number to be given away.
  const person = seed.admissions.find(
    (stay) =>
      stay.state === "occupied" && stay.bedNumber !== undefined && refusal(seed, leave(seed, stay)) === undefined,
  )!;
  const left = leave(seed, person);
  const correct = (over: Partial<Extract<WardFlowEvent, { type: "CORRECT_DEPARTURE" }>> = {}): WardFlowEvent => ({
    type: "CORRECT_DEPARTURE",
    role: "ward",
    now: now + 60,
    admissionId: person.id,
    actingUnitId: person.unitId,
    ...over,
  });
  const unitOf = (state: WardFlowState) => state.units.find((unit) => unit.id === person.unitId)!;

  it("puts the person back in the bed and keeps the departure, marked Corrected", () => {
    const next = wardFlowReducer(left, correct());
    expect(refusal(left, next)).toBeUndefined();
    const stay = next.admissions.find((candidate) => candidate.id === person.id)!;
    expect(stay).toMatchObject({ state: "occupied", leftAt: null, bedNumber: person.bedNumber });
    expect(stay.departureCorrections).toEqual([{ at: now + 60, by: "ward", leftAt: now }]);
    expect(unitOf(next).empty.value).toBe(unitOf(seed).empty.value);
    expect(unitOf(next).sexMix).toEqual(unitOf(seed).sexMix);
    expect(
      next.bedReleases.filter((release) => release.admissionId === person.id && release.state === "discharged"),
    ).toEqual([]);
    expect(isValidStoredWardFlowState(saved(next))).toBe(true);
  });

  it("is refused once the bed has been given to someone else, or from another ward", () => {
    const taken: WardFlowState = {
      ...left,
      admissions: [...left.admissions, { ...person, id: "ADM-SYN-NEXT", patientId: null }],
    };
    expect(refusal(taken, wardFlowReducer(taken, correct()))).toContain("given to someone else");
    expect(refusal(left, wardFlowReducer(left, correct({ actingUnitId: "SOME-OTHER-WARD" })))).toBeDefined();
    expect(refusal(seed, wardFlowReducer(seed, correct()))).toBe("This person is not recorded as having left");
  });
});

describe("Saved identity details (R2-14-6)", () => {
  const [person, other] = seed.patients.filter((patient) => patient.umrn !== "");
  const correct = (over: Partial<Extract<WardFlowEvent, { type: "CORRECT_PATIENT_IDENTITY" }>>): WardFlowEvent => ({
    type: "CORRECT_PATIENT_IDENTITY",
    role: "coordinator",
    now,
    patientId: person.id,
    umrn: person.umrn,
    givenName: person.givenName,
    familyName: person.familyName,
    dateOfBirth: person.dateOfBirth,
    ...over,
  });

  it("corrects the details and keeps only what was replaced", () => {
    const next = wardFlowReducer(seed, correct({ familyName: "Exampleton", dateOfBirth: "1981-02-03" }));
    expect(refusal(seed, next)).toBeUndefined();
    const record = next.patients.find((patient) => patient.id === person.id)!;
    expect(record).toMatchObject({ familyName: "Exampleton", dateOfBirth: "1981-02-03", umrn: person.umrn });
    expect(record.identityCorrections).toEqual([
      { at: now, by: "coordinator", familyName: person.familyName, dateOfBirth: person.dateOfBirth },
    ]);
    expect(isValidStoredWardFlowState(saved(next))).toBe(true);
  });

  it("keeps the duplicate-record check and refuses a blank or unchanged entry", () => {
    const say = (over: Parameters<typeof correct>[0]) => refusal(seed, wardFlowReducer(seed, correct(over)));
    expect(say({ umrn: other.umrn.toLowerCase() })).toBe("This UMRN is already on file.");
    expect(say({ umrn: "" })).toBe("Type the UMRN");
    expect(say({ givenName: " " })).toBe("Type a given and a family name");
    expect(say({ dateOfBirth: "2999-01-01" })).toContain("real date of birth");
    expect(say({})).toBe("Nothing has changed");
  });

  it("is the recording desk's or the coordinator's: a desk that did not record them is refused", () => {
    const ward = { kind: "ward" as const, placeId: seed.units[0].id };
    const mine = { ...seed, patients: seed.patients.map((p) => ({ ...p, registrationScope: ward })) };
    const own = correct({ role: "ward", familyName: "Exampleton", registrationScope: ward });
    expect(refusal(mine, wardFlowReducer(mine, own))).toBeUndefined();
    const elsewhere = { ...ward, placeId: seed.units[1].id };
    const other = correct({ role: "ward", familyName: "Exampleton", registrationScope: elsewhere });
    expect(refusal(mine, wardFlowReducer(mine, other))).toContain("Only the desk that recorded this person");
    const unscoped = { ...seed, patients: seed.patients.map((p) => ({ ...p, registrationScope: undefined })) };
    expect(refusal(unscoped, wardFlowReducer(unscoped, correct({ role: "ward", familyName: "Exampleton" })))).toContain(
      "Only the desk that recorded this person",
    );
  });
});
