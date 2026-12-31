import { describe, expect, it } from "vitest";

import { PERSISTED_AUDIT_EVENTS, appendAudit, type AuditEvent } from "@/components/ward-management/ward-audit";
import type { WardFlowEvent } from "@/components/ward-management/ward-flow-events";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";

/** RR-18 (D-162 item 3): the demo's saved day is its only activity record, so no line drops out of it. */
describe("the saved activity record", () => {
  it("keeps the oldest line once the day passes the server copy's limit", () => {
    const seeded = seedWardFlowState("standard");
    const auditEvents = Array.from(
      { length: PERSISTED_AUDIT_EVENTS },
      (_, index) => ({ id: `audit-${index + 1}`, sequence: index + 1, generation: 0 }) as unknown as AuditEvent,
    );
    const state = { ...seeded, auditEvents, auditSequence: PERSISTED_AUDIT_EVENTS };
    const event = {
      type: "SEND_WARD_BUZZ",
      role: "coordinator",
      now: 600,
      unitId: state.units[0]!.id,
      message: "Synthetic",
      urgent: false,
    } as unknown as WardFlowEvent;
    const next = appendAudit(state, { ...state }, event, { outcome: "accepted", reasonCode: "none" } as never);
    expect(next.auditEvents).toHaveLength(PERSISTED_AUDIT_EVENTS + 1);
    expect(next.auditEvents[0]!.id).toBe("audit-1");
  });
});
