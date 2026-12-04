import { describe, expect, it } from "vitest";

import {
  pullStageIndex,
  pullStillUndoable,
  pullUndoUntil,
  type PulledBed,
} from "@/components/ward-management/pull-bed-facts";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";

const pull = { to: "pulled", from: "accepted_awaiting_bed", at: 601, by: "coordinator" } as const;
const movement: Movement = {
  ...seedWardFlowState().movements[0]!,
  id: "WF-PULL",
  closure: undefined,
  acceptedUnitId: "rph-adult-secure",
  stage: "pulled",
  stageChanges: [pull],
};
const kept = {
  movementId: movement.id,
  unitId: movement.acceptedUnitId!,
  stageIndex: 0,
  at: 601,
  desk: "coordinator",
} as PulledBed;

describe("kept Undo binds to the saved pull", () => {
  it("uses the recorded minute even when the screen sent the pull at 600", () => {
    expect(pullStageIndex(movement, kept)).toBe(0);
    expect(pullUndoUntil(kept)).toBe(606);
    expect(pullStillUndoable([movement], kept, 606)).toBe(true);
    expect(pullStillUndoable([movement], kept, 607)).toBe(false);
  });

  it("drops the first Undo after release and re-pull by the same desk, even in the same minute", () => {
    for (const at of [601, 603]) {
      const repulled: Movement = {
        ...movement,
        stageChanges: [pull, { to: "accepted_awaiting_bed", from: "pulled", at, by: "coordinator" }, { ...pull, at }],
      };
      expect(pullStageIndex(repulled, kept)).toBeUndefined();
      expect(pullStillUndoable([repulled], kept, at)).toBe(false);
      expect(pullStageIndex(repulled, { ...kept, stageIndex: 2, at })).toBe(2);
    }
  });

  it("cannot bind to another movement, ward, or the wrong stamp", () => {
    expect(pullStageIndex({ ...movement, id: "WF-OTHER" }, kept)).toBeUndefined();
    expect(pullStageIndex({ ...movement, acceptedUnitId: "other" }, kept)).toBeUndefined();
    expect(pullStageIndex(movement, { ...kept, at: 600 })).toBeUndefined();
  });
});
