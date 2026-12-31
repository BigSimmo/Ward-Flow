import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { WardDischargesMatrix } from "@/components/ward-management/ward/ward-discharges-matrix";
import { WardFlowProvider } from "@/components/ward-management/ward-flow-provider";
import {
  leavingTodayLine,
  morningDischargeCounts,
  notDueTodayWords,
} from "@/components/ward-management/ward-morning-discharges";
import { expectedToLeaveToday, heldUpBeforeMidnight } from "@/components/ward-management/ward-leaving-today";
import type { BedRelease, LeaveBed } from "@/components/ward-management/ward-model";
import {
  heldUpBeside,
  isHeldUpToday,
  isLeavingToday,
} from "@/components/ward-management/ward-releases-expected-to-free";
import { siteFigures } from "@/components/ward-management/statistics/statistics-map-view";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR, unitById } from "@/components/ward-management/ward-sites";

/** N-03, N-04, N-18, N-21 and N-22 (clinical sitting 26 Dec 2026): one rule for "leaving today". */
const HOUR = 60;
const unit = unitById("rph-adult-secure")!;
const release = (id: string, expectedAt: number, blocker: BedRelease["blocker"] = null): BedRelease =>
  ({
    id,
    unitId: unit.id,
    admissionId: `stay-${id}`,
    state: "expected",
    expectedAt,
    blocker,
    waitingOn: null,
  }) as BedRelease;

const due = release("due", NOW_ANCHOR + HOUR);
const held = release("held", NOW_ANCHOR + HOUR, "Awaiting transport" as BedRelease["blocker"]);
const past = release("past", NOW_ANCHOR - HOUR);
const tomorrow = release("tomorrow", NOW_ANCHOR + 24 * HOUR);
const all = [due, held, past, tomorrow];

describe("leaving today", () => {
  it("leaves out held up, overdue and tomorrow, each said beside it", () => {
    expect(all.filter((each) => isLeavingToday(each, NOW_ANCHOR))).toEqual([due]);
    expect(all.filter((each) => isHeldUpToday(each, NOW_ANCHOR))).toEqual([held]);
    const counts = morningDischargeCounts(all, NOW_ANCHOR);
    expect(counts).toMatchObject({ dueToday: 1, heldUpToday: 1, overdue: 1, dueTomorrow: 1 });
    expect(notDueTodayWords(counts)).toEqual(["+1 held up", "1 overdue", "1 due tomorrow"]);
    expect(leavingTodayLine(counts)).toBe("Expected to leave today: 1, +1 held up. Also 1 overdue, 1 due tomorrow.");
    expect(leavingTodayLine(morningDischargeCounts([due], NOW_ANCHOR))).toBe("Expected to leave today: 1.");
    expect(heldUpBeside(0)).toBeUndefined();
  });

  it("gives the Statistics top and its map one answer, held up and passed times left out", () => {
    expect(expectedToLeaveToday(all, NOW_ANCHOR)).toEqual([due]);
    expect(heldUpBeforeMidnight(all, NOW_ANCHOR)).toEqual([held]);
    const seed = seedWardFlowState();
    const sites = siteFigures({ ...seed, bedReleases: all, now: NOW_ANCHOR });
    expect(sites.reduce((sum, site) => sum + site.dueToday, 0)).toBe(1);
  });
});

describe("All discharges rows", () => {
  it("name the person, UMRN and bed on every release, leave and held up row", () => {
    const leave = {
      id: "leave-1",
      unitId: unit.id,
      admissionId: "stay-leave",
      expectedReturn: NOW_ANCHOR + HOUR,
      confirmedAt: NOW_ANCHOR - HOUR,
      confirmedBy: "ward",
    } as LeaveBed;
    render(
      <WardFlowProvider initialNow={NOW_ANCHOR}>
        <WardDischargesMatrix
          unit={unit}
          releasesCountedToday={[due, held]}
          unitLeaveBeds={[leave]}
          blockedReleases={[held]}
          now={NOW_ANCHOR}
          confirmBedRelease={vi.fn()}
          clearBedReleaseBlock={vi.fn()}
          endLeaveBed={vi.fn()}
          personOf={(id) => ({ label: `Sample ${id} (Bed 4)`, umrn: `UM-${id}` })}
        />
      </WardFlowProvider>,
    );
    expect(screen.getAllByTestId("ward-discharge-row-person").map((row) => row.textContent)).toEqual([
      "Sample stay-due (Bed 4)UM-stay-due",
      "Sample stay-held (Bed 4)UM-stay-held",
      "Sample stay-leave (Bed 4)UM-stay-leave",
      "Sample stay-held (Bed 4)UM-stay-held",
    ]);
  });
});
