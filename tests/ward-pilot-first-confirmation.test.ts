import { describe, expect, it } from "vitest";

import { pilotMeasures } from "@/components/ward-management/reports/pilot-measures";
import { reportWeek } from "@/components/ward-management/reports/weekly-report";
import { seedWardFlowState, wardFlowReducer, type WardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { MINUTES_PER_DAY } from "@/components/ward-management/ward-clock";

describe("Bed figures on time counts the first confirmation of the day (audit 39)", () => {
  it("keeps an 8:00 ward on time after it confirms again at 11:00", () => {
    const seed = seedWardFlowState();
    const day = 2 * MINUTES_PER_DAY;
    const unitId = seed.units[0]!.id;
    const confirm = (state: WardFlowState, now: number) => {
      const unit = state.units.find((item) => item.id === unitId)!;
      return wardFlowReducer(state, {
        type: "CONFIRM_CAPACITY",
        role: "ward",
        now,
        unitId,
        actingUnitId: unitId,
        value: unit.allocatable.value,
        expectedRevision: unit.allocatable.revision ?? 0,
      });
    };
    const later = confirm(confirm(seed, day + 8 * 60), day + 11 * 60);
    const onTime = (state: WardFlowState) =>
      pilotMeasures(
        {
          movements: state.movements,
          referrals: state.referrals,
          patients: state.patients,
          units: state.units.filter((item) => item.id === unitId),
          morningRollupConfirmations: {},
          morningRollupDeadlineMinutes: 570,
          pullHoldMinutes: state.configuration.pullHoldMinutes,
          now: day + 12 * 60,
        },
        reportWeek(0, day + 12 * 60, new Date("2027-01-02T00:00:00+08:00")),
      ).bedFigures.onTime;
    expect(later.rejections).toEqual(seed.rejections);
    expect(onTime(later)).toBe(1);
  });
});
