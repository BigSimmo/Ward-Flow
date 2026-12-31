import { describe, expect, it } from "vitest";

import { seedWardFlowState } from "../src/components/ward-management/ward-flow-reducer";
import type { Movement } from "../src/components/ward-management/ward-model";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";
import { edWaitWords, leftEdLast } from "../src/components/ward-management/ward-shared-figures";

/** Register item REG-18 (D-343): Waiting, Legal forms and Handover stop the ED wait at departure. */
describe("the ED wait once a person has left", () => {
  const template = seedWardFlowState().movements.find((movement) => movement.originEdId !== undefined)!;
  const person = (id: Movement["id"], changes: Partial<Movement>): Movement => ({
    ...structuredClone(template),
    id,
    edArrivalNotRecorded: undefined,
    transport: undefined,
    stageChanges: [],
    leftDepartmentAt: undefined,
    openedAt: NOW_ANCHOR - 300,
    ...changes,
  });
  const words = (movement: Movement, now = NOW_ANCHOR) => edWaitWords(movement, now, (minutes) => `${minutes} min`);
  const here = person("WF-here", {});
  const gone = person("WF-gone", { openedAt: NOW_ANCHOR - 900, leftDepartmentAt: NOW_ANCHOR - 200 });

  it("keeps counting for someone still in the ED", () => {
    expect(words(here)).toBe("300 min");
  });

  it("stops at the recorded departure and says they are in transit", () => {
    expect(words(gone)).toBe("In transit, was in ED 700 min");
    expect(words(gone, NOW_ANCHOR + 500)).toBe("In transit, was in ED 700 min");
  });

  it("sorts them after everyone still in an ED, however long they waited", () => {
    expect([gone, here].sort(leftEdLast)).toEqual([here, gone]);
  });
});
