// D-332 (Josh, 2 Dec 2026): mental health safety audit, legal time and leave items 1, 2, 3, 6, 8,
// 10 and 12 (amber row). Typed times only, never a countdown (D-70, D-93). Synthetic seed only.
import { describe, expect, it } from "vitest";

import { absentOnOrder, voluntaryLeaveReturnPassed } from "@/components/ward-management/ward-absence-tasks";
import { capacityBreakdown, capacityBreakdownLists } from "@/components/ward-management/ward-bed-availability";
import { DEFAULT_DUE_SOON_THRESHOLDS, perthMidnight } from "@/components/ward-management/ward-clock";
import { EVENT_ROLE } from "@/components/ward-management/ward-flow-events";
import {
  INBOX_CATEGORIES,
  seedWardFlowState,
  wardFlowReducer,
  type WardFlowState,
} from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { inboxRowExists } from "@/components/ward-management/ward-inbox-reducer";
import { admittedLegalUpcoming, communityOrderEndStandings } from "@/components/ward-management/ward-legal-admitted";
import { shiftInstants } from "@/components/ward-management/ward-reanchor";
import { earlierEndTimeDroppedNote } from "@/components/ward-management/ward-legal-order-rules";
import type { LeaveBed, LegalForm, Movement } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { transportOrderFactWords } from "@/components/ward-management/ward-transport-checks";
import { transportOrderEndedWords } from "@/components/ward-management/ward-transport-paperwork";
import { wardLiveFormAlerts } from "@/components/ward-management/ward/ward-screen-derivations";

const DAY_ZERO = perthMidnight(2026, 10, 14);
const thresholds = DEFAULT_DUE_SOON_THRESHOLDS;
const now = NOW_ANCHOR + 600;
const seed = seedWardFlowState();
const COUNTDOWN = /\d+\s*(h|hr|min|m)\b.*(left|remaining|ago|overdue)|left$|overdue/i;

/** WF-003 arrived and in a bed on a form (the M1 fixture of `ward-mca-legal-readers.test.ts`). */
function admittedState(form: Partial<LegalForm> | undefined) {
  const base = seed.movements.find((m) => m.id === "WF-003")!;
  const occupied = seed.admissions.find((a) => a.state === "occupied")!;
  const stay = { ...occupied, id: "ADM-D330", movementId: base.id, patientId: base.patientId ?? occupied.patientId };
  const target: Movement = {
    ...base,
    acceptedUnitId: occupied.unitId,
    admissionId: "ADM-D330",
    stage: "arrived",
    closure: { outcome: "arrived", at: NOW_ANCHOR - 120, reason: "Arrived" } as Movement["closure"],
    ...(form ? { legalForm: { code: "3B", kind: "detention", ...form } as LegalForm } : { legalForm: undefined }),
  };
  return {
    target,
    unit: seed.units.find((u) => u.id === occupied.unitId)!,
    movements: seed.movements.map((m) => (m.id === base.id ? target : m)),
    admissions: [...seed.admissions, stay],
  };
}

function ownRows(form: Partial<LegalForm> | undefined) {
  const { target, movements, admissions } = admittedState(form);
  return admittedLegalUpcoming(movements, admissions, now, thresholds).filter(
    ({ movement }) => movement.id === target.id,
  );
}

