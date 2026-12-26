// tests/ward-planned-admissions.test.ts
//
// Planned admissions calendar (stream D, 9 October 2026): the four reducer actions, the beds
// forecast counting bookings ahead, the overdue row in the action inbox, and the restore fence.
import { describe, expect, it } from "vitest";

import { bedsForecast } from "@/components/ward-management/capacity/beds-forecast";
import { plannedAdmissionsStillNeedingABed } from "@/components/ward-management/capacity/planned-admissions-reducer";
import { plannedAdmissionAgenda, plannedAdmissionDays } from "@/components/ward-management/capacity/planned-admissions";
import type { PlannedAdmission } from "@/components/ward-management/ward-admissions";
import { derivedSexMix } from "@/components/ward-management/ward-board-derivations";
import { DEFAULT_DUE_SOON_THRESHOLDS, MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import { buildActionInbox } from "@/components/ward-management/ward-derivations";
import { eventLogEntryFor } from "@/components/ward-management/ward-event-log";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import {
  WARD_FLOW_TEXT_SAFE_EVENT_TYPES,
  WARD_FLOW_TYPED_TEXT_EVENT_TYPES,
} from "@/components/ward-management/ward-flow-persistence-classification";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { EVENT_HISTORY_TABLE, selectBedHistory, selectPatientHistory } from "@/components/ward-management/ward-history";
import { resolveSubjectPatient } from "@/components/ward-management/ward-patient-resolver";
import { searchWardFlow } from "@/components/ward-management/search/ward-smart-search";
import { shellFigures } from "@/components/ward-management/shell/ward-facade";
import { currentInboxOwner, partitionSnoozed, SNOOZE_REASON_IDS } from "@/components/ward-management/ward-inbox-snooze";
import { inboxItemIsActNow, inboxRowExists } from "@/components/ward-management/ward-inbox-reducer";
import { patientCohort, patientDisplayName } from "@/components/ward-management/ward-patients";
import { shiftInstants } from "@/components/ward-management/ward-reanchor";
import { NOW_ANCHOR, wardSites } from "@/components/ward-management/ward-sites";

const NOW = NOW_ANCHOR;
const UNIT = "fre-adult-open";
const OTHER_UNIT = "scgh-adult-open";
/** The demo calendar's date the panel would send with a linked booking. */
const CALENDAR_DATE = "2026-10-09";

function apply(state: WardFlowState, event: WardFlowEvent): WardFlowState {
  return wardFlowReducer(state, event);
}

function book(
  state: WardFlowState,
  overrides: Partial<Extract<WardFlowEvent, { type: "BOOK_PLANNED_ADMISSION" }>> = {},
) {
  return apply(state, {
    type: "BOOK_PLANNED_ADMISSION",
    role: "coordinator",
    now: NOW,
    initials: "ab",
    sex: "Female",
    gender: "Female",
    reason: "respite",
    unitId: UNIT,
    expectedArrivalAt: NOW + MINUTES_PER_DAY,
    expectedStayDays: 7,
    legalStatus: "Voluntary",
    ageBand: "Adult",
    calendarDate: CALENDAR_DATE,
    ...overrides,
  });
}

function lastRejection(state: WardFlowState): string | undefined {
  return state.rejections.at(-1)?.reason;
}

function newest(state: WardFlowState): PlannedAdmission {
  return state.plannedAdmissions.at(-1)!;
}

describe("seeded planned admissions", () => {
  it("seeds three bookings on the standard night and none on the network scenarios", () => {
    const state = seedWardFlowState();
    expect(state.plannedAdmissions.map((planned) => planned.id)).toEqual(["PA-SEED-01", "PA-SEED-02", "PA-SEED-03"]);
    expect(state.plannedAdmissions.every((planned) => planned.state === "booked")).toBe(true);
    // F-148 (13 Nov 2026): every sample booking names a synthetic person on file; none shows initials.
    for (const linked of state.plannedAdmissions) {
      expect(linked.initials).toBeNull();
      expect(state.patients.some((patient) => patient.id === linked.patientId)).toBe(true);
    }
    expect(seedWardFlowState("emhs-demo").plannedAdmissions).toEqual([]);
  });

  it("restores through the storage fence, and the fence refuses a broken booking", () => {
    const state = book(seedWardFlowState());
    const roundTrip = JSON.parse(JSON.stringify(state));
    expect(isValidStoredWardFlowState(roundTrip)).toBe(true);

    const withBoth = JSON.parse(JSON.stringify(state));
    // The test's own initials-only booking, given a patient as well.
    withBoth.plannedAdmissions.at(-1).patientId = "PT-002";
    expect(isValidStoredWardFlowState(withBoth)).toBe(false);

    const longInitials = JSON.parse(JSON.stringify(state));
    longInitials.plannedAdmissions.at(-1).initials = "Alice";
    expect(isValidStoredWardFlowState(longInitials)).toBe(false);

    const staleSequence = JSON.parse(JSON.stringify({ ...state, plannedAdmissionSequence: 0 }));
    expect(isValidStoredWardFlowState(staleSequence)).toBe(false);
  });

  it("moves every booking instant with the demo clock", () => {
    const shifted = shiftInstants(seedWardFlowState(), 100);
    const before = seedWardFlowState().plannedAdmissions[0]!;
    const after = shifted.plannedAdmissions[0]!;
    expect(after.expectedArrivalAt).toBe(before.expectedArrivalAt! + 100);
    expect(after.bookedAt).toBe(before.bookedAt + 100);
  });
});

describe("BOOK_PLANNED_ADMISSION", () => {
  it("books initials only, normalised, holding no bed", () => {
    const seed = seedWardFlowState();
    const state = book(seed);
    expect(state.rejections).toEqual([]);
    const booked = newest(state);
    expect(booked).toMatchObject({
      id: "PA-01",
      initials: "AB",
      patientId: null,
      state: "booked",
      unitId: UNIT,
      bookedAt: NOW,
      bookedBy: "Bed coordinator",
    });
    expect(state.plannedAdmissionSequence).toBe(1);
    expect(state.units).toBe(seed.units);
    expect(state.admissions).toBe(seed.admissions);
  });

  it("books an existing synthetic patient", () => {
    const state = book(seedWardFlowState(), { initials: null, patientId: "PT-002", sex: "Male" });
    expect(state.rejections).toEqual([]);
    expect(newest(state)).toMatchObject({ patientId: "PT-002", initials: null });
  });

  it("refuses both, neither, bad initials, an unknown patient and a second booking for one patient", () => {
    expect(lastRejection(book(seedWardFlowState(), { patientId: "PT-002" }))).toMatch(/not both/);
    expect(lastRejection(book(seedWardFlowState(), { initials: null }))).toMatch(/not both/);
    expect(lastRejection(book(seedWardFlowState(), { initials: "Alice" }))).toMatch(/at most three letters/);
    expect(lastRejection(book(seedWardFlowState(), { initials: null, patientId: "PT-NOPE" }))).toMatch(
      /no patient found/,
    );
    const once = book(seedWardFlowState(), { initials: null, patientId: "PT-002" });
    expect(lastRejection(book(once, { initials: null, patientId: "PT-002" }))).toMatch(/already has a planned/);
  });

  it("refuses an unlisted reason, an unknown ward, a past or out-of-window arrival and a bad stay", () => {
    const seed = seedWardFlowState();
    expect(lastRejection(book(seed, { reason: "holiday" as never }))).toMatch(/reason/);
    expect(lastRejection(book(seed, { unitId: "nowhere" }))).toMatch(/no unit found/);
    expect(lastRejection(book(seed, { expectedArrivalAt: NOW - 1 }))).toMatch(/past/);
    expect(lastRejection(book(seed, { expectedArrivalAt: NOW + 15 * MINUTES_PER_DAY }))).toMatch(/next 14 days/);
    expect(lastRejection(book(seed, { expectedStayDays: 0 }))).toMatch(/expectedStayDays/);
    expect(lastRejection(book(seed, { expectedStayDays: 2.5 }))).toMatch(/expectedStayDays/);
    expect(lastRejection(book(seed, { legalStatus: "Detained" as never }))).toMatch(/legalStatus/);
  });

  it("lets a ward book only for itself, and refuses an unpermitted role", () => {
    const seed = seedWardFlowState();
    expect(lastRejection(book(seed, { role: "ward" }))).toMatch(/actingUnitId/);
    expect(lastRejection(book(seed, { role: "ward", actingUnitId: OTHER_UNIT }))).toMatch(/own planned/);
    expect(book(seed, { role: "ward", actingUnitId: UNIT }).rejections).toEqual([]);
    expect(lastRejection(book(seed, { role: "ed" }))).toMatch(/requires role/);
  });
});

describe("CHANGE_PLANNED_ADMISSION and CANCEL_PLANNED_ADMISSION", () => {
  it("changes a booking and counts the change", () => {
    const booked = book(seedWardFlowState());
    const changed = apply(booked, {
      type: "CHANGE_PLANNED_ADMISSION",
      role: "bed_manager",
      now: NOW + 5,
      plannedAdmissionId: "PA-01",
      reason: "planned_transfer",
      unitId: OTHER_UNIT,
      expectedArrivalAt: NOW + 2 * MINUTES_PER_DAY,
      expectedStayDays: 10,
      legalStatus: "Involuntary inpatient",
    });
    expect(changed.rejections).toEqual([]);
    expect(newest(changed)).toMatchObject({
      reason: "planned_transfer",
      unitId: OTHER_UNIT,
      expectedArrivalAt: NOW + 2 * MINUTES_PER_DAY,
      expectedStayDays: 10,
      legalStatus: "Involuntary inpatient",
      changedAt: NOW + 5,
      changeCount: 1,
      initials: "AB",
    });
  });

  it("cancels with a listed reason, and refuses to change or cancel it again", () => {
    const booked = book(seedWardFlowState());
    const cancelled = apply(booked, {
      type: "CANCEL_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW + 1,
      plannedAdmissionId: "PA-01",
      unitId: UNIT,
      reason: "no_longer_needed",
    });
    expect(cancelled.rejections).toEqual([]);
    expect(newest(cancelled)).toMatchObject({
      state: "cancelled",
      cancelledAt: NOW + 1,
      cancelReason: "no_longer_needed",
    });
    const again = apply(cancelled, {
      type: "CANCEL_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW + 2,
      plannedAdmissionId: "PA-01",
      unitId: UNIT,
      reason: "no_longer_needed",
    });
    expect(lastRejection(again)).toMatch(/already cancelled/);
    expect(
      lastRejection(
        apply(booked, {
          type: "CANCEL_PLANNED_ADMISSION",
          role: "coordinator",
          now: NOW,
          plannedAdmissionId: "PA-01",
          unitId: UNIT,
          reason: "whatever" as never,
        }),
      ),
    ).toMatch(/listed reasons/);
    expect(
      lastRejection(
        apply(seedWardFlowState(), {
          type: "CANCEL_PLANNED_ADMISSION",
          role: "coordinator",
          now: NOW,
          plannedAdmissionId: "PA-99",
          unitId: UNIT,
          reason: "no_longer_needed",
        }),
      ),
    ).toMatch(/planned admission was not found/);
  });
});

describe("CONVERT_PLANNED_ADMISSION", () => {
  it("turns the booking into an occupied admission taking one empty, allocatable bed", () => {
    const booked = book(seedWardFlowState(), { initials: null, patientId: "PT-002", sex: "Male" });
    const unitBefore = booked.units.find((unit) => unit.id === UNIT)!;
    const arrived = apply(booked, {
      type: "CONVERT_PLANNED_ADMISSION",
      role: "ward",
      actingUnitId: UNIT,
      now: NOW + 30,
      plannedAdmissionId: "PA-01",
      unitId: UNIT,
    });
    expect(arrived.rejections).toEqual([]);
    const planned = newest(arrived);
    expect(planned.state).toBe("arrived");
    expect(planned.convertedAt).toBe(NOW + 30);
    const admission = arrived.admissions.find((entry) => entry.id === planned.admissionId)!;
    expect(admission).toMatchObject({
      unitId: UNIT,
      patientId: "PT-002",
      sex: "Male",
      state: "occupied",
      arrivedAt: NOW + 30,
      movementId: null,
    });
    expect(admission.id).toMatch(/^AD-ARR-/);
    const unitAfter = arrived.units.find((unit) => unit.id === UNIT)!;
    expect(unitAfter.empty.value).toBe(unitBefore.empty.value - 1);
    expect(unitAfter.allocatable.value).toBe(unitBefore.allocatable.value - 1);
    // Recording an arrival changes counts, not the age or provenance of either observation.
    expect(unitBefore.empty.confirmedAt).not.toBe(unitBefore.allocatable.confirmedAt);
    expect(unitAfter.empty).toEqual({ ...unitBefore.empty, value: unitBefore.empty.value - 1 });
    expect(unitAfter.allocatable).toEqual({
      ...unitBefore.allocatable,
      value: unitBefore.allocatable.value - 1,
      revision: (unitBefore.allocatable.revision ?? 0) + 1,
    });
    expect(unitAfter.sexMix.Male).toBe(unitBefore.sexMix.Male + 1);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(arrived)))).toBe(true);

    const confirmed = apply(arrived, {
      type: "CONFIRM_CAPACITY",
      role: "ward",
      actingUnitId: UNIT,
      unitId: UNIT,
      now: NOW + 31,
      expectedRevision: unitAfter.allocatable.revision ?? 0,
      value: unitAfter.allocatable.value,
    });
    expect(confirmed.rejections).toEqual([]);
    expect(confirmed.units.find((unit) => unit.id === UNIT)!.allocatable.confirmedAt).toBe(NOW + 31);
    expect(confirmed.units.find((unit) => unit.id === UNIT)!.empty).toEqual(unitAfter.empty);

    const twice = apply(arrived, {
      type: "CONVERT_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW + 31,
      plannedAdmissionId: "PA-01",
      unitId: UNIT,
    });
    expect(lastRejection(twice)).toMatch(/already arrived/);
  });

  it("refuses when the ward has no bed to give: a booking creates no bed", () => {
    const booked = book(seedWardFlowState());
    const full: WardFlowState = {
      ...booked,
      units: booked.units.map((unit) =>
        unit.id === UNIT ? { ...unit, allocatable: { ...unit.allocatable, value: 0 }, allocatableLocked: 0 } : unit,
      ),
    };
    const refused = apply(full, {
      type: "CONVERT_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW,
      plannedAdmissionId: "PA-01",
      unitId: UNIT,
    });
    expect(lastRejection(refused)).toMatch(/no empty bed/);
    expect(refused.admissions).toBe(full.admissions);
  });

  it("applies the placement eligibility gates: a single-sex ward refuses, with no override path", () => {
    // fsh-adult-secure is Male only. This booking records no gender, so the gender_designation gate
    // cannot pass there, exactly as it refuses a movement with no gender recorded. Recorded sex is
    // never read in its place.
    const booked = book(seedWardFlowState(), {
      unitId: "fsh-adult-secure",
      sex: "Male",
      gender: undefined,
      initials: "cd",
    });
    const refused = apply(booked, {
      type: "CONVERT_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW,
      plannedAdmissionId: "PA-01",
      unitId: "fsh-adult-secure",
    });
    const reason = lastRejection(refused)!;
    expect(reason).toMatch(/failed gate gender_designation/);
    expect(reason).toMatch(/not something a recorded reason can override/);
    expect(reason).toMatch(/for this planned admission/);
    expect(reason).not.toMatch(/PA-01|WF-/);
    expect(refused.admissions).toBe(booked.admissions);
    expect(newest(refused).state).toBe("booked");
  });

  // D-189 items 8(a) and 9(a): until Q42 is signed the sample authorisation flag refuses no arrival.
  // Conversion still asks every other suitability gate (see the cohort case in
  // `ward-audit24-1-planned-booking-authorised.test.ts`).
  it("D-189: an involuntary arrival at a ward the sample data flags false is not refused for authorisation", () => {
    const booked = book(seedWardFlowState(), { legalStatus: "Involuntary inpatient" });
    const flagged: WardFlowState = {
      ...booked,
      units: booked.units.map((unit) =>
        unit.id === UNIT
          ? { ...unit, authorised: false, allocatableLocked: 1, lockedBeds: Math.max(1, unit.lockedBeds) }
          : unit,
      ),
    };
    const arrived = apply(flagged, {
      type: "CONVERT_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW,
      plannedAdmissionId: "PA-01",
      unitId: UNIT,
    });
    expect(lastRejection(arrived) ?? "").not.toMatch(/authorisation/);
    expect(arrived.admissions.length).toBe(flagged.admissions.length + 1);
  });

  it("refuses a ward recording another ward's arrival", () => {
    const booked = book(seedWardFlowState());
    const refused = apply(booked, {
      type: "CONVERT_PLANNED_ADMISSION",
      role: "ward",
      actingUnitId: OTHER_UNIT,
      now: NOW,
      plannedAdmissionId: "PA-01",
      unitId: UNIT,
    });
    expect(lastRejection(refused)).toMatch(/own planned/);
  });
});

