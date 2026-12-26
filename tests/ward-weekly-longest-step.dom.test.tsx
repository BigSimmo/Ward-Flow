import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  MIN_TIMED_STEPS_FOR_LONGEST,
  usePilotFigures,
  type WeeklyPilot,
} from "@/components/ward-management/reports/pilot-measures-section";
import { pilotMeasures } from "@/components/ward-management/reports/pilot-measures";
import { reportWeek } from "@/components/ward-management/reports/weekly-report";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

/** One week's measures with the first `timed` of the five steps given a typical time. */
function measuresWith(timed: number): WeeklyPilot {
  const measures = pilotMeasures(
    {
      movements: [],
      referrals: [],
      patients: [],
      now: NOW_ANCHOR,
      pullHoldMinutes: 60,
      units: [],
      morningRollupConfirmations: {},
      morningRollupDeadlineMinutes: 570,
    } as never,
    reportWeek(0, NOW_ANCHOR, new Date("2026-11-16T00:00:00+08:00")),
  );
  return {
    ...measures,
    steps: measures.steps.map((step, index) => ({
      ...step,
      summary:
        index < timed
          ? { ...step.summary, median: 10 * (index + 1), p90: 100, sampleSize: 9, population: 9 }
          : { ...step.summary, median: null, p90: null },
    })),
  } as WeeklyPilot;
}
const figures = (timed: number) => renderHook(() => usePilotFigures(measuresWith(timed))).result.current;

describe("R2-2-01: a longest step is named only with enough timed steps", () => {
  it("needs 4 of the 5 steps", () => {
    expect(MIN_TIMED_STEPS_FOR_LONGEST).toBe(4);
    expect(figures(4)).toMatchObject({ longestStepId: "leave", longestStepShare: { inUse: 40, beds: 100 } });
    expect(figures(4).longestStepNote).toBeUndefined();
    expect(figures(5).longestStepId).toBe("travel");
  });

  it("says how many steps have times when it names none", () => {
    for (const timed of [0, 2, 3]) {
      const shown = figures(timed);
      expect(shown.longestStepId).toBeUndefined();
      expect(shown.longestStepShare).toBeUndefined();
      expect(shown.longestStepNote).toBe(`Longest step not shown: ${timed} of 5 steps have times`);
    }
    expect(figures(1).longestStepNote).toBe("Longest step not shown: 1 of 5 steps has a time");
  });
});
