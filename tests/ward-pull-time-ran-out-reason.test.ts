import { describe, expect, it } from "vitest";

import { PULL_TIME_NOT_RUN_OUT_REASON, releasePullReasonsFor } from "@/components/ward-management/ward-bed-hold";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";

/** REG-254 (D-700): "Pull time ran out" is offered and accepted only after that pull's limit passes. */
const REASON = "pull_time_ran_out" as const;

function pulled() {
  const state = seedWardFlowState();
  const movement = state.movements.find((item) => item.stage === "pulled" && item.pullExpiresAt !== undefined)!;
  return { state, movement, limit: movement.pullExpiresAt! };
}

describe("Pull time ran out", () => {
  it("is offered only once the limit has passed, and never with no limit recorded", () => {
    const { movement, limit } = pulled();
    expect(releasePullReasonsFor(movement, limit - 1)).not.toContain(REASON);
    expect(releasePullReasonsFor(movement, limit)).not.toContain(REASON);
    expect(releasePullReasonsFor(movement, limit + 1)).toContain(REASON);
    expect(releasePullReasonsFor({}, limit + 1)).not.toContain(REASON);
    expect(releasePullReasonsFor(undefined, limit + 1)).not.toContain(REASON);
    expect(releasePullReasonsFor(movement, limit - 1)).toHaveLength(4);
  });

  it.each(["RELEASE_PULL", "RELEASE_AND_REOPEN_SEARCH"] as const)("%s is refused before and accepted after", (type) => {
    const { state, movement, limit } = pulled();
    const send = (now: number, from = state) =>
      wardFlowReducer(from, {
        type,
        role: "coordinator",
        now,
        movementId: movement.id,
        actingUnitId: movement.acceptedUnitId!,
        reason: REASON,
      });
    const early = send(limit);
    expect(early.rejections[0]?.reason).toContain(PULL_TIME_NOT_RUN_OUT_REASON);
    expect(early.movements.find((item) => item.id === movement.id)?.stage).toBe("pulled");
    const late = send(limit + 1);
    expect(late.rejections).toHaveLength(0);
    expect(late.movements.find((item) => item.id === movement.id)?.stage).not.toBe("pulled");
  });

  it("is refused again once the pull has been extended", () => {
    const { state, movement, limit } = pulled();
    const extended = {
      ...state,
      movements: state.movements.map((item) =>
        item.id === movement.id ? { ...item, pullExpiresAt: limit + 120 } : item,
      ),
    };
    const after = wardFlowReducer(extended, {
      type: "RELEASE_PULL",
      role: "coordinator",
      now: limit + 1,
      movementId: movement.id,
      reason: REASON,
    });
    expect(after.rejections[0]?.reason).toContain(PULL_TIME_NOT_RUN_OUT_REASON);
  });
});
