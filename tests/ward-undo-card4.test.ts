// Bug-hunt card 4 (Josh, 7 Dec 2026): seven steps that had no Undo now come back from the standard
// toast, exactly: leave start, a hold-up (and a long-stay reason), the discharge date, a seclusion
// start, form details (including "How it ended: Revoked") and an escalation. Synthetic data only.
import { describe, expect, it } from "vitest";

import { DISCHARGE_BARRIERS } from "@/components/ward-management/ward-admissions";
import { BED_RELEASE_BLOCKERS, DISCHARGE_DELAY_CLEAR_REASONS } from "@/components/ward-management/ward-change-reasons";
import { ESCALATION_STEP_ROLE } from "@/components/ward-management/escalation/escalation-calls";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { edWaitStep } from "@/components/ward-management/ward-ed-wait-steps";
import { isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { UNDO_WINDOW_MINUTES, undoRecordSeqFor, undoStepSubjectId } from "@/components/ward-management/ward-undo";

const NOW = NOW_ANCHOR;
const SLICES = [
  "units",
  "bedReleases",
  "admissions",
  "movements",
  "leaveBeds",
  "patients",
  "referrals",
  "notices",
] as const;
const strip = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value ?? null, (key, item: unknown) => (key === "revision" ? undefined : item)));
const world = (state: WardFlowState) =>
  Object.fromEntries(SLICES.map((slice) => [slice, strip((state as Record<string, unknown>)[slice])]));

/** Takes the step, then its Undo: the world is back as it was, and a second Undo is refused. */
function expectExactUndo(state: WardFlowState, step: WardFlowEvent, undo: WardFlowEvent) {
  const done = wardFlowReducer(state, step);
  expect(done.rejections, `${step.type} is accepted`).toEqual(state.rejections);
  expect(world(done)).not.toEqual(world(state));
  const undone = wardFlowReducer(done, undo);
  expect(undone.rejections, `${undo.type} is accepted`).toEqual(state.rejections);
  for (const slice of SLICES) expect(world(undone)[slice], `Undo restores ${slice}`).toEqual(world(state)[slice]);
  expect(undone.auditEvents.at(-1)).toMatchObject({ action: undo.type, outcome: "accepted" });
  expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify({ ...undone, rejections: [] })))).toBe(true);
  expect(wardFlowReducer(undone, { ...undo, now: undo.now + 1 }).rejections.length).toBe(state.rejections.length + 1);
  return done;
}

function stay() {
  const state = seedWardFlowState();
  const occupied = state.admissions.find(
    (admission) =>
      admission.state === "occupied" && !state.leaveBeds.some((leave) => leave.admissionId === admission.id),
  )!;
  return { state, occupied, unitId: occupied.unitId };
}

