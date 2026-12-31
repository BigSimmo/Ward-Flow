import { describe, expect, it } from "vitest";

import { deliveredEmptyWords } from "@/components/ward-management/officer/officer-history-row";
import { wardPlaceLookup } from "@/components/ward-management/ward-access-places";
import { scopeWorkspace } from "@/components/ward-management/ward-access-scope";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/**
 * U16 (friction review, 30 Nov 2026): the transport officer's desk is sent only jobs still on the
 * road, so its Arrived today list is always empty. It must say why, not "Nothing delivered yet today".
 */
describe("the officer desk's empty Arrived today list says why it is empty", () => {
  it("is sent no arrived job, while the full-access view has some", () => {
    const world = seedWardFlowState();
    const scoped = scopeWorkspace(
      world,
      { role: "officer", scope: { kind: "jobs" } },
      { now: NOW_ANCHOR, places: wardPlaceLookup(world.units) },
    );
    expect(world.movements.some((movement) => movement.transport?.arrivedAt !== undefined)).toBe(true);
    expect(scoped.movements.some((movement) => movement.transport?.arrivedAt !== undefined)).toBe(false);
  });

  it("tells the officer that arrived jobs leave the desk, and keeps the full-access words", () => {
    expect(deliveredEmptyWords(true).title).toBe("Arrived jobs leave this desk.");
    expect(deliveredEmptyWords(true).title).not.toMatch(/Nothing delivered/u);
    expect(deliveredEmptyWords(false)).toEqual({ title: "Nothing delivered since 7:00 am." });
  });
});
