import { describe, expect, it } from "vitest";

import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import {
  seededOverrideEntries,
  syntheticGovernanceAuditEvents,
} from "@/components/ward-management/ward-governance-seed";

describe("NEW-42: the sample overrides Review shows are in the Overrides register", () => {
  it("lists each recorded one, and not the refused pull", () => {
    const state = seedWardFlowState();
    const events = syntheticGovernanceAuditEvents(state);
    const entries = seededOverrideEntries(events, state.movements);
    const recorded = events.filter(
      (event) => event.category === "override" && event.details && "overrideFactRecorded" in event.details,
    );
    expect(recorded).toHaveLength(3);
    expect(entries).toHaveLength(2);
    expect(entries.every((entry) => entry.override.unitIds.length > 0)).toBe(true);
  });
});