describe("the event log and persistence classification", () => {
  it("logs each action with its booking id and plain wording, never the initials", () => {
    const event: WardFlowEvent = {
      type: "BOOK_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW,
      initials: "AB",
      sex: "Female",
      reason: "respite",
      unitId: UNIT,
      expectedArrivalAt: NOW + 60,
      expectedStayDays: 3,
      legalStatus: "Voluntary",
      ageBand: "Adult",
    };
    const entry = eventLogEntryFor(event, true);
    expect(entry).toMatchObject({ type: "BOOK_PLANNED_ADMISSION", unitId: UNIT, accepted: true });
    expect(JSON.stringify(entry)).not.toContain("AB");
    expect(
      eventLogEntryFor(
        { type: "CONVERT_PLANNED_ADMISSION", role: "coordinator", now: NOW, plannedAdmissionId: "PA-01", unitId: UNIT },
        true,
      ).plannedAdmissionId,
    ).toBe("PA-01");
    for (const type of [
      "BOOK_PLANNED_ADMISSION",
      "CHANGE_PLANNED_ADMISSION",
      "CANCEL_PLANNED_ADMISSION",
      "CONVERT_PLANNED_ADMISSION",
    ] as const) {
      expect(EVENT_HISTORY_TABLE[type].plainWording).toMatch(/Planned admission/);
    }
    expect(WARD_FLOW_TYPED_TEXT_EVENT_TYPES.has("BOOK_PLANNED_ADMISSION")).toBe(true);
    expect(WARD_FLOW_TEXT_SAFE_EVENT_TYPES.has("CONVERT_PLANNED_ADMISSION")).toBe(true);
  });
});

