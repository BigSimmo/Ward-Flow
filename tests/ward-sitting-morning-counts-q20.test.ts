import { describe, expect, it } from "vitest";

import { MINUTES_PER_DAY } from "../src/components/ward-management/ward-clock";
import { seedWardFlowState } from "../src/components/ward-management/ward-flow-reducer";
import type { BedRelease } from "../src/components/ward-management/ward-model";
import { NOW_ANCHOR } from "../src/components/ward-management/ward-sites";
import {
  heldUpCountLabel,
  morningDischargeCounts,
} from "../src/components/ward-management/ward/ward-morning-discharges";

/** Clinical sitting 26 Dec 2026, Q20: discharges today are due today only; the rest have their own number. */
describe("morning discharge counts", () => {
  const template = seedWardFlowState().bedReleases.find((release) => release.state !== "discharged")!;
  const release = (id: string, expectedAt: number, changes: Partial<BedRelease> = {}): BedRelease => ({
    ...template,
    id,
    expectedAt,
    blocker: null,
    ...changes,
  });

  it("counts each person once as due today, overdue or due tomorrow, with held up beside them", () => {
    const counts = morningDischargeCounts(
      [
        release("today", NOW_ANCHOR + 60),
        release("overdue", NOW_ANCHOR - 60),
        release("overdue-held", NOW_ANCHOR - 120, { blocker: "Awaiting transport" as BedRelease["blocker"] }),
        release("tomorrow", NOW_ANCHOR + MINUTES_PER_DAY),
        release("later", NOW_ANCHOR + 5 * MINUTES_PER_DAY),
        release("gone", NOW_ANCHOR - 30, { state: "discharged" }),
      ],
      NOW_ANCHOR,
    );
    expect(counts).toEqual({
      dueToday: 1,
      heldUpToday: 0,
      overdue: 2,
      dueTomorrow: 1,
      heldUp: 1,
      heldUpOverdue: 1,
      notDueToday: 3,
    });
    expect(heldUpCountLabel(counts)).toBe("held up, also overdue");
  });
});
