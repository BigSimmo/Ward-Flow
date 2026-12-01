// D-326 (Codex review on #1753): a decline that is not a waitlist takes the movement out of the
// declining ward's scope; that ward's own Undo of it still passes the shared server's scope check,
// and only on its own record. Synthetic seed data only.
import { describe, expect, it } from "vitest";

import { commandScopeRefusal } from "@/components/ward-management/ward-access-state";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { stepUndoFor } from "@/components/ward-management/ward-undo";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

function declinedWorld() {
  const seed = seedWardFlowState();
  const movement = seed.movements.find(
    (row) =>
      row.stage === "destination_review" &&
      !row.closure &&
      row.referredUnitIds.length > 0 &&
      wardFlowReducer(seed, {
        type: "DECLINE",
        role: "ward",
        now: NOW_ANCHOR,
        movementId: row.id,
        unitId: row.referredUnitIds[0]!,
        actingUnitId: row.referredUnitIds[0]!,
        reason: "capability_mismatch",
      }).rejections.length === seed.rejections.length,
  )!;
  expect(movement, "a seeded movement a ward can decline").toBeDefined();
  const unitId = movement.referredUnitIds[0]!;
  const state = wardFlowReducer(seed, {
    type: "DECLINE",
    role: "ward",
    now: NOW_ANCHOR,
    movementId: movement.id,
    unitId,
    actingUnitId: unitId,
    reason: "capability_mismatch",
  });
  return { seed, state, movementId: movement.id, unitId };
}

describe("UNDO_WARD_DECLINE on a shared ward desk", () => {
  it("lets the declining ward undo its own decline, and no other ward", () => {
    const { seed, state, movementId, unitId } = declinedWorld();
    expect(stepUndoFor(state.undoRecords, "UNDO_WARD_DECLINE", movementId)?.unitId).toBe(unitId);
    const options = { now: NOW_ANCHOR + 1, places: wardPlaceLookup(state.units) };
    const command = { type: "UNDO_WARD_DECLINE", role: "ward", now: NOW_ANCHOR + 1, movementId, actingUnitId: unitId };
    expect(
      commandScopeRefusal(state, { role: "ward", scope: { kind: "ward", unitIds: [unitId] } }, command, options),
    ).toBeNull();
    const other = state.units.find((unit) => unit.id !== unitId)!.id;
    expect(
      commandScopeRefusal(
        state,
        { role: "ward", scope: { kind: "ward", unitIds: [other] } },
        { ...command, actingUnitId: other },
        options,
      ),
    ).not.toBeNull();
    const undone = wardFlowReducer(state, { ...command, type: "UNDO_WARD_DECLINE", role: "ward" });
    expect(undone.rejections.length).toBe(state.rejections.length);
    expect(undone.movements.find((row) => row.id === movementId)?.referredUnitIds).toEqual(
      seed.movements.find((row) => row.id === movementId)?.referredUnitIds,
    );
  });
});
