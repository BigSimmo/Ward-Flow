import { describe, expect, it } from "vitest";
import { seedWardFlowStateAt, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { ABSENCE_STEPS, absenceStepsFor } from "@/components/ward-management/ward-model";
import { shiftInstants } from "@/components/ward-management/ward-reanchor";

/**
 * D-38 (9 October 2026): absent without leave rides on the stay's held bed, and a community
 * treatment order is a field on the patient record. Both hold ids, fixed choices and times only.
 */
const NOW = 10 * 60 + 42;

type SeedState = ReturnType<typeof seedWardFlowStateAt>;

/** A patient with no order and nothing open: a CTO is refused during an open placement or stay. */
function quietPatient(state: SeedState) {
  return state.patients.find(
    (p) =>
      !p.communityTreatmentOrder &&
      !state.admissions.some((a) => a.patientId === p.id && a.state !== "departed") &&
      !state.movements.some((m) => m.patientId === p.id && !m.closure && m.stage !== "arrived"),
  )!;
}

function occupiedStay() {
  const state = seedWardFlowStateAt(0);
  // D-439: the sample holds both statuses; absence without leave is the involuntary stay's story.
  const involuntary = new Set(state.patients.filter((p) => p.legalStatus === "Involuntary inpatient").map((p) => p.id));
  const stay = state.admissions.find(
    (a) =>
      a.state === "occupied" &&
      a.patientId !== undefined &&
      a.patientId !== null &&
      involuntary.has(a.patientId) &&
      a.awayAtEmergencyDepartmentSince === null &&
      !state.leaveBeds.some((bed) => bed.admissionId === a.id),
  )!;
  return { state, stay };
}

describe("absent without leave (D-38)", () => {
  it("holds the bed for a stay that was on the ward, without moving any other bed", () => {
    const { state, stay } = occupiedStay();
    const next = wardFlowReducer(state, {
      type: "RECORD_ABSENT_WITHOUT_LEAVE",
      role: "ward",
      now: NOW,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
    });
    const bed = next.leaveBeds.find((b) => b.admissionId === stay.id)!;
    expect(bed.absentWithoutLeave).toEqual({ since: NOW, steps: [] });
    expect(next.leaveBeds).toHaveLength(state.leaveBeds.length + 1);
    expect(next.admissions).toEqual(state.admissions);
  });

  it("turns an existing leave into an absence rather than adding a second held bed", () => {
    const { state, stay } = occupiedStay();
    const onLeave = wardFlowReducer(state, {
      type: "RECORD_LEAVE_BED",
      role: "ward",
      now: NOW,
      unitId: stay.unitId,
      actingUnitId: stay.unitId,
      admissionId: stay.id,
      expectedReturn: NOW + 240,
    });
    const absent = wardFlowReducer(onLeave, {
      type: "RECORD_ABSENT_WITHOUT_LEAVE",
      role: "ward",
      now: NOW + 300,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
    });
    expect(absent.leaveBeds).toHaveLength(onLeave.leaveBeds.length);
    const bed = absent.leaveBeds.find((b) => b.admissionId === stay.id)!;
    expect(bed.expectedReturn).toBe(NOW + 240);
    expect(bed.absentWithoutLeave?.since).toBe(NOW + 300);
  });

  it("records each missing person step once, and refuses a step with no absence", () => {
    const { state, stay } = occupiedStay();
    const refused = wardFlowReducer(state, {
      type: "RECORD_ABSENCE_STEP",
      role: "ward",
      now: NOW,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
      step: "searched",
    });
    expect(refused.rejections[0]?.reason).toMatch(/not recorded absent without leave/);

    let next = wardFlowReducer(state, {
      type: "RECORD_ABSENT_WITHOUT_LEAVE",
      role: "ward",
      now: NOW,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
    });
    for (const [i, step] of ABSENCE_STEPS.entries()) {
      next = wardFlowReducer(next, {
        type: "RECORD_ABSENCE_STEP",
        role: "ward",
        now: NOW + i + 1,
        admissionId: stay.id,
        actingUnitId: stay.unitId,
        step,
      });
    }
    const steps = next.leaveBeds.find((b) => b.admissionId === stay.id)!.absentWithoutLeave!.steps;
    expect(steps.map((done) => done.step)).toEqual([...ABSENCE_STEPS]);
    // Audit A3-2 added the return order step, so the times follow the step list.
    expect(steps.map((done) => done.at)).toEqual(ABSENCE_STEPS.map((_, i) => NOW + i + 1));
    const again = wardFlowReducer(next, {
      type: "RECORD_ABSENCE_STEP",
      role: "ward",
      now: NOW + 20,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
      step: "searched",
    });
    expect(again.rejections[0]?.reason).toMatch(/already recorded/);
  });

  it("refuses a step timed before the absence began, and a saved one that is", () => {
    const { state, stay } = occupiedStay();
    const absent = wardFlowReducer(state, {
      type: "RECORD_ABSENT_WITHOUT_LEAVE",
      role: "ward",
      now: NOW,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
    });
    const early = wardFlowReducer(absent, {
      type: "RECORD_ABSENCE_STEP",
      role: "ward",
      now: NOW - 5,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
      step: "searched",
    });
    expect(early.rejections.at(-1)?.reason).toMatch(/before the absence began/);
    expect(early.leaveBeds).toEqual(absent.leaveBeds);
    const saved = {
      ...absent,
      leaveBeds: absent.leaveBeds.map((bed) =>
        bed.absentWithoutLeave
          ? { ...bed, absentWithoutLeave: { since: NOW, steps: [{ step: "searched", at: NOW - 5 }] } }
          : bed,
      ),
    };
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(saved)))).toBe(false);
    const withText = {
      ...absent,
      leaveBeds: absent.leaveBeds.map((bed) =>
        bed.absentWithoutLeave ? { ...bed, absentWithoutLeave: { ...bed.absentWithoutLeave, note: "typed" } } : bed,
      ),
    };
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(withText)))).toBe(false);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(absent)))).toBe(true);
  });

  it("refuses another ward, a stay that is not in a bed, and a second absence", () => {
    const { state, stay } = occupiedStay();
    const otherUnit = state.units.find((u) => u.id !== stay.unitId)!.id;
    const wrongWard = wardFlowReducer(state, {
      type: "RECORD_ABSENT_WITHOUT_LEAVE",
      role: "ward",
      now: NOW,
      admissionId: stay.id,
      actingUnitId: otherUnit,
    });
    expect(wrongWard.rejections[0]?.reason).toMatch(/acting as unit/);
    const notInBed = state.admissions.find((a) => a.state !== "occupied");
    if (notInBed) {
      const refused = wardFlowReducer(state, {
        type: "RECORD_ABSENT_WITHOUT_LEAVE",
        role: "ward",
        now: NOW,
        admissionId: notInBed.id,
        actingUnitId: notInBed.unitId,
      });
      expect(refused.rejections[0]?.reason).toMatch(/only somebody occupying a bed/);
    }
    const once = wardFlowReducer(state, {
      type: "RECORD_ABSENT_WITHOUT_LEAVE",
      role: "ward",
      now: NOW,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
    });
    const twice = wardFlowReducer(once, {
      type: "RECORD_ABSENT_WITHOUT_LEAVE",
      role: "ward",
      now: NOW + 5,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
    });
    expect(twice.rejections[0]?.reason).toMatch(/already recorded absent/);
  });

  it("ends on return through END_LEAVE_BED, and a saved absence reloads", () => {
    const { state, stay } = occupiedStay();
    let next = wardFlowReducer(state, {
      type: "RECORD_ABSENT_WITHOUT_LEAVE",
      role: "ward",
      now: NOW,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
    });
    next = wardFlowReducer(next, {
      type: "RECORD_ABSENCE_STEP",
      role: "ward",
      now: NOW + 3,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
      step: "police_notified",
    });
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(next)))).toBe(true);

    const bad = JSON.parse(JSON.stringify(next));
    const badBed = bad.leaveBeds.find((b: { admissionId: string }) => b.admissionId === stay.id);
    badBed.absentWithoutLeave.steps = [{ step: "typed_step", at: NOW }];
    expect(isValidStoredWardFlowState(bad)).toBe(false);

    const bed = next.leaveBeds.find((b) => b.admissionId === stay.id)!;
    const back = wardFlowReducer(next, {
      type: "END_LEAVE_BED",
      role: "ward",
      now: NOW + 30,
      leaveBedId: bed.id,
      actingUnitId: stay.unitId,
    });
    expect(back.leaveBeds.some((b) => b.admissionId === stay.id)).toBe(false);
  });
});

