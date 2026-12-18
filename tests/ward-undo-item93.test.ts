// Item 93 (18 Dec 2026, the D-421 pattern): the weekend discharge "Reviewed" tick and a long stay's
// "Escalated to" come back from the standard Undo toast, exactly, and refuse once the stay has
// changed since. Synthetic data only.
import { describe, expect, it } from "vitest";

import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { undoRecordSeqFor, undoStepSubjectId } from "@/components/ward-management/ward-undo";

const NOW = NOW_ANCHOR;
const strip = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null));

function occupied(state: WardFlowState) {
  const found = state.admissions.find((admission) => admission.state === "occupied");
  if (!found) throw new Error("the seed has no occupied stay");
  return found;
}

/** Takes the step, then its Undo: admissions are back as they were, and a second Undo is refused. */
function expectExactUndo(state: WardFlowState, step: WardFlowEvent, undo: WardFlowEvent) {
  const done = wardFlowReducer(state, step);
  expect(done.rejections, `${step.type} is accepted`).toEqual(state.rejections);
  expect(strip(done.admissions)).not.toEqual(strip(state.admissions));
  const undone = wardFlowReducer(done, undo);
  expect(undone.rejections, `${undo.type} is accepted`).toEqual(state.rejections);
  expect(strip(undone.admissions)).toEqual(strip(state.admissions));
  expect(undone.auditEvents.at(-1)).toMatchObject({ action: undo.type, outcome: "accepted" });
  expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify({ ...undone, rejections: [] })))).toBe(true);
  expect(wardFlowReducer(undone, { ...undo, now: undo.now + 1 }).rejections.length).toBe(state.rejections.length + 1);
  return done;
}

describe("Undo for the weekend review tick and a long stay's escalation (item 93)", () => {
  const weekendStart = NOW + 2 * MINUTES_PER_DAY;

  it("takes back a weekend discharge review tick, for a ward and for the coordinator", () => {
    const state = seedWardFlowState();
    const stay = occupied(state);
    const tick: WardFlowEvent = {
      type: "MARK_WEEKEND_DISCHARGE_REVIEWED",
      role: "ward",
      now: NOW + 5,
      actingUnitId: stay.unitId,
      admissionId: stay.id,
      weekendStart,
    };
    const undo: WardFlowEvent = {
      type: "UNDO_BED_STEP",
      role: "ward",
      now: NOW + 6,
      actingUnitId: stay.unitId,
      admissionId: stay.id,
      stayStep: "weekend-review",
    };
    const done = expectExactUndo(state, tick, undo);
    expect(undoStepSubjectId(tick)).toBe(`weekend-review:${stay.id}`);
    expect(undoStepSubjectId(undo)).toBe(undoStepSubjectId(tick));
    expect(undoRecordSeqFor(done.undoRecords, "UNDO_BED_STEP", undoStepSubjectId(undo))).toBeDefined();
    // The coordinator may take back a ward's tick; another ward may not.
    expect(
      wardFlowReducer(done, {
        type: "UNDO_BED_STEP",
        role: "coordinator",
        now: NOW + 6,
        admissionId: stay.id,
        stayStep: "weekend-review",
      }).rejections.length,
    ).toBe(state.rejections.length);
    expect(wardFlowReducer(done, { ...undo, actingUnitId: "another-ward" }).rejections.length).toBe(
      state.rejections.length + 1,
    );
  });

  it("refuses the tick's Undo once the stay has changed since, and never touches the discharge date", () => {
    const state = seedWardFlowState();
    const stay = occupied(state);
    const done = wardFlowReducer(state, {
      type: "MARK_WEEKEND_DISCHARGE_REVIEWED",
      role: "coordinator",
      now: NOW + 5,
      admissionId: stay.id,
      weekendStart,
    });
    const moved = wardFlowReducer(done, {
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "coordinator",
      now: NOW + 6,
      admissionId: stay.id,
      expectedDischargeAt: NOW + 3 * MINUTES_PER_DAY,
    });
    expect(moved.rejections.length).toBe(state.rejections.length);
    const refused = wardFlowReducer(moved, {
      type: "UNDO_BED_STEP",
      role: "coordinator",
      now: NOW + 7,
      admissionId: stay.id,
      stayStep: "weekend-review",
    });
    expect(refused.rejections.length).toBe(state.rejections.length + 1);
    expect(strip(refused.admissions)).toEqual(strip(moved.admissions));
  });

  it("takes back a long stay's escalation, and the step can be recorded again", () => {
    const hours = CLINICAL_VALUES.delayedDischargeEscalation.value;
    const seeded = seedWardFlowState();
    const stay = occupied(seeded);
    const state: WardFlowState = {
      ...seeded,
      admissions: seeded.admissions.map((admission) =>
        admission.id === stay.id ? { ...admission, expectedDischargeAt: NOW - (hours + 6) * 60 } : admission,
      ),
    };
    const escalate: WardFlowEvent = {
      type: "MARK_STAY_ESCALATED",
      role: "bed_manager",
      now: NOW,
      admissionId: stay.id,
      escalatedTo: "executive",
    };
    const undo: WardFlowEvent = {
      type: "UNDO_BED_STEP",
      role: "bed_manager",
      now: NOW + 1,
      admissionId: stay.id,
      stayStep: "stay-escalation",
    };
    expectExactUndo(state, escalate, undo);
    expect(undoStepSubjectId(escalate)).toBe(`stay-escalation:${stay.id}`);
    // A ward may not take back the bed manager's escalation.
    const done = wardFlowReducer(state, escalate);
    expect(wardFlowReducer(done, { ...undo, role: "ward", actingUnitId: stay.unitId }).rejections.length).toBe(
      state.rejections.length + 1,
    );
    // A later save to the stay (a new expected date) makes the escalation's Undo refuse.
    const changed = wardFlowReducer(done, {
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "coordinator",
      now: NOW + 1,
      admissionId: stay.id,
      expectedDischargeAt: NOW + MINUTES_PER_DAY,
    });
    expect(changed.rejections.length).toBe(state.rejections.length);
    const refused = wardFlowReducer(changed, { ...undo, now: NOW + 2 });
    expect(refused.rejections.at(-1)?.reason).toBe("This has changed since, so it cannot be undone");
    expect(strip(refused.admissions)).toEqual(strip(changed.admissions));
    // After Undo, the same escalation is accepted again (it was not left half-recorded).
    const undone = wardFlowReducer(done, undo);
    expect(wardFlowReducer(undone, { ...escalate, now: NOW + 2 }).rejections.length).toBe(state.rejections.length);
  });
});
