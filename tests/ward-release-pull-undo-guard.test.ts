import { describe, expect, it } from "vitest";
import { applyCommand, seedWorld } from "../backend/ward-flow/engine";
import { localCommandOutcome } from "../src/components/ward-management/use-local-command-completion";

import {
  seedWardFlowState,
  wardFlowReducer,
  type WardFlowState,
} from "../src/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

/**
 * Audit 24-7 (CT-06): the "Bed pulled" toast's Undo names the pull it was offered for. If that pull
 * was released and a new bed pulled for the same journey meanwhile, Undo is refused and the new pull
 * stands. A release that names no expected pull behaves as before. Synthetic seed data only.
 */
const NOW = NOW_ANCHOR;
const MOVEMENT_ID = "WF-009";
const UNIT_ID = "rph-adult-secure";

function acceptedAwaitingBed(): WardFlowState {
  let state: WardFlowState = seedWardFlowState();
  for (const event of [
    { type: "REFER_TO_UNITS", role: "coordinator", unitIds: [UNIT_ID] },
    { type: "ACCEPT_IN_PRINCIPLE", role: "ward", unitId: UNIT_ID, actingUnitId: UNIT_ID },
  ] as const) {
    state = wardFlowReducer(state, { ...event, now: NOW, movementId: MOVEMENT_ID } as never);
  }
  expect(state.rejections).toEqual([]);
  return state;
}

const movementOf = (state: WardFlowState) => state.movements.find((m) => m.id === MOVEMENT_ID)!;

function pull(state: WardFlowState, at = NOW): WardFlowState {
  return wardFlowReducer(state, {
    type: "PULL_PATIENT",
    role: "ward",
    now: at,
    movementId: MOVEMENT_ID,
    unitId: UNIT_ID,
    actingUnitId: UNIT_ID,
    // A re-pull after a release is a fresh placement against changed capacity, so it states why.
    overrideReason: "The bed information is known to be out of date",
  });
}

function undoPull(state: WardFlowState, expectedPull?: { unitId: string; stageIndex: number }): WardFlowState {
  return wardFlowReducer(state, {
    type: "RELEASE_PULL",
    role: "ward",
    now: NOW + 60_000,
    movementId: MOVEMENT_ID,
    reason: "pull_made_in_error",
    actingUnitId: UNIT_ID,
    ...(expectedPull ? { expectedPull } : {}),
  });
}