describe("items 1 and 6: an admitted person on a form gets the open-journey bands", () => {
  it("amber within the soon warning, red within the urgent warning, nothing beyond it or once passed", () => {
    expect(ownRows({ dueAt: now + thresholds.soonMinutes }).map((row) => row.standing)).toEqual(["soon"]);
    expect(ownRows({ dueAt: now + thresholds.urgentMinutes }).map((row) => row.standing)).toEqual(["urgent"]);
    expect(ownRows({ dueAt: now + thresholds.soonMinutes + 1 })).toEqual([]);
    // A passed end time is `admittedLegalExpiryPassed`'s red row, not this list's.
    expect(ownRows({ dueAt: now - 1 })).toEqual([]);
    expect(ownRows({ dueAt: now + 30, endedBy: "revoked" })).toEqual([]);
  });

  it("one amber row when no end time is typed; none for an ended form or no form", () => {
    expect(ownRows({}).map((row) => row.standing)).toEqual(["not_recorded"]);
    expect(ownRows({ endedBy: "revoked" })).toEqual([]);
    expect(ownRows({ code: "3E" })).toEqual([]);
    expect(ownRows(undefined)).toEqual([]);
  });

  it("reaches the ward desk's live alerts with typed-time words only", () => {
    const resolvePatientIdentity = () => ({ formalName: "Synthetic Person" }) as never;
    const alertsFor = (form: Partial<LegalForm>) => {
      const { unit, target, movements, admissions } = admittedState(form);
      return wardLiveFormAlerts({
        resolvePatientIdentity,
        accepted: [],
        now,
        thresholds,
        overdueLeaveBeds: [],
        unit,
        dayZero: DAY_ZERO,
        admittedLegalUpcoming: admittedLegalUpcoming(movements, admissions, now, thresholds).filter(
          ({ movement }) => movement.id === target.id,
        ),
      }).liveFormAlerts;
    };
    const [soon] = alertsFor({ dueAt: now + 120 });
    expect(soon).toMatchObject({ tone: "warning", title: "Form 3B recorded end time" });
    expect(soon!.countdown).toMatch(/^Ends \S/u);
    const [urgent] = alertsFor({ dueAt: now + 30 });
    expect(urgent).toMatchObject({ tone: "critical" });
    const [missing] = alertsFor({});
    expect(missing).toMatchObject({ tone: "warning", title: "No end time recorded", countdown: "Form 3B" });
    for (const alert of [soon!, urgent!, missing!]) {
      expect(`${alert.countdown} ${alert.text}`).not.toMatch(COUNTDOWN);
    }
  });
});

/** A seed stay on leave, with its legal status set on the movement and the patient. */
function onLeave(legalStatus: string | undefined, extra: Partial<LeaveBed> = {}): WardFlowState {
  const stay = seed.admissions.find(
    (admission) => admission.state === "occupied" && !seed.leaveBeds.some((bed) => bed.admissionId === admission.id),
  )!;
  return {
    ...seed,
    movements: seed.movements.map((movement) =>
      movement.admissionId === stay.id || movement.id === stay.movementId
        ? { ...movement, legalStatus: legalStatus as Movement["legalStatus"] }
        : movement,
    ),
    patients: seed.patients.map((patient) =>
      patient.id === stay.patientId ? { ...patient, legalStatus: legalStatus as never } : patient,
    ),
    leaveBeds: [
      ...seed.leaveBeds,
      {
        id: "LB-d331",
        unitId: stay.unitId,
        admissionId: stay.id,
        expectedReturn: now + 60,
        confirmedAt: now - 120,
        confirmedBy: "ward",
        ...extra,
      } as LeaveBed,
    ],
  };
}

describe("item 2: the absence red row is fail-safe", () => {
  const absent = { absentWithoutLeave: { since: now - 10, steps: [] } };
  const listed = (state: WardFlowState) => absentOnOrder(state).some(({ leaveBed }) => leaveBed.id === "LB-d331");

  it("keeps a blank or not-recorded status on the list, and leaves out only a recorded Voluntary", () => {
    expect(listed(onLeave(undefined, absent))).toBe(true);
    expect(listed(onLeave("Not recorded", absent))).toBe(true);
    expect(listed(onLeave("Involuntary inpatient order", absent))).toBe(true);
    expect(listed(onLeave("Voluntary", absent))).toBe(false);
  });
});

