import { describe, expect, it } from "vitest";

import { seedWardFlowState, wardFlowReducer } from "../src/components/ward-management/ward-flow-reducer";

/** MECH-11: a pull stamped before the journey opened or was accepted is refused (arrival has its own test). */
describe("backdated pull", () => {
  const state = seedWardFlowState("standard", {});
  const journey = state.movements.find((movement) => movement.stage === "accepted_awaiting_bed" && !movement.closure)!;
  const pull = (now: number) =>
    wardFlowReducer(state, {
      type: "PULL_PATIENT",
      role: "coordinator",
      movementId: journey.id,
      unitId: journey.acceptedUnitId!,
      now,
    } as never);

  it("refuses a pull earlier than the journey was opened", () => {
    const next = pull(journey.openedAt - 5);
    expect(next.rejections.length).toBe(state.rejections.length + 1);
    expect(next.rejections.at(-1)?.reason).toMatch(/cannot be before the journey was opened or accepted/);
  });

  it("does not refuse a pull on the grounds of its time at the journey's own opening time", () => {
    const next = pull(Math.max(journey.openedAt, journey.acceptedAt ?? 0));
    expect(next.rejections.at(-1)?.reason ?? "").not.toMatch(/cannot be before the journey was opened/);
  });
});