describe("RELEASE_PULL from an Undo releases only the pull it was offered for (CT-06)", () => {
  it("releases the pull when it is still the one the Undo names", () => {
    const before = acceptedAwaitingBed();
    const expectedPull = { unitId: UNIT_ID, stageIndex: movementOf(before).stageChanges.length };
    const state = undoPull(pull(before), expectedPull);
    expect(state.rejections).toEqual([]);
    expect(movementOf(state).stage).toBe("accepted_awaiting_bed");
  });

  it("FE-24: the pull clears a typed hold-up note, keeps its words, and Undo puts it back", () => {
    const before = wardFlowReducer(acceptedAwaitingBed(), {
      type: "RECORD_MOVEMENT_BLOCKER",
      role: "ward",
      now: NOW,
      movementId: MOVEMENT_ID,
      blocker: "Bed being made ready",
    });
    const expectedPull = { unitId: UNIT_ID, stageIndex: movementOf(before).stageChanges.length };
    const pulled = pull(before);
    expect(movementOf(pulled).blocker).toBe("None — cleared");
    expect(movementOf(pulled).stageChanges.at(-1)).toMatchObject({
      to: "pulled",
      clearedHoldUp: "Bed being made ready",
    });

    const undone = movementOf(undoPull(pulled, expectedPull));
    expect(undone.blocker).toBe("Bed being made ready");
    // An ordinary release is a new situation, so it says the bed is awaited, as before.
    expect(movementOf(undoPull(pulled)).blocker).toBe("Awaiting a bed at the accepting ward");
  });

  it("FE-24: the engine's own waiting sentence is cleared with nothing kept in its name", () => {
    const pulled = movementOf(pull(acceptedAwaitingBed()));
    expect(pulled.blocker).toBe("None — cleared");
    expect(pulled.stageChanges.at(-1)).not.toHaveProperty("clearedHoldUp");
  });

  it("refuses, and keeps the newer pull, once that pull was released and another made", () => {
    const before = acceptedAwaitingBed();
    const expectedPull = { unitId: UNIT_ID, stageIndex: movementOf(before).stageChanges.length };
    let state = pull(before);
    state = undoPull(state); // released by someone else, with no expectation
    state = pull(state, NOW + 30_000); // and a different pull made for the same journey
    const newPull = movementOf(state).admissionId;
    expect(movementOf(state).stage).toBe("pulled");

    const after = undoPull(state, expectedPull);
    expect(after.rejections.length).toBe(state.rejections.length + 1);
    expect(after.rejections.at(-1)?.reason).toMatch(/since been released or replaced/);
    expect(movementOf(after).stage).toBe("pulled");
    expect(movementOf(after).admissionId).toBe(newPull);
  });

  it("binds the command completion to the server-recorded pull even when the first reply is stale", () => {
    const sentAt = new Date("2026-12-04T02:00:00Z");
    const referred = applyCommand(
      seedWorld(sentAt),
      { type: "REFER_TO_UNITS", role: "coordinator", now: 600, movementId: MOVEMENT_ID, unitIds: [UNIT_ID] },
      sentAt,
    );
    if (referred.outcome !== "accepted") throw new Error("Referral refused");
    const accepted = applyCommand(
      referred.world,
      {
        type: "ACCEPT_IN_PRINCIPLE",
        role: "ward",
        now: 600,
        movementId: MOVEMENT_ID,
        unitId: UNIT_ID,
        actingUnitId: UNIT_ID,
      },
      sentAt,
    );
    if (accepted.outcome !== "accepted") throw new Error("Acceptance refused");
    const world = accepted.world;
    const event = {
      type: "PULL_PATIENT",
      role: "ward",
      now: 600,
      movementId: MOVEMENT_ID,
      unitId: UNIT_ID,
      actingUnitId: UNIT_ID,
      overrideReason: "The bed information is known to be out of date",
    } as const;
    const first = applyCommand(world, event, new Date("2026-12-04T02:01:00Z"));
    if (first.outcome !== "accepted") throw new Error("Initial pull refused");
    const expectedPull = { unitId: UNIT_ID, stageIndex: movementOf(world.state).stageChanges.length };
    expect(first.completion.bedPull).toEqual({ ...expectedPull, movementId: MOVEMENT_ID, at: 601 });
    expect(localCommandOutcome(world.state, first.world.state).bedPull).toEqual(first.completion.bedPull);

    const release = {
      type: "RELEASE_PULL",
      role: "ward",
      now: 600,
      movementId: MOVEMENT_ID,
      actingUnitId: UNIT_ID,
      reason: "bed_needed_for_another_patient",
    } as const;
    const released = applyCommand(first.world, release, new Date("2026-12-04T02:02:00Z"));
    if (released.outcome !== "accepted") throw new Error("Release refused");
    const later = applyCommand(released.world, event, new Date("2026-12-04T02:03:00Z"));
    if (later.outcome !== "accepted") throw new Error("Later pull refused");
    expect(later.completion.bedPull).toEqual({
      ...expectedPull,
      stageIndex: expectedPull.stageIndex + 2,
      movementId: MOVEMENT_ID,
      at: 603,
    });

    const stale = applyCommand(
      later.world,
      { ...release, reason: "pull_made_in_error", expectedPull },
      new Date("2026-12-04T02:04:00Z"),
    );
    expect(stale.outcome).toBe("denied");
    expect(movementOf(stale.world.state).admissionId).toBe(movementOf(later.world.state).admissionId);
  });

  it("keeps the existing behaviour for a release that names no expected pull", () => {
    let state = pull(acceptedAwaitingBed());
    state = undoPull(state);
    state = pull(state, NOW + 30_000);
    expect(state.rejections).toEqual([]);
    const after = undoPull(state);
    expect(after.rejections).toEqual([]);
    expect(movementOf(after).stage).toBe("accepted_awaiting_bed");
  });
});
