import { describe, expect, it } from "vitest";

import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { observationAt } from "@/components/ward-management/ward-observation";
import { acceptedOnConstantObservation } from "@/components/ward-management/ward/ward-accepted-constant-obs";

/* DA-078: people accepted here on constant observation, counted apart from ward beds. */
describe("accepted on constant observation", () => {
  const base = seedWardFlowState().movements.find((movement) => movement.stage === "accepted_awaiting_bed")!;
  const count = (over: Partial<typeof base>, ward = base.acceptedUnitId!) =>
    acceptedOnConstantObservation([{ ...base, ...over }], ward);

  it("counts this ward's own, not other levels, other wards or people already arrived", () => {
    expect(count({ observation: observationAt("arms_length") })).toBe(1);
    expect(count({ observation: observationAt("general") })).toBe(0);
    expect(count({ observation: observationAt("arms_length") }, "another-ward")).toBe(0);
    expect(count({ observation: observationAt("arms_length"), stage: "arrived" })).toBe(0);
  });
});
