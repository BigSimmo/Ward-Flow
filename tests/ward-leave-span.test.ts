import { describe, expect, it } from "vitest";
import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";
import { bedSquaresNotes } from "@/components/ward-management/bed-squares";
import { seedWardFlowStateAt, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";
import {
  inferLeaveSpan,
  leaveSpanOf,
  overnightLeaveCount,
  overnightLeaveNote,
  type LeaveBed,
} from "@/components/ward-management/ward-model-leave";
import { isValidStoredWardFlowState } from "@/components/ward-management/ward-flow-storage-validation";

const DAY = MINUTES_PER_DAY;
const bed = (over: Partial<LeaveBed>): LeaveBed => ({
  id: "lb",
  unitId: "u",
  admissionId: "a",
  confirmedAt: 10 * 60,
  expectedReturn: 14 * 60,
  confirmedBy: "Ward",
  ...over,
});

describe("leave Day or Overnight", () => {
  it("infers Day for a return on the same day and Overnight after midnight or a later day", () => {
    expect(inferLeaveSpan(10 * 60, 17 * 60)).toBe("day");
    expect(inferLeaveSpan(10 * 60, DAY - 1)).toBe("day");
    expect(inferLeaveSpan(10 * 60, DAY)).toBe("overnight");
    expect(inferLeaveSpan(23 * 60, DAY + 60)).toBe("overnight");
    expect(inferLeaveSpan(10 * 60, 9 * DAY)).toBe("overnight");
  });

  it("reads a leave of any length after midnight as Overnight", () => {
    expect(inferLeaveSpan(0, 400 * DAY)).toBe("overnight");
  });

  // D-365 item 5 (R2-46-09): there is no cap, so the typed return is the one saved, however far off.
  it("never caps leave: a return weeks away is saved, and changed, exactly as typed", () => {
    const state = seedWardFlowStateAt(0);
    const stay = state.admissions.find(
      (a) => a.state === "occupied" && !state.leaveBeds.some((b) => b.admissionId === a.id),
    )!;
    const at = 10 * 60;
    const saved = wardFlowReducer(state, {
      type: "RECORD_LEAVE_BED",
      role: "ward",
      now: at,
      unitId: stay.unitId,
      actingUnitId: stay.unitId,
      admissionId: stay.id,
      expectedReturn: at + 60 * DAY,
    });
    const record = saved.leaveBeds.find((b) => b.admissionId === stay.id)!;
    expect(record.expectedReturn).toBe(at + 60 * DAY);
    const changed = wardFlowReducer(saved, {
      type: "CHANGE_LEAVE_RETURN_TIME",
      role: "ward",
      now: at + 1,
      leaveBedId: record.id,
      actingUnitId: stay.unitId,
      expectedReturn: at + 120 * DAY,
    });
    expect(changed.leaveBeds.find((b) => b.id === record.id)?.expectedReturn).toBe(at + 120 * DAY);
  });

  it("reads the recorded choice, or works it out for an older record", () => {
    expect(leaveSpanOf(bed({}))).toBe("day");
    expect(leaveSpanOf(bed({ expectedReturn: DAY + 8 * 60 }))).toBe("overnight");
    expect(leaveSpanOf(bed({ span: "day", expectedReturn: DAY + 8 * 60 }))).toBe("day");
    expect(leaveSpanOf(bed({ span: "overnight" }))).toBe("overnight");
  });

  it("counts and words the split once", () => {
    const beds = [bed({}), bed({ span: "overnight" }), bed({ expectedReturn: 2 * DAY })];
    expect(overnightLeaveCount(beds)).toBe(2);
    expect(overnightLeaveNote(2)).toBe("(2 overnight)");
    expect(overnightLeaveNote(0)).toBeUndefined();
    expect(
      bedSquaresNotes({ onLeave: [bed({}), bed({ span: "overnight" }), bed({ expectedReturn: 2 * DAY })] }).map(
        (n) => n.text,
      ),
    ).toEqual(["3 on leave, 2 overnight"]);
    expect(bedSquaresNotes({ onLeave: [bed({})] }).map((n) => n.text)).toEqual(["1 on leave"]);
    expect(bedSquaresNotes({ onLeave: 3 }).map((n) => n.text)).toEqual(["3 on leave"]);
  });

  it("stores the chosen span on the leave record, and none when not given", () => {
    const state = seedWardFlowStateAt(0);
    const stay = state.admissions.find(
      (a) => a.state === "occupied" && !state.leaveBeds.some((b) => b.admissionId === a.id),
    )!;
    const base = {
      type: "RECORD_LEAVE_BED" as const,
      role: "ward" as const,
      now: 10 * 60,
      unitId: stay.unitId,
      actingUnitId: stay.unitId,
      admissionId: stay.id,
      expectedReturn: 14 * 60,
    };
    const chosen = wardFlowReducer(state, { ...base, span: "overnight" });
    expect(chosen.leaveBeds.find((b) => b.admissionId === stay.id)?.span).toBe("overnight");
    const none = wardFlowReducer(state, base);
    const record = none.leaveBeds.find((b) => b.admissionId === stay.id)!;
    expect(record.span).toBeUndefined();
    expect(leaveSpanOf(record)).toBe("day");
    // A saved state carrying the span, or none, restores.
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(chosen)))).toBe(true);
    expect(isValidStoredWardFlowState(JSON.parse(JSON.stringify(none)))).toBe(true);
  });
});
