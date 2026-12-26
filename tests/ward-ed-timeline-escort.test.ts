import { describe, expect, it } from "vitest";

import { edDepartmentTimelineEvents } from "../src/components/ward-management/ed/ed-screen-timeline";
import { seedWardFlowState } from "../src/components/ward-management/ward-flow-reducer";
import type { EscortType, Movement } from "../src/components/ward-management/ward-model";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

/** R4 review fix (5 Dec 2026): the ED timeline's escort line keeps the word "required". */
const state = seedWardFlowState();
const journey = state.movements.find((movement) => movement.originEdId !== undefined)!;

function transportEvents(transport: Record<string, unknown>) {
  const movement = {
    ...journey,
    transport: { id: "t-escort", provider: "Ambulance service", escortRequired: true, ...transport },
  } as unknown as Movement;
  return edDepartmentTimelineEvents({
    movements: [movement],
    units: state.units,
    referrals: state.referrals,
    registryPatients: state.patients,
    thisEdId: journey.originEdId!,
    now: NOW_ANCHOR,
  }).filter((event) => (event.id ?? "").startsWith(`transport-${journey.id}-`));
}

function transportDetail(escortType: EscortType | undefined): string | undefined {
  return transportEvents({ bookedAt: NOW_ANCHOR - 5, ...(escortType === undefined ? {} : { escortType }) })[0]
    ?.detailText;
}

describe("ED timeline transport booked time (FE-09)", () => {
  it("uses the booking time, never the crew's acceptance", () => {
    const [booked] = transportEvents({ bookedAt: NOW_ANCHOR - 40, acceptedAt: NOW_ANCHOR - 5 });
    expect(booked?.id).toContain(String(NOW_ANCHOR - 40));
    expect(transportEvents({ acceptedAt: NOW_ANCHOR - 5 })).toEqual([]);
  });
});

describe("ED timeline escort wording", () => {
  it("reads Clinical escort required when the type was never recorded", () => {
    expect(transportDetail(undefined)).toBe("Clinical escort required");
  });

  it("names the type and keeps required", () => {
    expect(transportDetail("police")).toBe("Police escort required");
    expect(transportDetail("nurse_and_security")).toBe("Nurse and security escort required");
  });
});
