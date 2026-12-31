import { describe, expect, it, vi } from "vitest";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { Movement } from "@/components/ward-management/ward-model";
import { isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import { isEdInTransit } from "@/components/ward-management/ward-shared-figures";

/**
 * Time audit T8 (13 Nov 2026): the Delays "Past 24 hours" band reads the long-wait value
 * (`LONG_WAIT_MINUTES`, `LONG_WAIT_TEXT`) rather than a typed 24 * 60, so the band, its heading and
 * the middle band's upper edge can never disagree. Proved by moving the value: a typed number would
 * keep the old edge and heading.
 */
vi.mock("@/components/ward-management/ward-operational-defaults", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/components/ward-management/ward-operational-defaults")>();
  return { ...original, LONG_WAIT_MINUTES: 30 * 60, LONG_WAIT_TEXT: "over 30 hours" };
});

const { WAIT_BANDS } = await import("@/components/ward-management/delays/wait-bands");

const bandsFor = (movement: Movement, waited: number) =>
  WAIT_BANDS.filter((band) => band.test({ movement, waited })).map((band) => band.id);

describe("Delays wait bands follow the long-wait value (T8)", () => {
  it("titles the top band from the value", () => {
    // R2-10-04 (Josh, 26 Dec 2026): people with no recorded arrival lead, then the longest waits.
    expect(WAIT_BANDS.slice(0, 2).map((band) => band.title)).toEqual(["Arrival time not recorded", "Over 30 hours"]);
  });

  it("puts every wait in exactly one band, with the top band starting at the value", () => {
    const movements = seedWardFlowState().movements;
    const waiting = movements.find(isWaitingInEd)!;
    const inTransit = movements.find(isEdInTransit)!;
    expect(bandsFor(waiting, 25 * 60)).toEqual(["over8"]);
    expect(bandsFor(waiting, 30 * 60)).toEqual(["over24"]);
    expect(bandsFor(waiting, 30 * 60 - 1)).toEqual(["over8"]);
    expect(bandsFor(inTransit, 30 * 60)).toEqual(["transit"]);
  });
});
