import { describe, expect, it } from "vitest";
import { seedWardFlowState, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import { WARD_SCENARIOS } from "@/components/ward-management/ward-scenarios";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";

/** MECH-11 (30 Nov 2026 audit): an arrival entered with a time before the journey's last step is refused. */
describe("MECH-11: an arrival cannot be stamped before the journey's last recorded step", () => {
  const seed = seedWardFlowState(WARD_SCENARIOS[0]);
  const journey = seed.movements.find(
    (movement) => movement.stage === "moving" && !movement.closure && movement.transport?.collectedAt !== undefined,
  )!;
  const unitId = journey.acceptedUnitId!;
  const arrive = (now: number) =>
    ({
      type: "PATIENT_ARRIVED",
      role: "coordinator",
      movementId: journey.id,
      actingUnitId: unitId,
      now,
    }) as WardFlowEvent;
  const lastStep = Math.max(journey.openedAt, journey.transport!.collectedAt!, journey.stageChanges.at(-1)?.at ?? 0);

  it("refuses a time before the last step and changes nothing", () => {
    const next = wardFlowReducer(seed, arrive(lastStep - 1));
    expect(next.rejections.length).toBe(seed.rejections.length + 1);
    expect(next.rejections.at(-1)?.reason).toContain("cannot be before the last recorded step");
    expect(next.movements.find((movement) => movement.id === journey.id)?.transport?.arrivedAt).toBeUndefined();
  });

  it("accepts the arrival at the last step's own time", () => {
    const next = wardFlowReducer(seed, arrive(lastStep));
    expect(next.rejections.length).toBe(seed.rejections.length);
  });
});
