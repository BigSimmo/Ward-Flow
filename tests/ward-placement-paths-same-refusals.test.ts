/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { GENERAL_OBSERVATION } from "@/components/ward-management/ward-observation";

/**
 * A10 (mechanism review 1 Dec 2026): the pull, the planned arrival and the move to a numbered bed
 * ask the same physical-bed questions. This runs one refusal table through each path, so a gate
 * added to one cannot be forgotten on another. Nothing here loosens a gate; a gate that only one
 * path owns is listed below with its reason. Synthetic data only.
 */
const UNIT = "scgh-adult-open";
const NOW = 642;
const draft = {
  cohort: "Adult",
  security: "Open",
  sex: "Female",
  gender: "Female",
  observation: GENERAL_OBSERVATION,
  highAcuity: false,
  legalStatus: "Voluntary",
  urgency: 2,
  legalFormCode: null,
} as const;

function send(state: WardFlowState, event: WardFlowEvent) {
  const after = wardFlowReducer(state, event);
  expect(after.rejections, `setup ${event.type}`).toEqual(state.rejections);
  return after;
}

function base() {
  let state = seedWardFlowState();
  state = send(state, { type: "RAISE_REFERRAL", role: "ed", now: NOW, edId: "jhc-ed", draft });
  const movementId = state.movements.at(-1)!.id;
  state = send(state, { type: "REFER_TO_UNITS", role: "coordinator", now: NOW, movementId, unitIds: [UNIT] });
  state = send(state, {
    type: "ACCEPT_IN_PRINCIPLE",
    role: "ward",
    actingUnitId: UNIT,
    now: NOW,
    movementId,
    unitId: UNIT,
  });
  state = send(state, {
    type: "BOOK_PLANNED_ADMISSION",
    role: "coordinator",
    now: NOW,
    initials: "AB",
    sex: "Female",
    gender: "Female",
    reason: "respite",
    unitId: UNIT,
    expectedArrivalAt: NOW + 10,
    expectedStayDays: 7,
    legalStatus: "Voluntary",
    ageBand: "Adult",
    calendarDate: "2026-11-02",
  });
  return { state, movementId, plannedAdmissionId: state.plannedAdmissions.at(-1)!.id };
}

const paths = (movementId: string, plannedAdmissionId: string): Record<string, WardFlowEvent> => ({
  pull: { type: "PULL_PATIENT", role: "ward", actingUnitId: UNIT, now: NOW + 10, movementId, unitId: UNIT },
  plannedArrival: {
    type: "CONVERT_PLANNED_ADMISSION",
    role: "coordinator",
    now: NOW + 10,
    unitId: UNIT,
    plannedAdmissionId,
  },
});

function refused(state: WardFlowState, event: WardFlowEvent) {
  return wardFlowReducer(state, event).rejections.length > state.rejections.length;
}

describe("every path that takes a bed asks the same bed questions (A10)", () => {
  const { state, movementId, plannedAdmissionId } = base();
  const events = paths(movementId, plannedAdmissionId);

  it("control: with nothing wrong, the pull and the planned arrival are both accepted", () => {
    for (const [name, event] of Object.entries(events)) expect(refused(state, event), name).toBe(false);
  });

  const unit = state.units.find((candidate) => candidate.id === UNIT)!;
  const table: Array<{ name: string; break: (s: WardFlowState) => WardFlowState }> = [
    {
      name: "a closed ward takes no new admission",
      break: (s) => ({ ...s, units: s.units.map((u) => (u.id === UNIT ? { ...u, isClosed: true } : u)) }),
    },
    {
      name: "a ward confirming no allocatable beds has no Ready bed",
      break: (s) =>
        send(s, {
          type: "CONFIRM_CAPACITY",
          role: "ward",
          actingUnitId: UNIT,
          unitId: UNIT,
          now: NOW + 1,
          expectedRevision: unit.allocatable.revision ?? 0,
          value: 0,
        }),
    },
  ];

  for (const row of table) {
    it(`${row.name}: refused on every path`, () => {
      const broken = row.break(state);
      for (const [name, event] of Object.entries(events))
        expect(refused(broken, event), `${row.name} / ${name}`).toBe(true);
    });
  }

  it("moving a stay into a closed numbered bed is refused as well (the move path)", () => {
    const stay = state.admissions.find((a) => a.unitId === UNIT && a.state === "occupied");
    expect(stay, "an occupied stay").toBeDefined();
    let closed = state;
    let target: number | undefined;
    for (let n = 1; n <= unit.beds && target === undefined; n++) {
      const tried = wardFlowReducer(state, {
        type: "SET_BED_CLOSED",
        role: "ward",
        actingUnitId: UNIT,
        unitId: UNIT,
        now: NOW + 1,
        bedNumber: n,
        closed: true,
      });
      if (tried.rejections.length === state.rejections.length) {
        closed = tried;
        target = n;
      }
    }
    expect(target, "a free numbered bed that can be closed").toBeDefined();
    expect(
      refused(closed, {
        type: "PLACE_IN_BED",
        role: "ward",
        actingUnitId: UNIT,
        now: NOW + 2,
        admissionId: stay!.id,
        bedNumber: target!,
      } as WardFlowEvent),
    ).toBe(true);
  });
});

/*
 * Gates one path owns on purpose (not a gap to close without a ruling):
 * - Observation level "Not recorded" refuses a pull (D-188). A booking records none, so the planned
 *   arrival is let in and the ward records one afterwards (root-cause fix 3.5, Josh 13 Nov 2026).
 * - PLACE_IN_BED moves an existing stay inside its own ward: it has no gender, legal or staffing
 *   gate because nobody new arrives; it asks only bed-number, held-bed and bed-kind questions.
 */
