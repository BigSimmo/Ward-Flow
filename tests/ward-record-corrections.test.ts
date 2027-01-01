// Clinical sitting 26 Dec 2026, Q11: correcting a recorded entry. The old entry is never lost, a
// correction never reopens a bed search or brings back a released bed, and only the desk that
// recorded the entry, or the coordinator, may correct it. Synthetic seed only.
import { describe, expect, it } from "vitest";

import { GENDER_PLACEMENT_REASONS } from "@/components/ward-management/ward-change-reasons";
import { expiryRecorder } from "@/components/ward-management/ward-expiry-recorder";
import { PAPER_EXPIRY_CORRECTION_REASONS } from "@/components/ward-management/ward-model-vocabulary";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import {
  CORRECTION_CHANGED_REFUSAL,
  CORRECTION_DESK_REFUSAL,
  CORRECTION_REASON_REFUSAL,
  CORRECTION_SAME_REFUSAL,
} from "@/components/ward-management/ward-record-corrections";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { validSharedCommand } from "../backend/ward-flow/command-schemas";

const NOW = NOW_ANCHOR;
const LATER = NOW + 60;
const OPEN = "WF-001";
const PULLED = "WF-012";
const WARD = "rph-adult-secure";

const edDesk = (edId: string) => ({ desk: { role: "ed", scope: { kind: "ed", edId } } });

function apply(state: WardFlowState, event: Record<string, unknown>) {
  const next = wardFlowReducer(state, { now: LATER, ...event } as never);
  return { next, refused: next.rejections.slice(state.rejections.length).map((row) => row.reason) };
}

function run(state: WardFlowState, event: Record<string, unknown>) {
  const { next, refused } = apply(state, event);
  expect(refused).toEqual([]);
  return next;
}

const journey = (state: WardFlowState, id: string) => state.movements.find((row) => row.id === id)!;

const examined = (movementId: string, outcome: string, extra: Record<string, unknown> = {}) => ({
  type: "RECORD_EXAMINATION",
  role: "ed",
  now: NOW,
  movementId,
  outcome,
  ...extra,
});

function correct(state: WardFlowState, movementId: string, outcome: string, extra: Record<string, unknown> = {}) {
  const { examination } = journey(state, movementId);
  return {
    type: "CORRECT_EXAMINATION",
    role: "ed",
    movementId,
    expectedAt: examination!.at,
    expectedOutcome: examination!.outcome,
    outcome,
    at: examination!.at,
    reason: "Wrong option chosen",
    ...extra,
  };
}

function atPulledBed() {
  let state = seedWardFlowState();
  for (const step of [
    {
      type: "REFER_TO_UNITS",
      role: "coordinator",
      unitIds: [WARD],
      genderPlacementReason: GENDER_PLACEMENT_REASONS[0],
      genderPlacementChecked: true,
    },
    { type: "ACCEPT_IN_PRINCIPLE", role: "ward", unitId: WARD, actingUnitId: WARD },
    { type: "PULL_PATIENT", role: "ward", unitId: WARD, actingUnitId: WARD },
  ])
    state = run(state, { ...step, now: NOW, movementId: PULLED });
  return state;
}