describe("item 12: a voluntary person's passed return time raises one amber row on the ward", () => {
  const rows = (state: WardFlowState) =>
    voluntaryLeaveReturnPassed(state, now).filter(({ leaveBed }) => leaveBed.id === "LB-d331");

  it("raises for a recorded Voluntary once the typed return time has passed, and not before", () => {
    expect(rows(onLeave("Voluntary", { expectedReturn: now - 5 }))).toHaveLength(1);
    expect(rows(onLeave("Voluntary", { expectedReturn: now + 5 }))).toEqual([]);
  });

  it("leaves a person on an order (red row) and an absence (own row) out", () => {
    expect(rows(onLeave("Involuntary inpatient order", { expectedReturn: now - 5 }))).toEqual([]);
    expect(rows(onLeave(undefined, { expectedReturn: now - 5 }))).toEqual([]);
    expect(
      rows(onLeave("Voluntary", { expectedReturn: now - 5, absentWithoutLeave: { since: now - 1, steps: [] } })),
    ).toEqual([]);
  });

  it("reads as an amber live alert with the typed time and no duration", () => {
    const state = onLeave("Voluntary", { expectedReturn: now - 5 });
    const { liveFormAlerts } = wardLiveFormAlerts({
      resolvePatientIdentity: () => ({ formalName: "Synthetic Person" }) as never,
      accepted: [],
      now,
      thresholds,
      overdueLeaveBeds: [],
      unit: seed.units[0]!,
      voluntaryReturnPassed: rows(state),
    });
    expect(liveFormAlerts).toHaveLength(1);
    expect(liveFormAlerts[0]).toMatchObject({ tone: "warning", title: "Return time has passed" });
    expect(liveFormAlerts[0]!.text).toMatch(/as typed by the ward/);
    expect(liveFormAlerts[0]!.text).not.toMatch(COUNTDOWN);
  });
});

describe("item 10: On leave leaves out people absent without leave", () => {
  it("drops an absence from the On leave list and figure, keeping approved leave", () => {
    const state = onLeave("Involuntary inpatient order", { absentWithoutLeave: { since: now - 10, steps: [] } });
    const unit = state.units.find((u) => u.id === state.leaveBeds.at(-1)!.unitId)!;
    const lists = capacityBreakdownLists(unit, state.bedReleases, state.leaveBeds, now);
    expect(lists.onLeave.map((bed) => bed.id)).not.toContain("LB-d331");
    expect(capacityBreakdown(unit, state.bedReleases, state.leaveBeds, now).onLeave).toBe(lists.onLeave.length);
    const approved = onLeave("Involuntary inpatient order");
    expect(
      capacityBreakdownLists(unit, approved.bedReleases, approved.leaveBeds, now).onLeave.map((b) => b.id),
    ).toContain("LB-d331");
  });
});

describe("item 3: recording another form with no end time says the earlier end time goes", () => {
  const movement = { legalForm: { code: "3B", kind: "detention", dueAt: now + 120 } as LegalForm };

  it("says so for a different form or a continuation, in typed-time words", () => {
    const note = earlierEndTimeDroppedNote(movement, "6A", now, DAY_ZERO);
    expect(note).toMatch(/^Form 3B \(.+\) keeps its own line until someone records how it ended\.$/u); // 26 Dec 2026, Q10
    expect(note).not.toMatch(COUNTDOWN);
    expect(
      earlierEndTimeDroppedNote({ legalForm: { code: "5A", dueAt: now + 60 } as LegalForm }, "5B", now),
    ).not.toBeNull();
    // A same-code continuation still replaces the end time, so it still says so.
    expect(earlierEndTimeDroppedNote(movement, "3B", now, DAY_ZERO, false, true)).not.toBeNull();
  });

  it("says nothing for the same form, a new end time typed, no end time in force or an ended form", () => {
    expect(earlierEndTimeDroppedNote(movement, "3B", now)).toBeNull();
    expect(earlierEndTimeDroppedNote(movement, "6A", now, undefined, true)).toBeNull();
    expect(earlierEndTimeDroppedNote({ legalForm: { code: "3B" } as LegalForm }, "6A", now)).toBeNull();
    expect(
      earlierEndTimeDroppedNote({ legalForm: { ...movement.legalForm, endedBy: "revoked" } }, "6A", now),
    ).toBeNull();
    expect(earlierEndTimeDroppedNote(movement, undefined, now)).toBeNull();
  });
});

