import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { wardRecentAnswers } from "@/components/ward-management/ward/ward-recent-answers";
import { useWardUnitQueues } from "@/components/ward-management/ward/use-ward-unit-queues";

/** N-29: a wait list answer is an answer, wherever the ward's record keeps it. Synthetic data only. */
describe("wait list answers in a ward's answers", () => {
  const state = seedWardFlowState();
  const unit = state.units[0]!;
  const base: Movement = {
    ...state.movements[0]!,
    acceptedUnitId: undefined,
    declines: [],
    referralAnswerHistory: [{ unitId: unit.id, at: 60, answer: "waitlisted" }],
  };
  const outcomes = (movement: Movement) => {
    const queues = renderHook(() => useWardUnitQueues({ unit, bedReleases: [], leaveBeds: [], movements: [movement] }))
      .result.current;
    const desk = queues.recentAnswers.map((answer) => answer.outcome);
    expect(wardRecentAnswers([movement], unit.id).map((answer) => answer.outcome)).toEqual(desk);
    return desk;
  };

  it("counts one kept only in the answer history", () => {
    expect(outcomes(base)).toEqual(["Waitlisted"]);
  });

  it("counts one written to both records once", () => {
    expect(outcomes({ ...base, declines: [{ unitId: unit.id, at: 60, reason: "no_suitable_bed" }] })).toEqual([
      "Waitlisted",
    ]);
  });

  it("leaves out another ward's answer", () => {
    expect(
      outcomes({ ...base, referralAnswerHistory: [{ unitId: "another-ward", at: 60, answer: "waitlisted" }] }),
    ).toEqual([]);
  });
});
