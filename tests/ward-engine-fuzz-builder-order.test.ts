import { describe, expect, it } from "vitest";

import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import type { StepUndo } from "@/components/ward-management/ward-undo";
import { FUZZ_BUILDER_WEIGHTS, nextEvent, nowFor, seededRandom } from "./helpers/ward-engine-fuzz";

/** L15-3: appending zero-weight builders keeps the weighted draws stable. Sweep slots can shift. */
describe("fuzz builder order", () => {
  it("has no positive weight after the first zero weight", () => {
    const firstZero = FUZZ_BUILDER_WEIGHTS.indexOf(0);
    expect(firstZero).toBeGreaterThan(0);
    expect(FUZZ_BUILDER_WEIGHTS.slice(firstZero).every((weight) => weight === 0)).toBe(true);
  });

  it("reserves an amendment even when an immediate support undo is available", () => {
    // Find the actual sweep slot without assuming a builder count or a step number.
    const state = seedWardFlowState();
    const idle = { ...state, movements: [] };
    for (let seed = 332881; seed <= 332896; seed += 1) {
      const random = seededRandom(seed);
      for (let step = 0; step < 100; step += 1) {
        const idleEvent = nextEvent(idle, random, step, seed);
        if (idleEvent.type !== "AMEND_TRANSPORT_BOOKING") continue;
        const refused = wardFlowReducer(idle, idleEvent);
        expect(refused.rejections).toHaveLength(idle.rejections.length + 1);
        expect(refused.rejections.at(-1)?.reason).toContain("no movement found");
        const undo: StepUndo = {
          kind: "step",
          action: "RECORD_SUPPORT_NOTIFICATION",
          undoType: "UNDO_SUPPORT_NOTIFICATION",
          at: nowFor(state, step),
          subjectId: "synthetic",
          role: "ward",
          unitId: null,
          changes: [],
        };
        const waiting = { ...state, undoRecords: [undo] };
        expect(nextEvent(waiting, () => 0, step).type).toBe("UNDO_SUPPORT_NOTIFICATION");
        const event = nextEvent(waiting, () => 0, step, seed);
        if (event.type !== "AMEND_TRANSPORT_BOOKING") expect.fail("The support undo displaced the sweep");
        const next = wardFlowReducer(waiting, event);
        expect(next.rejections).toEqual([]);
        const job = next.movements.find((movement) => movement.id === event.movementId)?.transport;
        expect(job?.estimatedAt).toBe(event.estimatedAt);
        expect(job?.amendments?.at(-1)).toMatchObject({ at: event.now, estimatedAt: event.estimatedAt });
        return;
      }
    }
    expect.fail("The rotating window never attempted a booking amendment");
  });

  it("looks past movements without orders to sight an uploaded order", () => {
    const state = seedWardFlowState();
    const sight = nextEvent(state, seededRandom(7), 1);
    expect(sight).toMatchObject({ type: "RECORD_ORDER_SIGHTED", movementId: "WF-025", formId: "FORM-WF-025-1" });
    const next = wardFlowReducer(state, sight);
    expect(next.rejections).toEqual([]);
    const forms = next.movements.find((movement) => movement.id === "WF-025")?.uploadedForms;
    expect(forms?.find((form) => form.id === "FORM-WF-025-1")?.sighted).toEqual({
      at: sight.now,
      role: "ward",
      name: "J. Citizen",
    });
  });
});