describe("beds forecast counts planned admissions ahead", () => {
  it("subtracts bookings due in each window from every figure and reports them", () => {
    const state = seedWardFlowState();
    const without = bedsForecast(state.units, state.bedReleases, state.admissions, state.movements, NOW);
    const withPlanned = bedsForecast(
      state.units,
      state.bedReleases,
      state.admissions,
      state.movements,
      NOW,
      state.plannedAdmissions,
    );
    // Seed: one overdue today (counts in both windows), one tomorrow (both), one in three days (neither).
    const [day1, day2] = withPlanned.horizons;
    expect(day1!.plannedAdmissions).toBe(2);
    expect(day2!.plannedAdmissions).toBe(2);
    expect(day1!.bedsNeeded).toBe(day1!.waitingForBed + 2);
    expect(day1!.likely).toBe(without.horizons[0]!.likely - 2);
    expect(day1!.low).toBe(without.horizons[0]!.low - 2);
    expect(day1!.high).toBe(without.horizons[0]!.high - 2);
    expect(without.horizons[0]!.plannedAdmissions).toBe(0);
  });

  it("ignores cancelled and arrived bookings and bookings outside the window", () => {
    const booked = book(seedWardFlowState(), { expectedArrivalAt: NOW + 3 * MINUTES_PER_DAY });
    const cancelled = apply(booked, {
      type: "CANCEL_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW,
      plannedAdmissionId: "PA-SEED-01",
      unitId: "rph-adult-secure",
      reason: "rebooked",
    });
    const forecast = bedsForecast(
      cancelled.units,
      cancelled.bedReleases,
      cancelled.admissions,
      cancelled.movements,
      NOW,
      cancelled.plannedAdmissions,
    );
    expect(cancelled.rejections).toEqual([]);
    expect(forecast.horizons[0]!.plannedAdmissions).toBe(1);
    expect(forecast.horizons[1]!.plannedAdmissions).toBe(1);
  });
});

