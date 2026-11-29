import { describe, expect, it } from "vitest";

import { bookTransportBlockedReason } from "../src/components/ward-management/ed/ed-blocked-reasons";
import { wardPlaceLookup } from "../src/components/ward-management/ward-access-places";
import { scopeWorkspace } from "../src/components/ward-management/ward-access-scope";
import { seedWardFlowState } from "../src/components/ward-management/ward-flow-reducer";
import { HEALTH_SERVICES } from "../src/components/ward-management/ward-model";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";

/*
 * Role desk check (29 Nov 2026, D-285): the officer books nothing, so the pulled beds still waiting
 * for a booking never reach the officer's jobs. The officer's hero still says how many there are,
 * from a count the scope carries, never the journeys themselves. Synthetic seed only.
 */
const state = seedWardFlowState();
const places = wardPlaceLookup(state.units);
const options = { now: NOW_ANCHOR, places };
const awaiting = state.movements.filter(
  (movement) => !movement.closure && bookTransportBlockedReason(movement) === undefined,
);

describe("officer's count of pulled beds with no transport booked (D-285)", () => {
  it("counts what the full-access Needs transport list counts, and sends none of those journeys", () => {
    expect(awaiting.length, "the seed has pulled beds waiting for a booking").toBeGreaterThan(0);
    const scoped = scopeWorkspace(state, { role: "officer", scope: { kind: "jobs" } }, options);
    expect(scoped.officerAwaitingBooking).toBe(awaiting.length);
    const sent = new Set(scoped.movements.map((movement) => movement.id));
    expect(awaiting.filter((movement) => sent.has(movement.id))).toEqual([]);
    // A service officer counts only its own service's beds, and the services add up.
    const perService = HEALTH_SERVICES.map(
      (service) =>
        scopeWorkspace(state, { role: "officer", scope: { kind: "jobs", service } }, options).officerAwaitingBooking ??
        -1,
    );
    expect(perService.every((count) => count >= 0)).toBe(true);
    expect(perService.reduce((sum, count) => sum + count, 0)).toBeGreaterThanOrEqual(awaiting.length);
  });

  it("is carried on an officer desk only", () => {
    for (const access of [
      { role: "coordinator", scope: { kind: "service", service: "North Metro" } },
      { role: "ward", scope: { kind: "ward", unitIds: ["rph-adult-secure"] } },
      { role: "ed", scope: { kind: "ed", edId: "peel-ed" } },
    ] as const)
      expect(scopeWorkspace(state, access, options).officerAwaitingBooking, access.role).toBeUndefined();
  });
});
