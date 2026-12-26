import { describe, expect, it } from "vitest";

import { lateTimeWithDay } from "@/components/ward-management/ward-entered-late";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/*
 * R2-50-01 (Josh, 26 Dec 2026: "Yes, for transport and moves"), completing D-339 item 3: the crew,
 * collection and arrival steps done on paper in a recorded outage carry their real times.
 */
const now = NOW_ANCHOR;
const seed = seedWardFlowState();
const outage = { id: "OUT-1", from: now - 180, to: now - 20, recordedAt: now - 10, by: "coordinator" as const };
const last = (state: WardFlowState) => state.rejections.at(-1)?.reason;

/** A job ready to move, its crew not yet recorded, that every later step is accepted for. */
const steps = (movementId: string, times: readonly (number | undefined)[]): WardFlowEvent[] => {
  const at = (index: number) => (times[index] === undefined ? {} : { happenedAt: times[index] });
  const base = { role: "coordinator" as const, now, movementId };
  return [
    { ...base, type: "TRANSPORT_ACCEPTED", ...at(0) },
    { ...base, type: "TRANSPORT_EN_ROUTE", ...at(1) },
    { ...base, type: "PATIENT_COLLECTED", identityChecked: true, ...at(2) },
    { ...base, type: "PATIENT_ARRIVED", ...at(3) },
  ];
};
const world: WardFlowState = {
  ...seed,
  outageWindows: [outage],
  movements: seed.movements.map((movement) => ({ ...movement, openedAt: Math.min(movement.openedAt, now - 600) })),
};
const run = (movementId: string, times: readonly (number | undefined)[]) =>
  steps(movementId, times).reduce((state, event) => wardFlowReducer(state, event), world);
const job = world.movements
  .filter((movement) => movement.stage === "handover_ready" && movement.transport)
  .map((movement) => ({
    ...movement,
    transport: { ...movement.transport!, acceptedAt: undefined, enRouteAt: undefined },
  }))[0];
if (job) world.movements = world.movements.map((movement) => (movement.id === job.id ? job : movement)) as never;

describe("Transport done on paper during an outage (R2-50-01)", () => {
  it("keeps each real time, so the real arrival is not refused as too early", () => {
    expect(job, "the seed holds a job ready to move").toBeDefined();
    const next = run(job.id, [now - 150, now - 140, now - 100, now - 60]);
    expect(next.rejections.slice(world.rejections.length)).toEqual([]);
    const moved = next.movements.find((movement) => movement.id === job.id)!;
    expect(moved.transport).toMatchObject({
      acceptedAt: now - 150,
      enRouteAt: now - 140,
      collectedAt: now - 100,
      arrivedAt: now - 60,
    });
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(next)))).toBe(true);
  });

  it("refuses a time more than a day ago or before the step it follows", () => {
    const accepted = (times: readonly (number | undefined)[], count: number) =>
      steps(job.id, times)
        .slice(0, count)
        .reduce((state, event) => wardFlowReducer(state, event), world);
    expect(last(accepted([now - 25 * 60], 1))).toBe("The time it happened must be in the last 24 hours");
    expect(last(accepted([now - 100, now - 120], 2))).toBe(
      "The time the crew set off cannot be before the crew accepted",
    );
    expect(last(accepted([now - 100, now - 90, now - 95], 3))).toBe(
      "The time they were collected cannot be before the crew set off",
    );
  });

  it("always says the day beside a typed time", () => {
    const midnight = Math.floor(now / 1440) * 1440;
    expect(lateTimeWithDay(midnight + 130, midnight + 300)).toMatch(/ today$/);
    expect(lateTimeWithDay(midnight - 10, midnight + 300)).toMatch(/yesterday/);
  });
});