describe("correcting an examination outcome", () => {
  it("keeps the old outcome, time and reason, and the new ones, through a save", () => {
    const state = run(seedWardFlowState(), examined(OPEN, "inpatient_order"));
    const event = correct(state, OPEN, "further_examination_ordered", {
      at: NOW - 30,
      examined: { by: "psychiatrist", at: NOW - 45 },
    });
    const next = run(state, event);
    const movement = journey(next, OPEN);
    expect(movement.examination).toMatchObject({ outcome: "further_examination_ordered", at: NOW - 30 });
    expect(movement.examinationCorrections).toEqual([
      { at: LATER, by: "ed", reason: "Wrong option chosen", previous: { at: NOW, outcome: "inpatient_order" } },
    ]);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(next)) as WardFlowState)).toBe(true);
    expect(validSharedCommand(event)).toBe(true);
  });

  it("never reopens a bed search the wrong outcome ended", () => {
    // Josh, 26 Dec 2026 (replaces D-170 item 3): only "Not going ahead" ends the search.
    const state = run(run(seedWardFlowState(), examined(OPEN, "revoked")), {
      type: "RECORD_AFTER_EXAMINATION",
      role: "ed",
      now: NOW,
      movementId: OPEN,
      decision: "not_going_ahead",
    });
    const closed = journey(state, OPEN);
    expect(closed.closure, "the outcome must have ended the search").toBeDefined();
    const next = run(state, correct(state, OPEN, "inpatient_order"));
    const after = journey(next, OPEN);
    expect(after.closure).toEqual(closed.closure);
    expect(after.stage).toBe(closed.stage);
    expect(after.examination?.outcome).toBe("inpatient_order");
    expect(after.examinationCorrections?.[0]?.previous.outcome).toBe("revoked");
    expect(next.units).toEqual(state.units);
    expect(next.admissions).toEqual(state.admissions);
  });

  it("never brings back a bed that was released after the wrong outcome", () => {
    let state = run(atPulledBed(), examined(PULLED, "revoked"));
    state = run(state, {
      type: "RELEASE_PULL",
      role: "coordinator",
      now: NOW + 1,
      movementId: PULLED,
      reason: "patient_no_longer_coming",
    });
    const next = run(state, correct(state, PULLED, "inpatient_order"));
    expect(next.units).toEqual(state.units);
    expect(next.admissions).toEqual(state.admissions);
    expect(journey(next, PULLED).closure).toEqual(journey(state, PULLED).closure);
    expect(journey(next, PULLED).admissionId).toBe(journey(state, PULLED).admissionId);
  });

  it("ends an open search when the corrected outcome ends it", () => {
    const state = run(seedWardFlowState(), examined(OPEN, "inpatient_order"));
    const next = run(state, correct(state, OPEN, "community_order"));
    expect(journey(next, OPEN).closure).toBeDefined();
    expect(journey(next, OPEN).examinationCorrections).toHaveLength(1);
    // Josh, 26 Dec 2026: "No treatment order made" waits for what happens next, then can still be corrected.
    const undecided = run(state, correct(state, OPEN, "revoked"));
    expect(journey(undecided, OPEN).closure).toBeUndefined();
    expect(journey(run(undecided, correct(undecided, OPEN, "community_order")), OPEN).closure).toBeDefined();
  });

  it("only the ED that recorded it, or the coordinator", () => {
    const from = journey(seedWardFlowState(), OPEN).originEdId!;
    const other = seedWardFlowState().movements.find((row) => row.originEdId && row.originEdId !== from)!.originEdId!;
    const state = run(seedWardFlowState(), examined(OPEN, "inpatient_order", edDesk(from)));
    expect(journey(state, OPEN).examination?.enteredBy).toEqual({ by: "ed", placeId: from });
    const wrong = correct(state, OPEN, "revoked");
    expect(apply(state, { ...wrong, ...edDesk(other) }).refused).toEqual([CORRECTION_DESK_REFUSAL]);
    expect(apply(state, { ...wrong, role: "ward", actingUnitId: WARD }).refused).toHaveLength(1);
    expect(apply(state, { ...wrong, ...edDesk(from) }).refused).toEqual([]);
    expect(apply(state, { ...wrong, role: "coordinator" }).refused).toEqual([]);

    // The coordinator recorded this one, so no ED may correct it.
    const theirs = run(seedWardFlowState(), examined(OPEN, "inpatient_order", { role: "coordinator" }));
    expect(apply(theirs, { ...correct(theirs, OPEN, "revoked"), ...edDesk(from) }).refused).toEqual([
      CORRECTION_DESK_REFUSAL,
    ]);
  });

  it("refuses no reason, no change, a future time, or an entry that has since changed", () => {
    const state = run(seedWardFlowState(), examined(OPEN, "inpatient_order"));
    const event = correct(state, OPEN, "further_examination_ordered");
    for (const [change, reason] of [
      [{ reason: "because" }, CORRECTION_REASON_REFUSAL],
      [{ outcome: "inpatient_order" }, CORRECTION_SAME_REFUSAL],
      [{ at: LATER + 1 }, "The time it happened cannot be later than now. Check the date and time."],
      [{ expectedAt: NOW - 1 }, CORRECTION_CHANGED_REFUSAL],
    ] as const) {
      const { next, refused } = apply(state, { ...event, ...change });
      expect(refused).toEqual([reason]);
      expect(journey(next, OPEN)).toEqual(journey(state, OPEN));
    }
  });
});

