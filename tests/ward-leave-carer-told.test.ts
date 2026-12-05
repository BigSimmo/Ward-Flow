import { describe, expect, it } from "vitest";
import { seedWardFlowStateAt, wardFlowReducer } from "@/components/ward-management/ward-flow-reducer";

describe("leave carer told (item 15)", () => {
  it("keeps the advisory tick on the leave bed", () => {
    const state = seedWardFlowStateAt(0);
    const stay = state.admissions.find(
      (a) => a.state === "occupied" && !state.leaveBeds.some((bed) => bed.admissionId === a.id),
    )!;
    const next = wardFlowReducer(state, {
      type: "RECORD_LEAVE_BED",
      role: "ward",
      now: 10 * 60,
      unitId: stay.unitId,
      actingUnitId: stay.unitId,
      admissionId: stay.id,
      expectedReturn: 14 * 60,
      carerTold: false,
    });
    expect(next.leaveBeds.find((bed) => bed.admissionId === stay.id)?.carerTold).toBe(false);
  });
});