describe("Undo for steps that had none (bug-hunt card 4)", () => {
  it("takes back a leave start, so no leave bed is held", () => {
    const { state, occupied, unitId } = stay();
    const step: WardFlowEvent = {
      type: "RECORD_LEAVE_BED",
      role: "ward",
      now: NOW,
      unitId,
      actingUnitId: unitId,
      admissionId: occupied.id,
      expectedReturn: NOW + 240,
    };
    const undo: WardFlowEvent = {
      type: "UNDO_BED_STEP",
      role: "ward",
      now: NOW + 1,
      actingUnitId: unitId,
      admissionId: occupied.id,
      stayStep: "leave-start",
    };
    const done = expectExactUndo(state, step, undo);
    expect(done.leaveBeds.length).toBe(state.leaveBeds.length + 1);
    expect(undoStepSubjectId(step)).toBe(`leave-start:${occupied.id}`);
    expect(undoStepSubjectId(undo)).toBe(undoStepSubjectId(step));
  });

  it("takes back a call outcome on Who to call, and keeps both in the history (REG-235)", () => {
    const state = seedWardFlowState();
    const waiting = state.movements.find(
      (movement) => isOpen(movement) && isWaitingInEd(movement) && edWaitStep(NOW - movement.openedAt)?.step === 1,
    )!;
    const step: WardFlowEvent = {
      type: "RECORD_ESCALATION_CALL",
      role: "ed",
      now: NOW,
      movementId: waiting.id,
      step: 1,
      roleCalled: ESCALATION_STEP_ROLE[1],
      outcome: "no_answer",
    };
    const done = expectExactUndo(state, step, {
      type: "UNDO_ED_STEP",
      role: "ed",
      now: NOW + 1,
      movementId: waiting.id,
    });
    expect(done.auditEvents.at(-1)).toMatchObject({ action: "RECORD_ESCALATION_CALL", outcome: "accepted" });
  });

  it("takes back a changed discharge date, and refuses once the date has moved again", () => {
    const { state, occupied, unitId } = stay();
    const date = (now: number, at: number): WardFlowEvent => ({
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "ward",
      now,
      actingUnitId: unitId,
      admissionId: occupied.id,
      expectedDischargeAt: at,
    });
    const undo: WardFlowEvent = {
      type: "UNDO_BED_STEP",
      role: "ward",
      now: NOW + 1,
      actingUnitId: unitId,
      admissionId: occupied.id,
      stayStep: "discharge-date",
    };
    const done = expectExactUndo(state, date(NOW, NOW + 600), undo);
    // The first toast's Undo names its own record, so a later change of date makes it refuse.
    const recordSeq = undoRecordSeqFor(done.undoRecords, "UNDO_BED_STEP", undoStepSubjectId(undo));
    expect(recordSeq).toBeDefined();
    const moved = wardFlowReducer(done, date(NOW + 2, NOW + 900));
    expect(wardFlowReducer(moved, { ...undo, now: NOW + 3, recordSeq }).rejections.length).toBe(
      moved.rejections.length + 1,
    );
  });

  it("takes back a hold-up and a long-stay reason, each on its own", () => {
    const { state, occupied, unitId } = stay();
    const undo = (now: number): WardFlowEvent => ({
      type: "UNDO_BED_STEP",
      role: "ward",
      now,
      actingUnitId: unitId,
      admissionId: occupied.id,
      stayStep: "hold-up",
    });
    const hold: WardFlowEvent = {
      type: "RECORD_STAY_DISCHARGE_BLOCKER",
      role: "ward",
      now: NOW,
      actingUnitId: unitId,
      admissionId: occupied.id,
      blocker: BED_RELEASE_BLOCKERS[0],
    };
    const held = expectExactUndo(state, hold, undo(NOW + 1));
    // Clearing it is the same step the other way, and comes back too.
    expectExactUndo(
      held,
      {
        type: "CLEAR_STAY_DISCHARGE_BLOCKER",
        role: "ward",
        now: NOW + 2,
        actingUnitId: unitId,
        admissionId: occupied.id,
        reason: DISCHARGE_DELAY_CLEAR_REASONS[0],
      } as WardFlowEvent,
      undo(NOW + 3),
    );
    expectExactUndo(
      state,
      {
        type: "SET_DISCHARGE_BARRIER",
        role: "ward",
        now: NOW,
        actingUnitId: unitId,
        admissionId: occupied.id,
        barrier: DISCHARGE_BARRIERS[0],
      },
      undo(NOW + 1),
    );
  });

  it("takes back a changed reason in one step: the old reason, the hold-up and the ready reason (PJ-10, REG-52, R2-6-1)", () => {
    const { state: seeded, occupied, unitId } = stay();
    const open = seeded.bedReleases.find(
      (release) =>
        release.state !== "discharged" &&
        seeded.admissions.some((admission) => admission.id === release.admissionId && admission.state === "occupied"),
    )!;
    const undo = (admissionId: string, actingUnitId: string, now: number): WardFlowEvent => ({
      type: "UNDO_BED_STEP",
      role: "ward",
      now,
      actingUnitId,
      admissionId,
      stayStep: "hold-up",
    });
    for (const [admissionId, actingUnitId] of [
      [occupied.id, unitId],
      [open.admissionId!, open.unitId],
    ] as const) {
      const base = { role: "ward", now: NOW, actingUnitId, admissionId } as const;
      const state = {
        ...seeded,
        admissions: seeded.admissions.map((admission) =>
          admission.id === admissionId
            ? {
                ...admission,
                dischargeBarrier: "NDIS" as const,
                clinicallyReadySince: Math.floor(NOW / 1440) * 1440,
                delayedDischargeReason: "NDIS" as const,
              }
            : admission,
        ),
      };
      const held = expectExactUndo(
        state,
        {
          ...base,
          type: "SET_DISCHARGE_BARRIER",
          barrier: "SAT / Public Guardian",
          blocker: "Awaiting pharmacy",
          readyReason: "SAT / Public Guardian",
        },
        undo(admissionId, actingUnitId, NOW + 1),
      );
      expect(held.admissions.find((admission) => admission.id === admissionId)).toMatchObject({
        dischargeBarrier: "SAT / Public Guardian",
        blockReason: "Awaiting pharmacy",
        delayedDischargeReason: "SAT / Public Guardian",
      });
      for (const release of held.bedReleases)
        if (release.admissionId === admissionId && release.state !== "discharged")
          expect(release.blocker).toBe("Awaiting pharmacy");
      const cleared = expectExactUndo(
        held,
        { ...base, now: NOW + 2, type: "SET_DISCHARGE_BARRIER", barrier: null, blocker: null },
        undo(admissionId, actingUnitId, NOW + 3),
      );
      expect(cleared.admissions.find((admission) => admission.id === admissionId)).toMatchObject({
        dischargeBarrier: null,
        blockReason: null,
      });
    }
  });

  it("takes back a seclusion start", () => {
    const { state, occupied, unitId } = stay();
    expectExactUndo(
      state,
      {
        type: "RECORD_RESTRICTIVE_PRACTICE_START",
        role: "ward",
        now: NOW,
        unitId,
        actingUnitId: unitId,
        admissionId: occupied.id,
        practice: "seclusion",
        startedAt: NOW - 20,
      } as WardFlowEvent,
      {
        type: "UNDO_BED_STEP",
        role: "ward",
        now: NOW + 1,
        actingUnitId: unitId,
        admissionId: occupied.id,
        stayStep: "seclusion-start",
      },
    );
  });

  it("refuses another ward's Undo and an Undo after the window", () => {
    const { state, occupied, unitId } = stay();
    const other = state.units.find((unit) => unit.id !== unitId)!;
    const done = wardFlowReducer(state, {
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "ward",
      now: NOW,
      actingUnitId: unitId,
      admissionId: occupied.id,
      expectedDischargeAt: NOW + 600,
    });
    const undo = { type: "UNDO_BED_STEP", role: "ward", admissionId: occupied.id, stayStep: "discharge-date" } as const;
    expect(wardFlowReducer(done, { ...undo, now: NOW + 1, actingUnitId: other.id }).rejections.length).toBe(1);
    expect(
      wardFlowReducer(done, { ...undo, now: NOW + UNDO_WINDOW_MINUTES + 1, actingUnitId: unitId }).rejections.length,
    ).toBe(1);
  });

  it("takes back saved form details and a form ended as revoked", () => {
    const state = wardFlowReducer(seedWardFlowState(), {
      type: "RECORD_LEGAL_FORM_WRITTEN",
      role: "ed",
      now: NOW,
      movementId: "WF-001",
      formCode: "1A",
      writtenAt: NOW - 30,
      paperExpiresAt: NOW + 120,
    });
    expect(state.rejections).toEqual(seedWardFlowState().rejections);
    expectExactUndo(
      state,
      {
        type: "RECORD_LEGAL_FORM_DETAILS",
        role: "ed",
        now: NOW + 3,
        movementId: "WF-001",
        formCode: "1A",
        endedBy: "revoked",
      } as WardFlowEvent,
      { type: "UNDO_LEGAL_FORM_RECORD", role: "ed", now: NOW + 4, movementId: "WF-001" },
    );
  });

  it("takes back an escalation to the State bed desk", () => {
    const state = seedWardFlowState();
    const target = state.movements.find((movement) => !movement.closure && !movement.escalation)!;
    expectExactUndo(
      state,
      {
        type: "RECORD_ESCALATION",
        role: "coordinator",
        now: NOW,
        movementId: target.id,
        triedUnitIds: [state.units[0]!.id],
        contact: "State bed desk",
      },
      { type: "UNDO_ED_STEP", role: "coordinator", now: NOW + 1, movementId: target.id },
    );
  });
});
