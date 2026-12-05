import { describe, expect, it } from "vitest";

import { restoredPulledBeds } from "../src/components/ward-management/pull-bed-facts";
import { UNDO_WINDOW_MINUTES } from "../src/components/ward-management/ward-operational-defaults";
import type { Movement, Referral } from "../src/components/ward-management/ward-model";

/** MECH-10: a reload keeps "Undo pull" for as long as its own window runs. */
const referral = { id: "RF-T1" } as unknown as Referral;
const units = [{ id: "u1", name: "Test ward" }];
const pulledAt = 600;
const movement = (over: Partial<Movement> = {}): Movement =>
  ({
    id: "WF-T1",
    referralId: "RF-T1",
    stage: "pulled",
    acceptedUnitId: "u1",
    openedAt: 100,
    unwinds: [],
    stageChanges: [
      { at: 150, from: "referral_sent", to: "accepted_awaiting_bed", by: "coordinator" },
      { at: pulledAt, from: "accepted_awaiting_bed", to: "pulled", by: "coordinator" },
    ],
    ...over,
  }) as unknown as Movement;
const rebuild = (now: number, m: Movement = movement(), role: "coordinator" | "ward" = "coordinator") =>
  restoredPulledBeds({
    movements: [m],
    referrals: [referral],
    units,
    now,
    nameOf: () => "Test, Person",
    desk: () => (role === "coordinator" ? { role } : { role, actingUnitId: "u1" }),
  });

describe("restoredPulledBeds", () => {
  it("offers the pull again inside its window, from the pull's own time", () => {
    const [row] = rebuild(pulledAt + UNDO_WINDOW_MINUTES);
    expect(row).toMatchObject({ movementId: "WF-T1", unitId: "u1", stageIndex: 1, at: pulledAt, desk: "coordinator" });
    expect(row?.startedJourney).toBeUndefined();
  });

  it("offers nothing once the window has run out, or for a pull not yet made", () => {
    expect(rebuild(pulledAt + UNDO_WINDOW_MINUTES + 1)).toEqual([]);
    expect(rebuild(pulledAt - 1)).toEqual([]);
  });

  it("offers nothing when the journey has moved on, closed, or another desk made the pull", () => {
    expect(rebuild(pulledAt + 1, movement({ stage: "moving" } as Partial<Movement>))).toEqual([]);
    expect(
      rebuild(pulledAt + 1, movement({ closure: { at: 1, outcome: "did_not_proceed" } } as Partial<Movement>)),
    ).toEqual([]);
    expect(rebuild(pulledAt + 1, movement(), "ward")).toEqual([]);
  });

  it("marks a one-tap pull, which started its journey in the same step", () => {
    const oneTap = movement({
      openedAt: pulledAt,
      stageChanges: [{ at: pulledAt, from: "accepted_awaiting_bed", to: "pulled", by: "coordinator" }],
    } as Partial<Movement>);
    expect(rebuild(pulledAt + 1, oneTap)[0]).toMatchObject({ stageIndex: 0, startedJourney: true });
  });
});