describe("overdue planned arrivals surface in the action inbox", () => {
  it("raises one fact row per booking past its expected arrival, and clears it on arrival", () => {
    const state = seedWardFlowState();
    const rows = buildActionInbox([], NOW, state.units, { plannedAdmissions: state.plannedAdmissions });
    expect(rows.map((row) => row.id)).toEqual(["planned-arrival-PA-SEED-03"]);
    // F-148: the sample booking names a person on file, so the row carries the booking (the screen
    // names the person through the resolver) and no initials label.
    expect(rows[0]).toMatchObject({ kind: "fact", tone: "warning", movementId: "" });
    expect(rows[0]!.personLabel).toBeUndefined();
    expect(resolveSubjectPatient(rows[0]!.plannedAdmission!, state).displayName).toBe("Rhea Kindlewater");
    expect(rows[0]!.title).toBe("Planned arrival not recorded");
    // The person is named; the booking id is never shown.
    expect(`${rows[0]!.title} ${rows[0]!.detail} ${rows[0]!.owner}`).not.toMatch(/PA-/);

    const acknowledged = apply(state, {
      type: "ACKNOWLEDGE_INBOX_ITEM",
      role: "coordinator",
      now: NOW,
      inboxItemId: "planned-arrival-PA-SEED-03",
    });
    expect(acknowledged.rejections).toEqual([]);

    const arrived = apply(state, {
      type: "CONVERT_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW,
      plannedAdmissionId: "PA-SEED-03",
      unitId: UNIT,
    });
    expect(arrived.rejections).toEqual([]);
    expect(buildActionInbox([], NOW, arrived.units, { plannedAdmissions: arrived.plannedAdmissions })).toEqual([]);
  });

  it("can be owned and snoozed like any other amber row (stream A rules)", () => {
    const state = seedWardFlowState();
    const ROW = "planned-arrival-PA-SEED-03";
    const [row] = buildActionInbox([], NOW, state.units, { plannedAdmissions: state.plannedAdmissions });
    expect(row?.id).toBe(ROW);
    // Amber, so review-level: no act-now snooze cap. The row starts at the booking's expected arrival.
    expect(inboxItemIsActNow(ROW)).toBe(false);
    expect(row!.since).toBe(state.plannedAdmissions.find((planned) => planned.id === "PA-SEED-03")!.expectedArrivalAt);
    expect(inboxRowExists(state, ROW)).toBe(true);
    expect(inboxRowExists(state, "planned-arrival-PA-NOPE")).toBe(false);

    const owned = apply(state, { type: "TAKE_INBOX_ITEM_OWNERSHIP", role: "coordinator", now: NOW, inboxItemId: ROW });
    expect(owned.rejections).toEqual([]);
    expect(currentInboxOwner(owned.inboxOwnership[ROW], row!.since)).toEqual({ at: NOW, by: "Bed coordinator" });

    const snoozed = apply(owned, {
      type: "SNOOZE_INBOX_ITEM",
      role: "coordinator",
      now: NOW,
      inboxItemId: ROW,
      until: NOW + 4 * 60,
      reason: SNOOZE_REASON_IDS[0]!,
    });
    expect(snoozed.rejections).toEqual([]);
    expect(partitionSnoozed([row!], snoozed.inboxSnoozes, NOW + 60).snoozed.map((item) => item.id)).toEqual([ROW]);
    expect(partitionSnoozed([row!], snoozed.inboxSnoozes, NOW + 4 * 60 + 1).active.map((item) => item.id)).toEqual([
      ROW,
    ]);
  });
});

describe("an overdue linked booking", () => {
  it("names the linked person through the patient resolver, never the booking id", () => {
    const booked = book(seedWardFlowState(), { initials: null, patientId: "PT-002", expectedArrivalAt: NOW + 5 });
    const rows = buildActionInbox([], NOW + 60, booked.units, { plannedAdmissions: booked.plannedAdmissions });
    const row = rows.find((candidate) => candidate.id === "planned-arrival-PA-01")!;
    expect(row.personLabel).toBeUndefined();
    expect(row.detail).not.toMatch(/PA-|PT-/);
    const person = booked.patients.find((patient) => patient.id === "PT-002")!;
    expect(resolveSubjectPatient(row.plannedAdmission, booked).displayName).toBe(patientDisplayName(person));
  });
});

