// D-411 (Josh, 7 Dec 2026, "Yes, add Undo to all"): a hold-up, a discharge date, leave, seclusion or
// restraint, a Mental Health Act form's details and "Escalate to State bed desk" each come back from
// their toast's Undo, exactly, under the same rules as every other step undo (the 5 minute window,
// the role that acted, refused once anything has changed since). Synthetic seed data only.
import { describe, expect, it } from "vitest";

import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import {
  seedWardFlowState,
  seedWardFlowStateAt,
  wardFlowReducer,
  type WardFlowState,
} from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { BED_RELEASE_BLOCKERS } from "@/components/ward-management/ward-change-reasons";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";
import { UNDO_WINDOW_MINUTES, undoStepSubjectId } from "@/components/ward-management/ward-undo";

const NOW = NOW_ANCHOR;
const SLICES = ["units", "admissions", "movements", "leaveBeds", "bedReleases", "patients", "notices"] as const;
const withoutRevisions = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value ?? null, (key, item: unknown) => (key === "revision" ? undefined : item)));
const world = (state: WardFlowState) =>
  Object.fromEntries(SLICES.map((slice) => [slice, withoutRevisions((state as Record<string, unknown>)[slice])]));

/** Takes the step, then its Undo: the world is back as it was, and a second Undo is refused. */
function expectExactUndo(state: WardFlowState, step: WardFlowEvent, undo: WardFlowEvent) {
  const done = wardFlowReducer(state, step);
  expect(done.rejections, `${step.type} is accepted`).toEqual(state.rejections);
  expect(world(done)).not.toEqual(world(state));
  const undone = wardFlowReducer(done, undo);
  expect(undone.rejections, `${undo.type} is accepted`).toEqual(state.rejections);
  for (const slice of SLICES)
    expect(world(undone)[slice], `${undo.type} restores ${slice}`).toEqual(world(state)[slice]);
  expect(undone.auditEvents.at(-1)).toMatchObject({ action: undo.type, outcome: "accepted" });
  expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify({ ...undone, rejections: [] })))).toBe(true);
  // Taken twice, the second is refused: the step is no longer there to take back.
  expect(wardFlowReducer(undone, { ...undo, now: undo.now + 1 }).rejections.length).toBe(state.rejections.length + 1);
  return done;
}

function occupiedStay(state = seedWardFlowStateAt(0)) {
  const stay = state.admissions.find(
    (a) =>
      a.state === "occupied" &&
      !state.leaveBeds.some((bed) => bed.admissionId === a.id) &&
      !state.bedReleases.some((release) => release.admissionId === a.id && release.state !== "discharged"),
  )!;
  return { state, stay };
}

const undoStay = (
  stay: { id: string; unitId: string },
  aspect: "hold-up" | "discharge-date" | "leave-start" | "restrictive-start",
  now = NOW + 1,
): WardFlowEvent => ({
  type: "UNDO_STAY_STEP",
  role: "ward",
  now,
  aspect,
  admissionId: stay.id,
  actingUnitId: stay.unitId,
});