describe("correcting seclusion, restraint and incident entries", () => {
  function setup() {
    const state = seedWardFlowState();
    const stay = state.admissions.find((admission) => admission.state === "occupied")!;
    const ward = { role: "ward", unitId: stay.unitId, actingUnitId: stay.unitId };
    const started = run(state, {
      type: "RECORD_RESTRICTIVE_PRACTICE_START",
      ...ward,
      admissionId: stay.id,
      practice: "seclusion",
      startedAt: LATER - 40,
    });
    const recordOf = (from: WardFlowState) => from.units.find((unit) => unit.id === stay.unitId)!.restrictivePractice!;
    return { started, ward, recordOf, episodeId: recordOf(started).episodes.at(-1)!.id };
  }

  it("keeps the old times, and cannot put a finished seclusion back in use", () => {
    const { started, ward, recordOf, episodeId } = setup();
    const ended = run(started, {
      type: "RECORD_RESTRICTIVE_PRACTICE_END",
      ...ward,
      episodeId,
      endedAt: LATER - 10,
    });
    const event = {
      type: "CORRECT_RESTRICTIVE_PRACTICE",
      ...ward,
      episodeId,
      expectedStartedAt: LATER - 40,
      expectedEndedAt: LATER - 10,
      practice: "seclusion",
      startedAt: LATER - 50,
      endedAt: LATER - 5,
      reason: "Checked against the paper form",
    };
    const next = run(ended, event);
    const episode = recordOf(next).episodes.find((row) => row.id === episodeId)!;
    expect(episode).toMatchObject({ startedAt: LATER - 50, endedAt: LATER - 5 });
    expect(episode.corrections?.[0]).toMatchObject({
      reason: "Checked against the paper form",
      previous: { practice: "seclusion", startedAt: LATER - 40, endedAt: LATER - 10 },
    });
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(next)) as WardFlowState)).toBe(true);
    expect(validSharedCommand(event)).toBe(true);

    expect(apply(ended, { ...event, endedAt: undefined }).refused).toEqual([
      "The end time cannot be removed. Type the corrected end time.",
    ]);
    expect(apply(started, { ...event, expectedEndedAt: null }).refused).toEqual(["Record when it ended first."]);
    expect(apply(ended, { ...event, endedAt: LATER - 60 }).refused).toEqual([
      "The end time cannot be before the start time",
    ]);
  });

  it("only that ward, or the coordinator", () => {
    const { started, ward, episodeId } = setup();
    const other = started.units.find((unit) => unit.id !== ward.unitId)!.id;
    const event = {
      type: "CORRECT_RESTRICTIVE_PRACTICE",
      ...ward,
      episodeId,
      expectedStartedAt: LATER - 40,
      expectedEndedAt: null,
      practice: "seclusion",
      startedAt: LATER - 45,
      reason: "Typing mistake",
    };
    expect(apply(started, { ...event, actingUnitId: other }).refused).toHaveLength(1);
    expect(apply(started, { ...event, role: "coordinator", actingUnitId: undefined }).refused).toEqual([]);
  });

  it("corrects an incident's kind and time, keeping the old ones", () => {
    const { started, ward, recordOf } = setup();
    const recorded = run(started, { type: "RECORD_WARD_INCIDENT", ...ward, category: "fall", at: LATER - 20 });
    const incident = recordOf(recorded).incidents.at(-1)!;
    const event = {
      type: "CORRECT_WARD_INCIDENT",
      ...ward,
      incidentId: incident.id,
      expectedAt: LATER - 20,
      category: "medication",
      at: LATER - 25,
      reason: "Wrong option chosen",
    };
    const next = run(recorded, event);
    expect(recordOf(next).incidents.find((row) => row.id === incident.id)).toMatchObject({
      category: "medication",
      at: LATER - 25,
      corrections: [{ previous: { category: "fall", at: LATER - 20 } }],
    });
    expect(validSharedCommand(event)).toBe(true);
  });
});

