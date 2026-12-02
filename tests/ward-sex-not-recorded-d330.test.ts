import { describe, expect, it } from "vitest";

import { genderReviewNeeded, sexNotRecordedOnly } from "../src/components/ward-management/ward-model-vocabulary";
import { seedWardFlowState, wardFlowReducer } from "../src/components/ward-management/ward-flow-reducer";
import type { Movement } from "../src/components/ward-management/ward-model";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

/*
 * Q2 (D-329): a Female or Male gender with recorded sex blank no longer stops a ward accepting; every
 * other R7 review stands. Seeded WF-013 (Male) answered by bty-older-adult. Synthetic only.
 */
const UNIT = "bty-older-adult";

function accept(patch: Partial<Movement>) {
  const seed = seedWardFlowState();
  const state = { ...seed, movements: seed.movements.map((m) => (m.id === "WF-013" ? { ...m, ...patch } : m)) };
  return wardFlowReducer(state, {
    type: "ACCEPT_IN_PRINCIPLE",
    role: "ward",
    now: NOW_ANCHOR,
    movementId: "WF-013",
    unitId: UNIT,
    actingUnitId: UNIT,
  });
}

describe("Q2: sex not recorded with a binary gender", () => {
  it("is the one case the predicate lets through", () => {
    expect(sexNotRecordedOnly("Female", "Not recorded")).toBe(true);
    expect(genderReviewNeeded("Female", "Not recorded")).toBe(false);
    expect(genderReviewNeeded("Male", "Not recorded")).toBe(false);
    expect(genderReviewNeeded("Non-binary", "Not recorded")).toBe(true);
    expect(genderReviewNeeded("Different term", "Female")).toBe(true);
    expect(genderReviewNeeded("Female", "Another term")).toBe(true);
    expect(genderReviewNeeded(undefined, "Female")).toBe(true);
  });

  it("a ward accepts Male with sex not recorded, with no coordinator reason", () => {
    const after = accept({ gender: "Male", sex: "Not recorded", genderPlacements: [] });
    expect(after.rejections).toEqual(seedWardFlowState().rejections);
    expect(after.movements.find((m) => m.id === "WF-013")?.stage).toBe("accepted_awaiting_bed");
  });

  it("Non-binary with sex not recorded still needs the coordinator's reason", () => {
    const after = accept({ gender: "Non-binary", sex: "Not recorded", genderPlacements: [] });
    expect(after.rejections.at(-1)?.reason).toMatch(/coordinator must record a reason/u);
  });
});