describe("calendar derivation", () => {
  it("lays out fourteen days with counts per day per service", () => {
    const state = seedWardFlowState();
    const days = plannedAdmissionDays(state.plannedAdmissions, state.units, NOW);
    expect(days).toHaveLength(14);
    expect(days[0]!.dayOffset).toBe(0);
    expect(days.reduce((sum, day) => sum + day.total, 0)).toBe(3);
    expect(days[1]!.total).toBe(1);
    expect(days[3]!.byService).toEqual([{ service: "North Metro", count: 1 }]);
    const agenda = plannedAdmissionAgenda(state.plannedAdmissions);
    expect(agenda.map((planned) => planned.id)).toEqual(["PA-SEED-03", "PA-SEED-01", "PA-SEED-02"]);
  });
});

describe("review follow-up: a linked patient's age group comes from the record", () => {
  it("refuses a Youth record booked as Adult, and a linked booking with no calendar date", () => {
    const seed = seedWardFlowState();
    const busy = new Set(
      [
        ...seed.admissions.filter((admission) => admission.state === "occupied" || admission.state === "pulled"),
        ...seed.plannedAdmissions,
      ].map((record) => record.patientId),
    );
    const youth = seed.patients.find(
      (patient) => !busy.has(patient.id) && patientCohort(patient.dateOfBirth, new Date(2026, 9, 9)) === "Youth",
    )!;
    expect(youth).toBeDefined();

    const asAdult = book(seed, { initials: null, patientId: youth.id, ageBand: "Adult" });
    expect(lastRejection(asAdult)).toBe(
      "On the expected arrival date this patient's recorded date of birth gives the Youth age group, not Adult.",
    );
    expect(asAdult.plannedAdmissions).toBe(seed.plannedAdmissions);

    const undated = book(seed, { initials: null, patientId: youth.id, ageBand: "Youth", calendarDate: undefined });
    expect(lastRejection(undated)).toMatch(/needs today's calendar date/);

    const recorded = book(seed, { initials: null, patientId: youth.id, ageBand: "Youth" });
    expect(recorded.rejections).toEqual([]);
    expect(newest(recorded)).toMatchObject({ patientId: youth.id, ageBand: "Youth" });
  });

  it("accepts an 18 to 24 year old booked as Youth or Adult, since youth services may take them", () => {
    const seed = seedWardFlowState();
    const busy = new Set(
      [
        ...seed.admissions.filter((admission) => admission.state === "occupied" || admission.state === "pulled"),
        ...seed.plannedAdmissions,
      ].map((record) => record.patientId),
    );
    const free = seed.patients.find((patient) => !busy.has(patient.id))!;
    // Today (CALENDAR_DATE) is 9 Oct 2026: aged 20.
    const aged20 = { ...free, dateOfBirth: "2006-01-14" };
    const state: WardFlowState = {
      ...seed,
      patients: seed.patients.map((patient) => (patient.id === free.id ? aged20 : patient)),
    };
    for (const ageBand of ["Youth", "Adult"] as const) {
      const booked = book(state, { initials: null, patientId: free.id, ageBand });
      expect(booked.rejections).toEqual([]);
      expect(newest(booked)).toMatchObject({ patientId: free.id, ageBand });
    }
    expect(lastRejection(book(state, { initials: null, patientId: free.id, ageBand: "Older adult" }))).toBe(
      "On the expected arrival date this patient's recorded date of birth gives the Adult age group, not Older adult.",
    );
  });

  it("checks the age group on the arrival date, so a 25th birthday inside the window counts", () => {
    const seed = seedWardFlowState();
    const busy = new Set(
      [
        ...seed.admissions.filter((admission) => admission.state === "occupied" || admission.state === "pulled"),
        ...seed.plannedAdmissions,
      ].map((record) => record.patientId),
    );
    const free = seed.patients.find((patient) => !busy.has(patient.id))!;
    // Today (CALENDAR_DATE) is 9 Oct 2026: 24 now, 25 from 14 Oct 2026.
    const turning25 = { ...free, dateOfBirth: "2001-10-14" };
    const state: WardFlowState = {
      ...seed,
      patients: seed.patients.map((patient) => (patient.id === free.id ? turning25 : patient)),
    };
    const linked = { initials: null, patientId: free.id };

    const youthAfterBirthday = book(state, {
      ...linked,
      ageBand: "Youth",
      expectedArrivalAt: NOW + 7 * MINUTES_PER_DAY,
    });
    expect(lastRejection(youthAfterBirthday)).toBe(
      "On the expected arrival date this patient's recorded date of birth gives the Adult age group, not Youth.",
    );
    expect(
      book(state, { ...linked, ageBand: "Adult", expectedArrivalAt: NOW + 7 * MINUTES_PER_DAY }).rejections,
    ).toEqual([]);

    // Booked as Youth for tomorrow, then moved past the birthday: the change is refused.
    const tomorrow = book(state, { ...linked, ageBand: "Youth" });
    expect(tomorrow.rejections).toEqual([]);
    const booking = newest(tomorrow);
    const moved = apply(tomorrow, {
      type: "CHANGE_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW,
      plannedAdmissionId: booking.id,
      reason: booking.reason,
      unitId: booking.unitId,
      expectedArrivalAt: NOW + 7 * MINUTES_PER_DAY,
      expectedStayDays: booking.expectedStayDays,
      legalStatus: booking.legalStatus,
      calendarDate: CALENDAR_DATE,
    });
    expect(lastRejection(moved)).toMatch(/gives the Adult age group, not Youth/);
    expect(newest(moved).expectedArrivalAt).toBe(booking.expectedArrivalAt);
  });
});

describe("review follow-up: who may be booked and converted", () => {
  it("refuses to book a patient who already holds a bed", () => {
    const seed = seedWardFlowState();
    const holder = seed.admissions.find(
      (admission) => admission.patientId !== null && admission.state === "occupied",
    )!.patientId!;
    const refused = book(seed, { initials: null, patientId: holder });
    expect(lastRejection(refused)).toBe("This patient already has a bed pulled or occupies a ward.");
    expect(refused.plannedAdmissions).toBe(seed.plannedAdmissions);
  });

  it("refuses to convert a linked patient who is on an open movement", () => {
    const seed = seedWardFlowState();
    const traveller = seed.movements.find((movement) => movement.id === "WF-001")!.patientId!;
    const booked = book(seed, { initials: null, patientId: traveller });
    expect(booked.rejections).toEqual([]);
    const refused = apply(booked, {
      type: "CONVERT_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW,
      plannedAdmissionId: "PA-01",
      unitId: UNIT,
    });
    expect(lastRejection(refused)).toMatch(/on an open movement/);
    expect(refused.admissions).toBe(booked.admissions);
  });

  it("refuses to convert while every free bed is still being made ready", () => {
    const booked = book(seedWardFlowState());
    const unit = booked.units.find((candidate) => candidate.id === UNIT)!;
    const free = Math.min(unit.allocatable.value, unit.empty.value);
    const template = booked.bedReleases.find((release) => release.unitId === UNIT)!;
    const preparing = Array.from({ length: free }, (_, index) => ({
      ...template,
      id: `prep-${index}`,
      admissionId: `AD-PREP-${index}`,
      state: "discharged" as const,
      preparing: true,
    }));
    const allPending: WardFlowState = { ...booked, bedReleases: [...booked.bedReleases, ...preparing] };
    const refused = apply(allPending, {
      type: "CONVERT_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW,
      plannedAdmissionId: "PA-01",
      unitId: UNIT,
    });
    expect(lastRejection(refused)).toMatch(/every free bed at .* is still being made ready/);
    expect(lastRejection(refused)).toContain(
      `(${free} pending); a patient cannot be admitted to a bed that is not open`,
    );
    expect(refused.admissions).toBe(allPending.admissions);
  });

  it("refuses a cancel or arrival that names another ward than the booking's", () => {
    const booked = book(seedWardFlowState());
    const cancel = apply(booked, {
      type: "CANCEL_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW,
      plannedAdmissionId: "PA-01",
      unitId: OTHER_UNIT,
      reason: "rebooked",
    });
    expect(lastRejection(cancel)).toMatch(/booking's own ward/);
    const convert = apply(booked, {
      type: "CONVERT_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW,
      plannedAdmissionId: "PA-01",
      unitId: OTHER_UNIT,
    });
    expect(lastRejection(convert)).toMatch(/booking's own ward/);
  });

  it("applies the cohort gate to the recorded age group, linked or initials-only", () => {
    const seed = seedWardFlowState();
    const olderWard = "fre-older-adult";
    const roomy: WardFlowState = {
      ...seed,
      units: seed.units.map((unit) =>
        unit.id === olderWard
          ? { ...unit, empty: { ...unit.empty, value: 2 }, allocatable: { ...unit.allocatable, value: 2 } }
          : unit,
      ),
    };
    const people = [{ initials: "ef" }, { initials: null, patientId: "PT-002" as const }];
    for (const who of people) {
      const booked = book(roomy, { ...who, unitId: olderWard, ageBand: "Adult", sex: "Male" });
      expect(booked.rejections).toEqual([]);
      const refused = apply(booked, {
        type: "CONVERT_PLANNED_ADMISSION",
        role: "coordinator",
        now: NOW,
        plannedAdmissionId: "PA-01",
        unitId: olderWard,
      });
      expect(lastRejection(refused)).toMatch(/failed gate cohort/);
      expect(refused.admissions).toBe(booked.admissions);
    }
    expect(lastRejection(book(seed, { ageBand: "Toddler" as never }))).toMatch(/listed age groups/);
  });
});

describe("review follow-up: changing an overdue booking", () => {
  it("keeps an overdue booking's own time editable but refuses a new past time", () => {
    const seed = seedWardFlowState();
    const overdue = seed.plannedAdmissions.find((planned) => planned.id === "PA-SEED-03")!;
    expect(overdue.expectedArrivalAt).toBeLessThan(NOW);
    const base = {
      type: "CHANGE_PLANNED_ADMISSION" as const,
      role: "coordinator" as const,
      now: NOW,
      plannedAdmissionId: overdue.id,
      reason: overdue.reason,
      unitId: overdue.unitId,
      expectedArrivalAt: overdue.expectedArrivalAt,
      expectedStayDays: overdue.expectedStayDays,
      legalStatus: overdue.legalStatus,
    };
    const kept = apply(seed, { ...base, expectedStayDays: overdue.expectedStayDays! + 2 });
    expect(kept.rejections).toEqual([]);
    expect(kept.plannedAdmissions.find((planned) => planned.id === overdue.id)).toMatchObject({
      expectedArrivalAt: overdue.expectedArrivalAt,
      expectedStayDays: overdue.expectedStayDays! + 2,
    });
    const moved = apply(seed, { ...base, expectedArrivalAt: overdue.expectedArrivalAt! - 30 });
    expect(lastRejection(moved)).toMatch(/must not be in the past/);
  });
});

describe("review follow-up: the forecast does not count a person twice", () => {
  it("drops a linked booking whose patient waits on an open movement, and keeps initials-only ones", () => {
    const state = seedWardFlowState();
    const waiting = state.movements.find((movement) => movement.id === "WF-001")!;
    const linked = book(state, { initials: null, patientId: waiting.patientId! }).plannedAdmissions.at(-1)!;
    const initials = book(state).plannedAdmissions.at(-1)!;
    const units = new Set([UNIT]);
    const until = NOW + 2 * MINUTES_PER_DAY;
    expect(plannedAdmissionsStillNeedingABed([linked, initials], units, until, [waiting])).toEqual([initials]);
    expect(plannedAdmissionsStillNeedingABed([linked, initials], units, until, [])).toEqual([linked, initials]);
  });
});

describe("review follow-up: the restore fence", () => {
  it("restores a converted arrival after that person has left the ward", () => {
    const arrived = apply(book(seedWardFlowState()), {
      type: "CONVERT_PLANNED_ADMISSION",
      role: "ward",
      actingUnitId: UNIT,
      now: NOW,
      plannedAdmissionId: "PA-01",
      unitId: UNIT,
    });
    const admissionId = newest(arrived).admissionId!;
    const left = apply(arrived, {
      type: "RECORD_LEAVING",
      role: "ward",
      now: NOW + 60,
      admissionId,
      actingUnitId: UNIT,
      leavingDestination: "discharged-to-the-community",
    });
    expect(left.rejections).toEqual([]);
    expect(left.admissions.find((admission) => admission.id === admissionId)!.state).toBe("departed");
    expect(newest(left).state).toBe("arrived");
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(left)))).toBe(true);
  });

  it("refuses an arrived booking whose admission is swapped for another stay", () => {
    const arrived = apply(seedWardFlowState(), {
      type: "CONVERT_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW,
      plannedAdmissionId: "PA-SEED-03",
      unitId: UNIT,
    });
    expect(arrived.rejections).toEqual([]);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(arrived)))).toBe(true);
    const swapped = JSON.parse(JSON.stringify(arrived)) as WardFlowState;
    const booking = swapped.plannedAdmissions.find((planned) => planned.id === "PA-SEED-03")!;
    const other = swapped.admissions.find(
      (admission) =>
        admission.unitId === UNIT && admission.state === "occupied" && admission.id !== booking.admissionId,
    )!;
    booking.admissionId = other.id;
    expect(isValidStoredWardFlowState(swapped)).toBe(false);
  });
});