describe("correcting a form's end time", () => {
  it("only the desk that typed it, or the coordinator, and every earlier time is kept", () => {
    const seed = seedWardFlowState();
    const base = seed.movements.find(
      (row) => row.originEdId && row.closure === undefined && row.legalForm && row.legalForm.dueAt === undefined,
    )!;
    const ed = base.originEdId!;
    const other = seed.movements.find((row) => row.originEdId && row.originEdId !== ed)!.originEdId!;
    const typed = run(seed, {
      type: "RECORD_LEGAL_FORM_EXPIRY",
      role: "ed",
      movementId: base.id,
      dueAt: LATER + 600,
      ...edDesk(ed),
    });
    const fix = {
      type: "RECORD_LEGAL_FORM_EXPIRY",
      role: "ed",
      movementId: base.id,
      dueAt: LATER + 660,
      correction: {
        expectedDueAt: LATER + 600,
        expectedFormCode: base.legalForm!.code,
        expectedFormWrittenAt: base.formedAt ?? null,
        reason: PAPER_EXPIRY_CORRECTION_REASONS[0],
      },
    };
    expect(apply(typed, { ...fix, ...edDesk(other) }).refused).toHaveLength(1);
    expect(apply(typed, { ...fix, role: "coordinator" }).refused).toEqual([]);
    const next = run(typed, { ...fix, ...edDesk(ed) });
    const movement = journey(next, base.id);
    expect(movement.legalForm?.dueAt).toBe(LATER + 660);
    expect(movement.legalFormExpiryHistory?.map((row) => row.dueAt)).toEqual([LATER + 600, LATER + 660]);
    // Still that ED's entry after a correction.
    expect(expiryRecorder(movement.legalFormExpiryHistory, LATER + 660)).toEqual({ by: "ed", placeId: ed });
  });
});

describe("where they want to be (Q28g)", () => {
  it("keeps each side's answer and every earlier one, and changes nothing else", () => {
    const seed = seedWardFlowState();
    const patientId = seed.patients[0]!.id;
    const wish = (side: string, choice: string, role = "ed") => ({
      type: "RECORD_PLACE_WISH",
      role,
      patientId,
      side,
      choice,
    });
    let state = run(seed, wish("person", "close_to_home"));
    state = run(state, wish("person", "any_suitable_bed", "ward"));
    state = run(state, wish("family", "close_to_family"));
    expect(state.patients[0]!.placeWishes).toEqual({
      person: {
        choice: "any_suitable_bed",
        at: LATER,
        by: "ward",
        earlier: [{ choice: "close_to_home", at: LATER, by: "ed" }],
      },
      family: { choice: "close_to_family", at: LATER, by: "ed" },
    });
    expect(state.movements).toEqual(seed.movements);
    expect(state.referrals).toEqual(seed.referrals);
    expect(apply(state, wish("person", "somewhere nice")).refused).toHaveLength(1);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(state)) as WardFlowState)).toBe(true);
    expect(validSharedCommand(wish("person", "close_to_home"))).toBe(true);
  });
});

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

  it("puts the person back on a ward that closed after the departure, which stays closed (Josh, 1 Jan 2027)", () => {
    const closed = wardFlowReducer(left, {
      type: "CLOSE_WARD_TO_ADMISSIONS",
      role: "coordinator",
      now: now + 30,
      unitId: person.unitId,
      reason: "staffing",
    });
    expect(refusal(left, closed)).toBeUndefined();
    const next = wardFlowReducer(closed, correct());
    expect(refusal(closed, next)).toBeUndefined();
    expect(next.admissions.find((candidate) => candidate.id === person.id)).toMatchObject({ state: "occupied" });
    // Closing a ward never moves the people already on it, so the ward stays closed and its beds read
    // exactly as they did before the departure.
    expect(unitOf(next).isClosed).toBe(true);
    expect(unitOf(next).empty.value).toBe(unitOf(seed).empty.value);
    expect(unitOf(next).allocatable.value).toBe(unitOf(seed).allocatable.value);
    expect(unitOf(next).sexMix).toEqual(unitOf(seed).sexMix);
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
