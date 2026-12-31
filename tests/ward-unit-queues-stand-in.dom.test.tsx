import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { useWardUnitQueues } from "@/components/ward-management/ward/use-ward-unit-queues";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isStayStandIn } from "@/components/ward-management/ward-stay-form-movement";

afterEach(cleanup);

describe("REG-211: Ward home's Recent answers", () => {
  it("never lists an acceptance from a form recorded on a stay", () => {
    const seed = seedWardFlowState();
    const real = seed.movements.find((movement) => movement.acceptedUnitId !== undefined)!;
    const unit = seed.units.find((candidate) => candidate.id === real.acceptedUnitId)!;
    const standIn = { ...real, id: `WF-STAY-${seed.admissions[0]!.id}` as const };
    expect(isStayStandIn(standIn.id)).toBe(true);
    const { result } = renderHook(() =>
      useWardUnitQueues({ unit, bedReleases: [], leaveBeds: [], movements: [real, standIn] }),
    );
    const listed = result.current.recentAnswers.map((answer) => answer.movementId);
    expect(listed).toContain(real.id);
    expect(listed).not.toContain(standIn.id);
  });
});