describe("review follow-up: an initials-only arrival keeps its name", () => {
  it("names the converted stay by the booking's initials through the resolver", () => {
    // F-148: the sample books nobody by initials, so this test books its own initials-only arrival.
    const seed = seedWardFlowState();
    const booked = book(seed, { initials: "rk" });
    expect(booked.rejections).toEqual(seed.rejections);
    const bookingId = newest(booked).id;
    const arrived = apply(booked, {
      type: "CONVERT_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW,
      plannedAdmissionId: bookingId,
      unitId: UNIT,
    });
    expect(arrived.rejections).toEqual(booked.rejections);
    const booking = arrived.plannedAdmissions.find((planned) => planned.id === bookingId)!;
    const admission = arrived.admissions.find((entry) => entry.id === booking.admissionId)!;
    expect(resolveSubjectPatient(admission, arrived)).toMatchObject({
      displayName: "Initials RK",
      umrn: "UMRN not recorded",
    });
    expect(resolveSubjectPatient(booking, arrived).displayName).toBe("Initials RK");
  });
});

describe("review follow-up: history finds planned admission events", () => {
  it("lists every action in the ward's bed history and the booking's own record history", () => {
    const events: WardFlowEvent[] = [
      {
        type: "BOOK_PLANNED_ADMISSION",
        role: "coordinator",
        now: NOW,
        initials: "AB",
        sex: "Female",
        gender: "Female",
        reason: "respite",
        unitId: UNIT,
        expectedArrivalAt: NOW + 60,
        expectedStayDays: 3,
        legalStatus: "Voluntary",
        ageBand: "Adult",
      },
      {
        type: "CHANGE_PLANNED_ADMISSION",
        role: "coordinator",
        now: NOW + 1,
        plannedAdmissionId: "PA-01",
        reason: "respite",
        unitId: UNIT,
        expectedArrivalAt: NOW + 90,
        expectedStayDays: 4,
        legalStatus: "Voluntary",
      },
      {
        type: "CONVERT_PLANNED_ADMISSION",
        role: "coordinator",
        now: NOW + 2,
        plannedAdmissionId: "PA-01",
        unitId: UNIT,
      },
      {
        type: "CANCEL_PLANNED_ADMISSION",
        role: "coordinator",
        now: NOW + 3,
        plannedAdmissionId: "PA-SEED-01",
        unitId: "rph-adult-secure",
        reason: "rebooked",
      },
    ];
    const state = events.reduce(apply, seedWardFlowState());
    expect(state.rejections).toEqual([]);
    const summaries = (entries: readonly { summary: string }[]) => entries.slice(1).map((entry) => entry.summary);
    expect(summaries(selectBedHistory(events, UNIT, NOW + 5))).toEqual([
      "Planned admission booked",
      "Planned admission changed",
      "Planned admission arrived on ward",
    ]);
    expect(summaries(selectBedHistory(events, "rph-adult-secure", NOW + 5))).toEqual(["Planned admission cancelled"]);
    expect(summaries(selectPatientHistory(events, "PA-01", NOW + 5))).toEqual([
      "Planned admission changed",
      "Planned admission arrived on ward",
    ]);
  });
});