describe("item 8: a transport order whose typed end time has passed is said, not blocked", () => {
  const withOrder = (form: Partial<LegalForm>) =>
    ({
      ...seed.movements.find((m) => !m.closure)!,
      legalStatus: "Involuntary inpatient order" as Movement["legalStatus"],
      legalForm: { code: "4C", kind: "transport", ...form } as LegalForm,
      uploadedForms: [],
    }) as Movement;

  it("names the ended order with its typed time, only once that time has passed", () => {
    expect(transportOrderEndedWords(withOrder({ dueAt: now - 5 }), now, DAY_ZERO)).toMatch(/^Form 4C ended \S/u);
    expect(transportOrderEndedWords(withOrder({ dueAt: now + 5 }), now)).toBeUndefined();
    expect(transportOrderEndedWords(withOrder({}), now)).toBeUndefined();
    expect(transportOrderEndedWords(withOrder({ dueAt: now - 5, endedBy: "revoked" }), now)).toBeUndefined();
    expect(transportOrderEndedWords(withOrder({ code: "3B", dueAt: now - 5 }), now)).toBeUndefined();
  });

  it("keeps the check cleared and adds the information to the crew's order fact", () => {
    const passed = withOrder({ dueAt: now - 5 });
    const words = transportOrderFactWords(passed, seed.units, now, DAY_ZERO);
    expect(words).toMatch(/^Recorded · Form 4C ended \S.* · rule not signed$/u);
    expect(transportOrderFactWords(passed, seed.units)).toBe("Recorded · rule not signed");
  });
});

// ── D-332 follow-up (after PR #1759): the absence row's snooze check, Change return time, CTO end time.

describe("item 2: the absence row of a person with no status recorded is a real row", () => {
  it("can be snoozed or acknowledged, as only a recorded Voluntary is left out", () => {
    const absent = { absentWithoutLeave: { since: now - 10, steps: [] } };
    const blank = onLeave(undefined, absent);
    const stayId = blank.leaveBeds.at(-1)!.admissionId;
    const rowId = `${INBOX_CATEGORIES.absent_without_leave.idPrefix}${stayId}`;
    expect(inboxRowExists(blank, rowId)).toBe(true);
    expect(inboxRowExists(onLeave("Voluntary", absent), rowId)).toBe(false);
  });
});

describe("item 12: Change return time keeps the earlier time", () => {
  const change = (state: WardFlowState, expectedReturn: number, extra: Record<string, unknown> = {}) => {
    const bed = state.leaveBeds.find((b) => b.id === "LB-d331")!;
    return wardFlowReducer(state, {
      type: "CHANGE_LEAVE_RETURN_TIME",
      role: "ward",
      now,
      leaveBedId: bed.id,
      actingUnitId: bed.unitId,
      expectedReturn,
      ...extra,
    } as never);
  };

  it("records the typed time and keeps the one it replaced, with when and who", () => {
    const state = onLeave("Voluntary");
    const first = change(state, now + 240);
    const second = change(first, now + 300);
    expect(second.rejections.length).toBe(state.rejections.length);
    const bed = second.leaveBeds.find((b) => b.id === "LB-d331")!;
    expect(bed.expectedReturn).toBe(now + 300);
    expect(bed.earlierReturns?.map((entry) => entry.expectedReturn)).toEqual([now + 60, now + 240]);
    expect(bed.earlierReturns?.[0]).toMatchObject({ at: now });
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(second)))).toBe(true);
    // The kept times move with the demo clock like every other time.
    expect(shiftInstants(second, 60).leaveBeds.find((b) => b.id === "LB-d331")!.earlierReturns?.[0]).toMatchObject({
      at: now + 60,
      expectedReturn: now + 120,
    });
  });

  it("refuses a time not later than now, the same time, another unit and an absence", () => {
    const state = onLeave("Voluntary");
    for (const next of [
      change(state, now),
      change(state, now + 60),
      change(state, now + 240, { actingUnitId: "another-unit" }),
      change(onLeave("Voluntary", { absentWithoutLeave: { since: now - 1, steps: [] } }), now + 240),
    ]) {
      expect(next.rejections.length).toBeGreaterThan(state.rejections.length);
    }
  });

  it("is the ward's and the coordinator's to raise", () => {
    expect(EVENT_ROLE.CHANGE_LEAVE_RETURN_TIME).toEqual(["ward", "coordinator"]);
  });
});

