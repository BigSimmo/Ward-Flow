// A7 (D-375): "Cancel move" steps the move back to Bed pulled and cancels the booking in one tap.
// The toast offers Undo, which restores the booking only (the move stays at Bed pulled). The step
// back runs first so the cancellation's undo record is taken last and still matches when Undo is
// pressed (Codex review on PR 1796: the other order always refused the Undo).
import { describe, expect, it } from "vitest";

import { seedWardFlowState, wardFlowReducer } from "../src/components/ward-management/ward-flow-reducer";
import { stepBackReasonForCancel } from "../src/components/ward-management/patients/cancel-move";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

describe("Cancel move", () => {
  it("keeps a working Undo that restores the booking and leaves the move at Bed pulled", () => {
    let state = seedWardFlowState();
    const target = state.movements.find(
      (m) =>
        m.stage === "handover_ready" &&
        m.transport !== undefined &&
        m.transport.cancelledAt === undefined &&
        m.transport.collectedAt === undefined &&
        m.closure === undefined,
    );
    expect(target, "seed has a Ready to move patient with a booked transport").toBeDefined();
    const id = target!.id;
    const booking = target!.transport;
    const now = NOW_ANCHOR;

    state = wardFlowReducer(state, {
      type: "STEP_BACK_STAGE",
      role: "coordinator",
      now,
      movementId: id,
      to: "pulled",
      reason: stepBackReasonForCancel("patient_not_ready"),
    });
    state = wardFlowReducer(state, {
      type: "CANCEL_TRANSPORT",
      role: "coordinator",
      now,
      movementId: id,
      reason: "patient_not_ready",
    });
    const cancelled = state.movements.find((m) => m.id === id)!;
    expect(cancelled.stage).toBe("pulled");
    // Cancelling unwinds the job: no live booking is left on the move.
    expect(cancelled.transport === undefined || cancelled.transport.cancelledAt !== undefined).toBe(true);

    const rejectionsBefore = state.rejections.length;
    state = wardFlowReducer(state, { type: "UNDO_RELEASE_STEP", role: "coordinator", now: now + 1, movementId: id });
    expect(state.rejections.length).toBe(rejectionsBefore);
    const undone = state.movements.find((m) => m.id === id)!;
    expect(undone.transport).toEqual(booking);
    expect(undone.stage).toBe("pulled");
  });
});
