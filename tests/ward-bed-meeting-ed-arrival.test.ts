// Audit L2-1 (1 Dec 2026, Josh's yes): the bed meeting's "Longest ED waits" list is an ED-arrival
// measure (item 2c, D-322). A request with no ED arrival recorded is never timed from its raise there,
// so the meeting sheet and TV never say "1 d 2 h waiting" while the ED board says "not recorded".
// Synthetic data only.
import { describe, expect, it } from "vitest";

import { bedMeetingSheet } from "@/components/ward-management/capacity/bed-meeting-derivations";
import { isOpen } from "@/components/ward-management/ward-derivations";
import { DEFAULT_DUE_SOON_THRESHOLDS } from "@/components/ward-management/ward-clock";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const state = seedWardFlowState();
const sheetFor = (movements: typeof state.movements) =>
  bedMeetingSheet({
    ...state,
    movements,
    now: NOW_ANCHOR,
    thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
    service: null,
    nameOf: (movement) => movement.id,
  });

describe("bed meeting longest ED waits read the ED arrival", () => {
  const before = sheetFor(state.movements);
  const target = before.ed.longestWaits[0];

  it("starts from a seeded world with a recorded longest wait", () => {
    expect(target?.waitMinutes).toBeGreaterThan(0);
  });

  it("shows no wait for a person whose ED arrival was not recorded, and ranks them last", () => {
    const movements = state.movements.map((movement) =>
      movement.id === target!.id && isOpen(movement)
        ? { ...movement, openedAt: NOW_ANCHOR - 26 * 60, edArrivalNotRecorded: true as const }
        : movement,
    );
    const after = sheetFor(movements);
    const person = after.ed.longestWaits.find((row) => row.id === target!.id);
    // Before the fix this person led the list at "1 d 2 h"; now they carry no wait, wherever they sit.
    expect(person?.waitMinutes ?? null).toBeNull();
    expect(after.ed.longestWaits[0]?.id).not.toBe(target!.id);
    const recorded = after.ed.longestWaits.filter((row) => row.waitMinutes !== null);
    expect(after.ed.longestWaits.slice(0, recorded.length)).toEqual(recorded);
    const waiting = after.waitingLongest.people.find((row) => row.id === target!.id);
    expect(waiting?.waitMinutes ?? null).toBeNull();
    // The over-24h count already read the ED arrival; it still does.
    expect(after.ed.overLongWait).toBeLessThanOrEqual(before.ed.overLongWait);
  });
});
