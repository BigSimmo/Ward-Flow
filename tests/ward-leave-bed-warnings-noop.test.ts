import { describe, expect, it } from "vitest";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import type { LeaveBed } from "@/components/ward-management/ward-model";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const HOUR = 60;
const WARNING_THRESHOLD_MINUTES = CLINICAL_VALUES.leaveOpenWarning.value;

describe("M9: EVALUATE_LEAVE_BED_WARNINGS no-op identity (zero spurious audit/revision churn)", () => {
  it("returns the exact same state reference with zero audit or rejection churn when no leave beds exist", () => {
    const base = seedWardFlowState();
    const empty: WardFlowState = { ...base, leaveBeds: [] };

    const next = wardFlowReducer(empty, {
      type: "EVALUATE_LEAVE_BED_WARNINGS",
      role: "coordinator",
      now: NOW_ANCHOR,
    });

    expect(next).toBe(empty);
    expect(next.leaveBeds).toBe(empty.leaveBeds);
    expect(next.notices).toBe(empty.notices);
    expect(next.auditEvents).toBe(empty.auditEvents);
    expect(next.auditSequence).toBe(empty.auditSequence);
    expect(next.rejections).toBe(empty.rejections);
  });

  it("returns state unchanged when leave beds are below threshold or already warned, and emits once when due", () => {
    const base = seedWardFlowState();
    const unitId = base.units[0]!.id;
    const admissionId = base.admissions.find((admission) => admission.unitId === unitId)?.id ?? base.admissions[0]!.id;
    const confirmedAt = NOW_ANCHOR;
    const leaveBed: LeaveBed = {
      id: "LV-M9-1",
      unitId,
      admissionId,
      confirmedAt,
      confirmedBy: "ward",
      expectedReturn: confirmedAt + WARNING_THRESHOLD_MINUTES + 12 * HOUR,
      kind: "off_ward",
    };
    const withLeave: WardFlowState = { ...base, leaveBeds: [leaveBed] };

    // Before threshold: strict no-op (`===`), no audit event, no rejection.
    const early = wardFlowReducer(withLeave, {
      type: "EVALUATE_LEAVE_BED_WARNINGS",
      role: "ward",
      now: confirmedAt + WARNING_THRESHOLD_MINUTES - 1,
    });
    expect(early).toBe(withLeave);
    expect(early.auditEvents).toBe(withLeave.auditEvents);
    expect(early.rejections).toBe(withLeave.rejections);

    // At threshold: updates leave bed, appends one warning notice, and records an accepted audit entry.
    const dueAt = confirmedAt + WARNING_THRESHOLD_MINUTES;
    const warned = wardFlowReducer(withLeave, {
      type: "EVALUATE_LEAVE_BED_WARNINGS",
      role: "ward",
      now: dueAt,
    });
    expect(warned).not.toBe(withLeave);
    expect(warned.leaveBeds[0]!.openWarningAt).toBe(dueAt);
    expect(warned.notices.length).toBe(withLeave.notices.length + 1);
    expect(warned.notices.at(-1)!.kind).toBe("leave_bed_open_warning");
    expect(warned.auditEvents.length).toBe(withLeave.auditEvents.length + 1);
    expect(warned.rejections.length).toBe(withLeave.rejections.length);

    // Second evaluation after warning already set: strict no-op (`===`), no duplicate notice or audit churn.
    const repeat = wardFlowReducer(warned, {
      type: "EVALUATE_LEAVE_BED_WARNINGS",
      role: "coordinator",
      now: dueAt + HOUR,
    });
    expect(repeat).toBe(warned);
    expect(repeat.notices).toBe(warned.notices);
    expect(repeat.auditEvents).toBe(warned.auditEvents);
    expect(repeat.auditSequence).toBe(warned.auditSequence);
    expect(repeat.rejections).toBe(warned.rejections);
  });
});
