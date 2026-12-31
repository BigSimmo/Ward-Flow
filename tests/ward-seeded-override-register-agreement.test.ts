import { describe, expect, it } from "vitest";

import { isRecordedOverride } from "@/components/ward-management/governance-shared";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import {
  seededOverrideEntries,
  syntheticGovernanceAuditEvents,
} from "@/components/ward-management/ward-governance-seed";
import { wardOverridesBeyondMovements } from "@/components/ward-management/ward-referral-overrides";

// NEW-42: the Governance figure, the register and each ward's own register count the same overrides.
describe("seeded overrides agree across Governance and the ward home", () => {
  const state = seedWardFlowState();
  const events = syntheticGovernanceAuditEvents(state);
  const listed = seededOverrideEntries(events, state.movements);

  it("counts as overrides only the sample entries the register lists, not the refused pull", () => {
    expect(events.filter((event) => event.category === "override").some((event) => event.outcome === "denied")).toBe(
      true,
    );
    expect(events.filter(isRecordedOverride)).toHaveLength(listed.length);
    expect(listed.length).toBeGreaterThan(0);
  });

  it("puts each sample override on the register of the ward it was made against, cut to that ward", () => {
    for (const entry of listed) {
      for (const unitId of entry.override.unitIds) {
        const own = wardOverridesBeyondMovements(state, unitId);
        expect(own).toContainEqual({ ...entry, override: { ...entry.override, unitIds: [unitId] } });
      }
    }
    const untouched = state.units.find((unit) => listed.every((entry) => !entry.override.unitIds.includes(unit.id)))!;
    expect(wardOverridesBeyondMovements(state, untouched.id)).toEqual([]);
  });
});
