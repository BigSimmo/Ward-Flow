import { describe, expect, it } from "vitest";

import {
  bedCountWindowWords,
  confirmedDueOut,
  dueOutWords,
  freshBedCounts,
  lastCountedWords,
} from "@/components/ward-management/capacity/bed-count-words";
import { bedCountText } from "@/components/ward-management/bed-meeting/tv-bed-count-text";
import { BED_COUNT_FRESH_MINUTES } from "@/components/ward-management/ward-clinical-values";
import { MINUTES_PER_DAY, formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { seedWardFlowState } from "@/components/ward-management/ward-flow-reducer";
import { NOW_ANCHOR } from "@/components/ward-management/ward-sites";

const state = seedWardFlowState();

describe("bed count words", () => {
  it("says the signed bed count time as a window", () => {
    expect(bedCountWindowWords(60)).toBe("in the last hour");
    expect(bedCountWindowWords(120)).toBe("in the last 2 hours");
    expect(bedCountWindowWords(45)).toBe("in the last 45 min");
  });

  it("counts a ward out of date by the signed time, oldest first", () => {
    const units = state.units.slice(0, 3).map((unit, index) => ({
      ...unit,
      allocatable: {
        ...unit.allocatable,
        confirmedAt: NOW_ANCHOR - [5, BED_COUNT_FRESH_MINUTES + 1, BED_COUNT_FRESH_MINUTES + 90][index]!,
      },
    }));
    const counts = freshBedCounts(units, NOW_ANCHOR);
    expect(counts).toMatchObject({ confirmed: 1, total: 3 });
    expect(counts.outOfDate.map((unit) => unit.id)).toEqual([units[2]!.id, units[1]!.id]);
  });

  it("never calls a due discharge confirmed unless a ward confirmed it", () => {
    expect(dueOutWords(22, 0)).toBe("22 due today and tomorrow, none confirmed by a ward yet");
    expect(dueOutWords(22, 3)).toBe("22 due today and tomorrow, 3 confirmed by a ward");
    expect(dueOutWords(0, 0)).toBe("None due today or tomorrow");

    const release = state.bedReleases[0]!;
    const unit = { ...state.units.find((each) => each.id === release.unitId)!, isClosed: false };
    const stay = {
      ...state.admissions.find((each) => each.state === "occupied")!,
      id: release.admissionId,
      unitId: unit.id,
    };
    const count = (releaseState: "expected" | "confirmed", days: number) =>
      confirmedDueOut(
        [unit],
        [{ ...stay, expectedDischargeAt: NOW_ANCHOR + days * MINUTES_PER_DAY }],
        [{ ...release, state: releaseState }],
        NOW_ANCHOR,
      );
    expect(count("confirmed", 1)).toBe(1);
    expect(count("expected", 1)).toBe(0);
    expect(count("confirmed", 2)).toBe(0);
  });

  it("gives the bed meeting TV the same words as Handover", () => {
    const at = NOW_ANCHOR - 300;
    const age = { wards: 22, notConfirmed: 1, oldestAt: at, oldestLateWard: "Graylands Older Adult", staleAfter: 60 };
    const words = lastCountedWords("Graylands Older Adult", at, NOW_ANCHOR);
    expect(words).toBe(`Graylands Older Adult, last counted ${formatInstantWithDay(at, NOW_ANCHOR)}`);
    expect(bedCountText(age, NOW_ANCHOR)).toBe(`${words} · late after 60 min`);
    expect(bedCountText({ ...age, notConfirmed: 3 }, NOW_ANCHOR)).toContain("and 2 more wards out of date");
  });
});