describe("D-411 Undo: a stay's hold-up, discharge date and leave", () => {
  it("takes back a hold-up recorded on the stay, and a hold-up cleared", () => {
    const { state, stay } = occupiedStay();
    const blocker = BED_RELEASE_BLOCKERS[0]!;
    const record: WardFlowEvent = {
      type: "RECORD_STAY_DISCHARGE_BLOCKER",
      role: "ward",
      now: NOW,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
      blocker,
    };
    const blocked = expectExactUndo(state, record, undoStay(stay, "hold-up"));
    expect(blocked.admissions.find((a) => a.id === stay.id)?.blockReason).toBe(blocker);
    expectExactUndo(
      blocked,
      {
        type: "CLEAR_STAY_DISCHARGE_BLOCKER",
        role: "ward",
        now: NOW + 2,
        admissionId: stay.id,
        actingUnitId: stay.unitId,
      },
      undoStay(stay, "hold-up", NOW + 3),
    );
  });

  it("takes back a hold-up put on a pending discharge's release, and taken off again", () => {
    const state = seedWardFlowState();
    const release = state.bedReleases.find((r) => r.state !== "discharged" && r.admissionId && r.blocker)!;
    const other = BED_RELEASE_BLOCKERS.find((b) => b !== release.blocker)!;
    const undoRelease = (now: number): WardFlowEvent => ({
      type: "UNDO_RELEASE_STEP",
      role: "ward",
      now,
      releaseId: release.id,
      actingUnitId: release.unitId,
    });
    const changed = expectExactUndo(
      state,
      {
        type: "BLOCK_BED_RELEASE",
        role: "ward",
        now: NOW,
        releaseId: release.id,
        actingUnitId: release.unitId,
        blocker: other,
      },
      undoRelease(NOW + 1),
    );
    expect(changed.bedReleases.find((r) => r.id === release.id)?.blocker).toBe(other);
    expectExactUndo(
      state,
      { type: "CLEAR_BED_RELEASE_BLOCK", role: "ward", now: NOW, releaseId: release.id, actingUnitId: release.unitId },
      undoRelease(NOW + 1),
    );
  });

  it("takes back a changed discharge date, exactly, with its count of moves", () => {
    const { state, stay } = occupiedStay();
    const step: WardFlowEvent = {
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "ward",
      now: NOW,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
      expectedDischargeAt: NOW + 180,
    };
    const first = expectExactUndo(state, step, undoStay(stay, "discharge-date"));
    // Moved a second time: the Undo of the second puts back the first date, not the empty one.
    const second = expectExactUndo(
      first,
      { ...step, now: NOW + 5, expectedDischargeAt: NOW + 600 },
      undoStay(stay, "discharge-date", NOW + 6),
    );
    expect(second.admissions.find((a) => a.id === stay.id)?.expectedDischargeAt).toBe(NOW + 600);
  });

  it("takes back leave that was started, freeing nothing and keeping the stay", () => {
    const { state, stay } = occupiedStay();
    const done = expectExactUndo(
      state,
      {
        type: "RECORD_LEAVE_BED",
        role: "ward",
        now: NOW,
        unitId: stay.unitId,
        actingUnitId: stay.unitId,
        admissionId: stay.id,
        expectedReturn: NOW + 240,
        kind: "off_ward",
        span: "overnight",
      } as WardFlowEvent,
      undoStay(stay, "leave-start"),
    );
    expect(done.leaveBeds.some((bed) => bed.admissionId === stay.id)).toBe(true);
  });

  it("files each kind of step on its own, so a later date change does not replace a hold-up's Undo", () => {
    const { state, stay } = occupiedStay();
    const blocked = wardFlowReducer(state, {
      type: "RECORD_STAY_DISCHARGE_BLOCKER",
      role: "ward",
      now: NOW,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
      blocker: BED_RELEASE_BLOCKERS[0]!,
    });
    const moved = wardFlowReducer(blocked, {
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "ward",
      now: NOW + 1,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
      expectedDischargeAt: NOW + 300,
    });
    // The date move rewrote the same stay row, so the hold-up's Undo is refused rather than wrongly
    // putting the old date back; the date's own Undo works.
    const refused = wardFlowReducer(moved, undoStay(stay, "hold-up", NOW + 2));
    expect(refused.rejections.at(-1)?.reason).toMatch(/changed since|later step/);
    const undone = wardFlowReducer(moved, undoStay(stay, "discharge-date", NOW + 2));
    expect(undone.rejections).toEqual(moved.rejections);
    expect(undone.admissions.find((a) => a.id === stay.id)?.blockReason).toBe(BED_RELEASE_BLOCKERS[0]!);
  });

  it("is refused after the window, and for another ward", () => {
    const { state, stay } = occupiedStay();
    const done = wardFlowReducer(state, {
      type: "UPDATE_EXPECTED_DISCHARGE",
      role: "ward",
      now: NOW,
      admissionId: stay.id,
      actingUnitId: stay.unitId,
      expectedDischargeAt: NOW + 180,
    });
    const late = wardFlowReducer(done, undoStay(stay, "discharge-date", NOW + UNDO_WINDOW_MINUTES + 1));
    expect(late.rejections.length).toBe(done.rejections.length + 1);
    const otherUnit = state.units.find((unit) => unit.id !== stay.unitId)!;
    const wrongWard = wardFlowReducer(done, {
      ...undoStay(stay, "discharge-date"),
      actingUnitId: otherUnit.id,
    } as WardFlowEvent);
    expect(wrongWard.rejections.length).toBe(done.rejections.length + 1);
    // The coordinator may take any desk's step back.
    const coordinator = wardFlowReducer(done, {
      ...undoStay(stay, "discharge-date"),
      role: "coordinator",
    } as WardFlowEvent);
    expect(coordinator.rejections).toEqual(done.rejections);
  });

  it("files a step under its stay and kind, and its Undo under the same", () => {
    const stay = { id: "ADM-1", unitId: "U-1" };
    expect(undoStepSubjectId({ type: "UPDATE_EXPECTED_DISCHARGE", admissionId: stay.id })).toBe(
      undoStepSubjectId(undoStay(stay, "discharge-date")),
    );
    expect(undoStepSubjectId({ type: "RECORD_LEAVE_BED", admissionId: stay.id })).toBe(
      undoStepSubjectId(undoStay(stay, "leave-start")),
    );
    expect(undoStepSubjectId({ type: "RECORD_STAY_DISCHARGE_BLOCKER", admissionId: stay.id })).not.toBe(
      undoStepSubjectId({ type: "UPDATE_EXPECTED_DISCHARGE", admissionId: stay.id }),
    );
  });
});