describe("review follow-up: callers beyond Alerts count the overdue booking", () => {
  it("adds the seeded overdue arrival to the shell Tasks figure and the search Tasks group", () => {
    const state = seedWardFlowState();
    const input = {
      movements: state.movements,
      units: state.units,
      referrals: state.referrals,
      bedReleases: state.bedReleases,
      leaveBeds: state.leaveBeds,
      now: NOW,
      thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
      sites: wardSites,
    };
    const without = shellFigures(input).tasks.value;
    expect(shellFigures({ ...input, plannedAdmissions: state.plannedAdmissions }).tasks.value).toBe(without + 1);

    const search = searchWardFlow({
      query: "tasks",
      patients: state.patients,
      movements: state.movements,
      units: state.units,
      now: NOW,
      limitPerGroup: 500,
      plannedAdmissions: state.plannedAdmissions,
    });
    const planned = search.tasks.find((result) => result.task.id === "planned-arrival-PA-SEED-03")!;
    // A planned row opens Capacity, never a movement page.
    expect(planned.href).toBe("/bedchart/capacity");
  });
});

describe("bookings record gender, and a single-sex ward takes a matching one (Josh, 9 Oct 2026)", () => {
  const MALE_ONLY = "fsh-adult-secure";

  function convert(state: WardFlowState, plannedAdmissionId = "PA-01", unitId = MALE_ONLY): WardFlowState {
    return apply(state, {
      type: "CONVERT_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW,
      plannedAdmissionId,
      unitId,
    });
  }

  function change(
    state: WardFlowState,
    overrides: Partial<Extract<WardFlowEvent, { type: "CHANGE_PLANNED_ADMISSION" }>> = {},
  ): WardFlowState {
    const planned = state.plannedAdmissions.find((candidate) => candidate.id === "PA-01")!;
    return apply(state, {
      type: "CHANGE_PLANNED_ADMISSION",
      role: "coordinator",
      now: NOW,
      plannedAdmissionId: "PA-01",
      reason: planned.reason,
      unitId: planned.unitId,
      expectedArrivalAt: planned.expectedArrivalAt,
      expectedStayDays: planned.expectedStayDays,
      legalStatus: planned.legalStatus,
      calendarDate: CALENDAR_DATE,
      ...overrides,
    });
  }

  it("converts an initials-only booking whose picked gender matches the ward, and refuses one that does not", () => {
    const male = book(seedWardFlowState(), { unitId: MALE_ONLY, sex: "Male", initials: "cd", gender: "Male" });
    expect(newest(male).gender).toBe("Male");
    const arrived = convert(male);
    expect(arrived.rejections).toEqual([]);
    expect(newest(arrived).state).toBe("arrived");

    const female = book(seedWardFlowState(), { unitId: MALE_ONLY, sex: "Female", initials: "ef", gender: "Female" });
    const refused = convert(female);
    expect(lastRejection(refused)).toMatch(/failed gate gender_designation/);
    expect(newest(refused).state).toBe("booked");
  });

  it("counts the arrival by gender, not recorded sex, and the departure takes it from the same bucket", () => {
    // Recorded sex Female, gender Male: the Male-only ward takes the booking, so it must count a
    // Male occupant, carry gender Male on the stay, and give the Male count back on departure.
    const booked = book(seedWardFlowState(), { unitId: MALE_ONLY, sex: "Female", initials: "gh", gender: "Male" });
    const before = booked.units.find((unit) => unit.id === MALE_ONLY)!.sexMix;
    const arrived = convert(booked);
    expect(arrived.rejections).toEqual([]);
    const admissionId = newest(arrived).admissionId!;
    const admission = arrived.admissions.find((entry) => entry.id === admissionId)!;
    expect(admission).toMatchObject({ sex: "Female", gender: "Male" });
    const during = arrived.units.find((unit) => unit.id === MALE_ONLY)!.sexMix;
    expect(during.Male).toBe(before.Male + 1);
    expect(during.Female).toBe(before.Female);
    const derivedBefore = derivedSexMix(booked.admissions, MALE_ONLY);
    expect(derivedSexMix(arrived.admissions, MALE_ONLY)).toEqual({ ...derivedBefore, Male: derivedBefore.Male + 1 });
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(arrived)))).toBe(true);

    const left = apply(arrived, {
      type: "RECORD_LEAVING",
      role: "ward",
      now: NOW + 60,
      admissionId,
      actingUnitId: MALE_ONLY,
      leavingDestination: "discharged-to-the-community",
    });
    expect(left.rejections).toEqual([]);
    const after = left.units.find((unit) => unit.id === MALE_ONLY)!.sexMix;
    expect(after.Male).toBe(before.Male);
    expect(after.Female).toBe(before.Female);
  });

  it("takes a linked patient's gender from the record, never from the event", () => {
    // PT-002's record says Male; the event's Female is ignored.
    const booked = book(seedWardFlowState(), {
      unitId: MALE_ONLY,
      initials: null,
      patientId: "PT-002",
      sex: "Male",
      gender: "Female",
    });
    expect(booked.rejections).toEqual([]);
    expect(newest(booked).gender).toBe("Male");
    expect(convert(booked).rejections).toEqual([]);

    // A change cannot rewrite it either.
    const changed = change(booked, { gender: "Female" });
    expect(changed.rejections).toEqual([]);
    expect(newest(changed).gender).toBe("Male");
  });

  it("reads the record at conversion for a linked booking that holds no gender (a seed or an older save)", () => {
    const booked = book(seedWardFlowState(), { unitId: MALE_ONLY, initials: null, patientId: "PT-002", sex: "Male" });
    const withoutGender: WardFlowState = {
      ...booked,
      plannedAdmissions: booked.plannedAdmissions.map((planned) => {
        const copy = { ...planned };
        delete copy.gender;
        return copy;
      }),
    };
    expect(newest(withoutGender).gender).toBeUndefined();
    expect(convert(withoutGender).rejections).toEqual([]);
  });

  it("changes an initials-only booking's gender, keeps it when a change names none, and refuses an unlisted one", () => {
    const booked = book(seedWardFlowState(), { unitId: MALE_ONLY, sex: "Male", gender: undefined, initials: "cd" });
    expect(newest(booked).gender).toBeUndefined();
    expect(lastRejection(convert(booked))).toMatch(/failed gate gender_designation/);

    const recorded = change(booked, { gender: "Male" });
    expect(recorded.rejections).toEqual([]);
    expect(newest(recorded).gender).toBe("Male");
    const kept = change(recorded);
    expect(newest(kept).gender).toBe("Male");
    expect(convert(kept).rejections).toEqual([]);

    const unlisted = change(recorded, { gender: "Robot" as never });
    expect(lastRejection(unlisted)).toMatch(/gender must be chosen from the listed genders/);
    const badBooking = book(seedWardFlowState(), { gender: "Robot" as never });
    expect(lastRejection(badBooking)).toMatch(/gender must be chosen from the listed genders/);
  });

  it("restores a booking with or without gender, and refuses an unlisted one", () => {
    const state = book(seedWardFlowState(), { gender: "Non-binary" });
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(state)))).toBe(true);

    const noGender = JSON.parse(JSON.stringify(state));
    for (const planned of noGender.plannedAdmissions) delete planned.gender;
    expect(isValidStoredWardFlowState(noGender)).toBe(true);

    const unlisted = JSON.parse(JSON.stringify(state));
    unlisted.plannedAdmissions.at(-1).gender = "Robot";
    expect(isValidStoredWardFlowState(unlisted)).toBe(false);
  });

  it("keeps gender an enum on both booking events, never typed text", () => {
    expect(WARD_FLOW_TEXT_SAFE_EVENT_TYPES.has("CHANGE_PLANNED_ADMISSION")).toBe(true);
    // Booking stays on the typed-text list for its initials, not for gender.
    expect(WARD_FLOW_TYPED_TEXT_EVENT_TYPES.has("BOOK_PLANNED_ADMISSION")).toBe(true);
  });
});