describe("re-anchoring the demo clock (D-38)", () => {
  it("moves an absence's start, its step times and a CTO's recorded time with every other time", () => {
    const { state, stay } = occupiedStay();
    let next = wardFlowReducer(state, {
      type: "RECORD_ABSENT_WITHOUT_LEAVE",
      role: "ward",
      now: NOW,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
    });
    next = wardFlowReducer(next, {
      type: "RECORD_ABSENCE_STEP",
      role: "ward",
      now: NOW + 5,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
      step: "searched",
    });
    const quiet = quietPatient(next);
    next = wardFlowReducer(next, {
      type: "RECORD_COMMUNITY_TREATMENT_ORDER",
      role: "community",
      now: NOW,
      patientId: quiet.id,
    });
    const shifted = shiftInstants(next, 60);
    const absence = shifted.leaveBeds.find((b) => b.admissionId === stay.id)!.absentWithoutLeave!;
    expect(absence.since).toBe(NOW + 60);
    expect(absence.steps[0]).toEqual({ step: "searched", at: NOW + 65 });
    expect(shifted.patients.find((p) => p.id === quiet.id)!.communityTreatmentOrder!.recordedAt).toBe(NOW + 60);
  });
});

describe("community treatment order (D-38)", () => {
  it("keeps an ended order when a second is recorded, so the first is never erased (D-40)", () => {
    const state = seedWardFlowStateAt(0);
    const patient = quietPatient(state);
    const step = (
      s: typeof state,
      type: "RECORD_COMMUNITY_TREATMENT_ORDER" | "END_COMMUNITY_TREATMENT_ORDER",
      now: number,
    ) => wardFlowReducer(s, { type, role: "community", now, patientId: patient.id });
    let next = step(state, "RECORD_COMMUNITY_TREATMENT_ORDER", NOW);
    next = step(next, "END_COMMUNITY_TREATMENT_ORDER", NOW + 10);
    next = step(next, "RECORD_COMMUNITY_TREATMENT_ORDER", NOW + 20);
    next = step(next, "END_COMMUNITY_TREATMENT_ORDER", NOW + 30);
    next = step(next, "RECORD_COMMUNITY_TREATMENT_ORDER", NOW + 40);
    const order = next.patients.find((p) => p.id === patient.id)!.communityTreatmentOrder!;
    expect(order.recordedAt).toBe(NOW + 40);
    expect(order.endedAt).toBeUndefined();
    expect(order.earlier?.map((e) => [e.recordedAt, e.endedAt])).toEqual([
      [NOW, NOW + 10],
      [NOW + 20, NOW + 30],
    ]);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(next)))).toBe(true);

    const shifted = shiftInstants(next, 60);
    const moved = shifted.patients.find((p) => p.id === patient.id)!.communityTreatmentOrder!;
    expect(moved.earlier?.[0]).toMatchObject({ recordedAt: NOW + 60, endedAt: NOW + 70 });

    const bad = JSON.parse(JSON.stringify(next));
    const badOrder = bad.patients.find((p: { id: string }) => p.id === patient.id).communityTreatmentOrder;
    delete badOrder.earlier[0].endedAt;
    expect(isValidStoredWardFlowState(bad)).toBe(false);
    badOrder.earlier[0].endedAt = NOW + 10;
    badOrder.earlier[0].lapsesAt = NOW + 100;
    expect(isValidStoredWardFlowState(bad)).toBe(false);
  });

  it("records Form 5A with time and role only, refuses a second, and ends on request", () => {
    const state = seedWardFlowStateAt(0);
    const patient = quietPatient(state);
    const recorded = wardFlowReducer(state, {
      type: "RECORD_COMMUNITY_TREATMENT_ORDER",
      role: "community",
      now: NOW,
      patientId: patient.id,
    });
    const order = recorded.patients.find((p) => p.id === patient.id)!.communityTreatmentOrder!;
    expect(order.form).toBe("5A");
    expect(order.recordedAt).toBe(NOW);
    expect(Object.keys(order).sort()).toEqual(["form", "recordedAt", "recordedBy"]);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(recorded)))).toBe(true);

    const second = wardFlowReducer(recorded, {
      type: "RECORD_COMMUNITY_TREATMENT_ORDER",
      role: "community",
      now: NOW + 1,
      patientId: patient.id,
    });
    expect(second.rejections[0]?.reason).toMatch(/already has a community treatment order/);

    const ended = wardFlowReducer(recorded, {
      type: "END_COMMUNITY_TREATMENT_ORDER",
      role: "community",
      now: NOW + 2,
      patientId: patient.id,
    });
    expect(ended.patients.find((p) => p.id === patient.id)!.communityTreatmentOrder?.endedAt).toBe(NOW + 2);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(ended)))).toBe(true);

    // D-40: a second order after an ended one is accepted, and the ended Form 5A is kept in
    // `earlier` rather than overwritten, so Documents still lists it as Closed.
    const afterEnded = wardFlowReducer(ended, {
      type: "RECORD_COMMUNITY_TREATMENT_ORDER",
      role: "community",
      now: NOW + 3,
      patientId: patient.id,
    });
    expect(afterEnded.rejections).toEqual(ended.rejections);
    const reordered = afterEnded.patients.find((p) => p.id === patient.id)!.communityTreatmentOrder!;
    expect(reordered.recordedAt).toBe(NOW + 3);
    expect(reordered.earlier?.[0]?.endedAt).toBe(NOW + 2);
  });

  it("refuses a saved order with a lapse time or any field beyond form, time and role", () => {
    const state = seedWardFlowStateAt(0);
    const patient = quietPatient(state);
    const recorded = wardFlowReducer(state, {
      type: "RECORD_COMMUNITY_TREATMENT_ORDER",
      role: "community",
      now: NOW,
      patientId: patient.id,
    });
    const bad = JSON.parse(JSON.stringify(recorded));
    bad.patients.find((p: { id: string }) => p.id === patient.id).communityTreatmentOrder.lapsesAt = NOW + 100;
    expect(isValidStoredWardFlowState(bad)).toBe(false);
  });

  it("refuses an order while the patient has an open stay, which the page would otherwise hide", () => {
    const { state, stay } = occupiedStay();
    const refused = wardFlowReducer(state, {
      type: "RECORD_COMMUNITY_TREATMENT_ORDER",
      role: "community",
      now: NOW,
      patientId: stay.patientId!,
    });
    expect(refused.patients.find((p) => p.id === stay.patientId)!.communityTreatmentOrder).toBeUndefined();
    expect(refused.rejections.at(-1)?.reason).toMatch(/open placement or stay/);
  });

  // A patient whose stays are all waitlisted or pulled, with no occupied stay or open placement.
  function onlyWaitingOrPulled(state: ReturnType<typeof seedWardFlowStateAt>, patientId: string) {
    const stays = state.admissions.filter((a) => a.patientId === patientId);
    const waiting = stays.some((a) => a.state === "waitlisted" || a.state === "pulled");
    const occupied = stays.some((a) => a.state === "occupied");
    const placing = state.movements.some((m) => m.patientId === patientId && !m.closure && m.stage !== "arrived");
    return waiting && !occupied && !placing;
  }

  it("records an order for a patient whose only stay is waitlisted or pulled, as the page shows them Not active", () => {
    const state = seedWardFlowStateAt(0);
    const waiting = state.patients.find((p) => !p.communityTreatmentOrder && onlyWaitingOrPulled(state, p.id));
    expect(waiting, "the seed needs a waitlisted or pulled patient with nothing else open").toBeDefined();
    const next = wardFlowReducer(state, {
      type: "RECORD_COMMUNITY_TREATMENT_ORDER",
      role: "coordinator",
      now: NOW,
      patientId: waiting!.id,
    });
    expect(next.rejections).toEqual(state.rejections);
    expect(next.patients.find((p) => p.id === waiting!.id)!.communityTreatmentOrder).toBeDefined();
  });

  it("names the coordinator, not the ward, when the coordinator starts leave or marks an absence", () => {
    const { state, stay } = occupiedStay();
    const onLeave = wardFlowReducer(state, {
      type: "RECORD_LEAVE_BED",
      role: "coordinator",
      now: NOW,
      unitId: stay.unitId,
      actingUnitId: stay.unitId,
      admissionId: stay.id,
      expectedReturn: NOW + 120,
    });
    expect(onLeave.leaveBeds.find((bed) => bed.admissionId === stay.id)?.confirmedBy).toBe("Bed coordinator");
    const absent = wardFlowReducer(state, {
      type: "RECORD_ABSENT_WITHOUT_LEAVE",
      role: "coordinator",
      now: NOW,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
    });
    expect(absent.leaveBeds.find((bed) => bed.admissionId === stay.id)?.confirmedBy).toBe("Bed coordinator");
  });

  it("is the community team's to record, not a ward's", () => {
    const state = seedWardFlowStateAt(0);
    const refused = wardFlowReducer(state, {
      type: "RECORD_COMMUNITY_TREATMENT_ORDER",
      role: "ward",
      now: NOW,
      patientId: state.patients[0]!.id,
    });
    expect(refused.patients[0]!.communityTreatmentOrder).toBeUndefined();
    expect(refused.rejections.length).toBeGreaterThan(state.rejections.length);
  });
});