describe("D-411 Undo: seclusion and restraint", () => {
  const start = (stay: { id: string; unitId: string }): WardFlowEvent => ({
    type: "RECORD_RESTRICTIVE_PRACTICE_START",
    role: "ward",
    now: NOW,
    unitId: stay.unitId,
    actingUnitId: stay.unitId,
    admissionId: stay.id,
    practice: "seclusion",
    startedAt: NOW - 20,
  });

  it("takes back a start recorded by mistake, so nothing stays in use", () => {
    const { state, stay } = occupiedStay();
    const started = expectExactUndo(state, start(stay), undoStay(stay, "restrictive-start"));
    const unit = started.units.find((u) => u.id === stay.unitId)!;
    expect(unit.restrictivePractice?.episodes[0]).toMatchObject({ admissionId: stay.id, practice: "seclusion" });
  });

  it("takes back an end, so the episode is in use again", () => {
    const { state, stay } = occupiedStay();
    const started = wardFlowReducer(state, start(stay));
    const episode = started.units.find((u) => u.id === stay.unitId)!.restrictivePractice!.episodes[0]!;
    const ended = expectExactUndo(
      started,
      {
        type: "RECORD_RESTRICTIVE_PRACTICE_END",
        role: "ward",
        now: NOW + 1,
        unitId: stay.unitId,
        actingUnitId: stay.unitId,
        episodeId: episode.id,
        endedAt: NOW + 1,
      },
      {
        type: "UNDO_STAY_STEP",
        role: "ward",
        now: NOW + 2,
        aspect: "restrictive-end",
        episodeId: episode.id,
        actingUnitId: stay.unitId,
      },
    );
    expect(ended.units.find((u) => u.id === stay.unitId)!.restrictivePractice!.episodes[0]!.endedAt).toBe(NOW + 1);
  });
});

describe("D-411 Undo: a Mental Health Act form's details and an escalation", () => {
  it("takes back a form revoked, restoring the form's details exactly", () => {
    const seed = seedWardFlowStateAt(0);
    const target = seed.movements.find((m) => !m.closure && m.originEdId !== undefined)!;
    const written = wardFlowReducer(seed, {
      type: "RECORD_LEGAL_FORM_WRITTEN",
      role: "ed",
      now: NOW,
      movementId: target.id,
      formCode: "1A",
      writtenAt: NOW - 120,
    });
    expect(written.rejections).toEqual(seed.rejections);
    const revoked = expectExactUndo(
      written,
      {
        type: "RECORD_LEGAL_FORM_DETAILS",
        role: "ed",
        now: NOW + 1,
        movementId: target.id,
        formCode: "1A",
        endedBy: "revoked",
      },
      { type: "UNDO_LEGAL_FORM_RECORD", role: "ed", now: NOW + 2, movementId: target.id },
    );
    expect(revoked.movements.find((m) => m.id === target.id)?.legalForm?.endedBy).toBe("revoked");
  });

  it("takes back an escalation to the State bed desk, and its list of escalations", () => {
    const seed = seedWardFlowState();
    const target = seed.movements.find((m) => !m.closure && !m.escalation)!;
    const escalated = expectExactUndo(
      seed,
      {
        type: "RECORD_ESCALATION",
        role: "coordinator",
        now: NOW,
        movementId: target.id,
        triedUnitIds: [],
        contact: "State bed coordination desk",
      },
      { type: "UNDO_ED_STEP", role: "coordinator", now: NOW + 1, movementId: target.id },
    );
    expect(escalated.movements.find((m) => m.id === target.id)?.escalations).toHaveLength(1);
    expect(seed.movements.find((m) => m.id === target.id)?.escalation).toBeUndefined();
  });
});
