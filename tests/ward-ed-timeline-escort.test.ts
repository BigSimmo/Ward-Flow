import { describe, expect, it } from "vitest";

import { edDepartmentTimelineEvents } from "../src/components/ward-management/ed/ed-screen-timeline";
import { seedWardFlowState } from "../src/components/ward-management/ward-flow-reducer";
import type { EscortType, Movement } from "../src/components/ward-management/ward-model";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

/** R4 review fix (5 Dec 2026): the ED timeline's escort line keeps the word "required". */
const state = seedWardFlowState();
const journey = state.movements.find((movement) => movement.originEdId !== undefined)!;

function transportDetail(escortType: EscortType | undefined): string | undefined {
  const movement = {
    ...journey,
    transport: {
      id: "t-escort",
      provider: "Ambulance service",
      escortRequired: true,
      ...(escortType === undefined ? {} : { escortType }),
      acceptedAt: NOW_ANCHOR - 5,
    },
  } as unknown as Movement;
  const events = edDepartmentTimelineEvents({
    movements: [movement],
    units: state.units,
    referrals: state.referrals,
    registryPatients: state.patients,
    thisEdId: journey.originEdId!,
    now: NOW_ANCHOR,
  });
  return events.find((event) => (event.id ?? "").startsWith(`transport-${journey.id}-`))?.detailText;
}

describe("ED timeline escort wording", () => {
  it("reads Clinical escort required when the type was never recorded", () => {
    expect(transportDetail(undefined)).toBe("Clinical escort required");
  });

  it("names the type and keeps required", () => {
    expect(transportDetail("police")).toBe("Police escort required");
    expect(transportDetail("nurse_and_security")).toBe("Nurse and security escort required");
  });
});