describe("absence steps by legal status (A3-13, audit r1 item 5)", () => {
  it("drops the return order step for a voluntary patient and keeps it for a person on an order", () => {
    expect(absenceStepsFor(true)).not.toContain("return_order_made");
    expect(absenceStepsFor(true)).toHaveLength(ABSENCE_STEPS.length - 1);
    expect(absenceStepsFor(false)).toEqual(ABSENCE_STEPS);
  });

  it("refuses a return order step on a voluntary stay on the server too, and keeps it for an involuntary one", () => {
    const state = seedWardFlowStateAt(0);
    const statusOf = (a: (typeof state.admissions)[number]) =>
      state.movements.find((m) => m.admissionId === a.id)?.legalStatus ??
      state.patients.find((p) => p.id === a.patientId)?.legalStatus ??
      "";
    // The first stay of each kind that can be recorded absent (not already away or on leave).
    const absentStay = (status: RegExp) => {
      for (const stay of state.admissions) {
        if (stay.state !== "occupied" || !status.test(statusOf(stay))) continue;
        // A voluntary movement for a patient whose record says involuntary still counts as involuntary.
        if (/^involuntary/i.test(state.patients.find((p) => p.id === stay.patientId)?.legalStatus ?? "")) {
          if (status.test("Voluntary")) continue;
        }
        const absent = wardFlowReducer(state, {
          type: "RECORD_ABSENT_WITHOUT_LEAVE",
          role: "ward",
          now: NOW,
          admissionId: stay.id,
          actingUnitId: stay.unitId,
        });
        if (absent.leaveBeds.find((b) => b.admissionId === stay.id)?.absentWithoutLeave) return { stay, absent };
      }
      throw new Error(`no stay matching ${status}`);
    };
    const step = ({ stay, absent }: ReturnType<typeof absentStay>) =>
      wardFlowReducer(absent, {
        type: "RECORD_ABSENCE_STEP",
        role: "ward",
        now: NOW + 1,
        admissionId: stay.id,
        actingUnitId: stay.unitId,
        step: "return_order_made",
      });
    const voluntary = absentStay(/^voluntary\b/i);
    expect(step(voluntary).rejections.at(-1)?.reason).toBe("A return order is not needed for a voluntary stay");
    const involuntary = absentStay(/^involuntary\b/i);
    const kept = step(involuntary);
    expect(kept.leaveBeds.find((b) => b.admissionId === involuntary.stay.id)!.absentWithoutLeave!.steps).toEqual([
      { step: "return_order_made", at: NOW + 1 },
    ]);
  });
});
