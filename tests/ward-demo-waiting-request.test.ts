import { describe, expect, it } from "vitest";

import {
  offersAwaitingDeskAnswer,
  wardOffersOutsideQueue,
} from "../src/components/ward-management/referrals/home-ward-offers";
import { seedWardFlowState } from "../src/components/ward-management/ward-flow-reducer";

/** Staff test (D-347): the Example ward desk has one request waiting to accept or decline. */
describe("Example ward waiting request", () => {
  const { movements, referrals } = seedWardFlowState("standard", {});

  it("leaves exactly one request awaiting an answer from Royal Perth Adult Secure", () => {
    const waiting = offersAwaitingDeskAnswer(wardOffersOutsideQueue(movements, referrals), ["rph-adult-secure"]);
    expect(waiting.map((movement) => movement.id)).toEqual(["WF-010"]);
  });

  it("adds no decline or wait-list answer to the seeded record", () => {
    const movement = movements.find((candidate) => candidate.id === "WF-010");
    expect(movement?.declines).toEqual([]);
    expect(movement?.waitlistedUnitIds ?? []).toEqual([]);
  });
});