describe("item 13: a community treatment order's typed end time, flagged like a form", () => {
  const quiet = seed.patients.find(
    (p) =>
      !p.communityTreatmentOrder &&
      !seed.admissions.some((a) => a.patientId === p.id && a.state !== "departed") &&
      !seed.movements.some((m) => m.patientId === p.id && !m.closure && m.stage !== "arrived"),
  )!;
  const record = (dueAt?: number) =>
    wardFlowReducer(seed, {
      type: "RECORD_COMMUNITY_TREATMENT_ORDER",
      role: "community",
      now,
      patientId: quiet.id,
      ...(dueAt === undefined ? {} : { dueAt }),
    });

  it("stores a typed end time later than now, refuses one that is not, and leaves it out when blank", () => {
    const stored = record(now + 600);
    expect(stored.patients.find((p) => p.id === quiet.id)!.communityTreatmentOrder!.dueAt).toBe(now + 600);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(stored)))).toBe(true);
    expect(record().patients.find((p) => p.id === quiet.id)!.communityTreatmentOrder!.dueAt).toBeUndefined();
    const refused = record(now);
    expect(refused.rejections.length).toBeGreaterThan(seed.rejections.length);
    expect(refused.patients.find((p) => p.id === quiet.id)!.communityTreatmentOrder).toBeUndefined();
  });

  it("keeps an ended order's typed end time when the next order is recorded", () => {
    const first = record(now + 600);
    const ended = wardFlowReducer(first, {
      type: "END_COMMUNITY_TREATMENT_ORDER",
      role: "community",
      now,
      patientId: quiet.id,
    });
    const next = wardFlowReducer(ended, {
      type: "RECORD_COMMUNITY_TREATMENT_ORDER",
      role: "community",
      now: now + 1,
      patientId: quiet.id,
    });
    const order = next.patients.find((p) => p.id === quiet.id)!.communityTreatmentOrder!;
    expect(order.earlier?.[0]?.dueAt).toBe(now + 600);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(next)))).toBe(true);
  });

  /** A seed person in a bed whose record holds an order in force with this typed end. */
  function inBedWithOrder(dueAt: number | undefined) {
    const stay = seed.admissions.find((a) => a.state === "occupied" && a.patientId)!;
    const patients = seed.patients.map((p) =>
      p.id === stay.patientId
        ? {
            ...p,
            communityTreatmentOrder: {
              form: "5A" as const,
              recordedAt: now - 1000,
              recordedBy: "Community team",
              ...(dueAt === undefined ? {} : { dueAt }),
            },
          }
        : p,
    );
    return { stay, rows: communityOrderEndStandings([stay], patients, now, thresholds) };
  }

  it("uses the Settings bands: amber soon, red urgent and passed, nothing beyond or with no end time", () => {
    expect(inBedWithOrder(now + thresholds.soonMinutes).rows.map((r) => r.standing)).toEqual(["soon"]);
    expect(inBedWithOrder(now + thresholds.urgentMinutes).rows.map((r) => r.standing)).toEqual(["urgent"]);
    expect(inBedWithOrder(now - 1).rows.map((r) => r.standing)).toEqual(["passed"]);
    expect(inBedWithOrder(now + thresholds.soonMinutes + 1).rows).toEqual([]);
    expect(inBedWithOrder(undefined).rows).toEqual([]);
  });

  it("reaches the ward desk's live alerts in typed-time words", () => {
    const { rows } = inBedWithOrder(now + 30);
    const { liveFormAlerts } = wardLiveFormAlerts({
      resolvePatientIdentity: () => ({ formalName: "Synthetic Person" }) as never,
      accepted: [],
      now,
      thresholds,
      overdueLeaveBeds: [],
      unit: seed.units[0]!,
      dayZero: DAY_ZERO,
      communityOrderEnds: rows,
    });
    expect(liveFormAlerts).toHaveLength(1);
    expect(liveFormAlerts[0]).toMatchObject({ tone: "critical", title: "Form 5A recorded end time" });
    expect(liveFormAlerts[0]!.countdown).toMatch(/^Ends \S/u);
    expect(`${liveFormAlerts[0]!.countdown} ${liveFormAlerts[0]!.text}`).not.toMatch(COUNTDOWN);
  });
});
