/**
 * Mechanism review (1 Dec 2026), item 9: the Tools message says "Longest in ED" and counts only people
 * still waiting in the department: a person in transit, or with no recorded ED arrival, is not counted
 * (D-296). Synthetic seed data only.
 */
import { describe, expect, it } from "vitest";

import { operationalMessage } from "@/components/ward-management/tools/ward-tool-messages";
import { DEFAULT_DUE_SOON_THRESHOLDS, splitDuration } from "@/components/ward-management/ward-clock";
import { isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { longestInEd } from "@/components/ward-management/ward-shared-figures";
import { activeWardNetwork, NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const state = seedWardFlowState();

function longestLine(movements: typeof state.movements): string {
  const message = operationalMessage("escalation", {
    units: state.units,
    admissions: state.admissions,
    movements,
    referrals: state.referrals,
    bedReleases: state.bedReleases,
    leaveBeds: state.leaveBeds,
    now: NOW_ANCHOR,
    thresholds: DEFAULT_DUE_SOON_THRESHOLDS,
    network: activeWardNetwork(),
  });
  return message.groups.flatMap((group) => group.lines).find((line) => line.startsWith("Longest"))!;
}

describe("Tools: Longest in ED", () => {
  it("is the longest recorded wait among people still waiting in the ED", () => {
    const minutes = longestInEd(state.movements.filter(isWaitingInEd), NOW_ANCHOR);
    expect(minutes).toBeDefined();
    expect(longestLine(state.movements)).toBe(`Longest in ED: ${splitDuration(minutes!)}.`);
  });

  it("does not count a person in transit, however long ago their journey opened", () => {
    const before = longestLine(state.movements);
    const inTransit = state.movements.filter((movement) => !movement.closure && movement.stage === "moving");
    expect(inTransit.length, "the seed has a journey on the road").toBeGreaterThan(0);
    const ids = new Set(inTransit.map((movement) => movement.id));
    const older = state.movements.map((movement) =>
      ids.has(movement.id) ? { ...movement, openedAt: NOW_ANCHOR - 90 * 24 * 60 } : movement,
    );
    expect(longestLine(older)).toBe(before);
  });
});
