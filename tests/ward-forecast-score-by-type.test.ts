import { describe, expect, it } from "vitest";

import { combinedKindGap } from "@/components/ward-management/capacity/capacity-derivations";
import {
  dayDiffered,
  forecastTrackRecord,
  historyEntry,
  parseForecastHistory,
  withKindReadings,
  type ForecastHistoryEntry,
} from "@/components/ward-management/forecast/forecast-history";
import { readingGapText, trackRecordMissText } from "@/components/ward-management/forecast/forecast-track-record";

type Four = [number, number, number, number];
const IDS = ["locked_adult", "open_adult", "older_adult", "youth"] as const;
/** A reading whose totals follow D-191 item 6, as the real forecast's do. */
function reading(day: number, now: Four, likely: Four, at = day * 1440 + 480): ForecastHistoryEntry {
  const total = combinedKindGap(likely);
  return historyEntry(
    at,
    combinedKindGap(now),
    { low: total, likely: total, high: total },
    IDS.map((id, index) => ({ id, now: now[index]!, likely: likely[index]! })),
  );
}
const old = (day: number, nowGap: number, likely: number): ForecastHistoryEntry => ({
  day,
  at: day * 1440 + 480,
  nowGap,
  tomorrow: { low: likely, likely, high: likely },
});

describe("R2-42-01: each bed type is scored on its own", () => {
  it("does not turn one wrong bed into a miss of many", () => {
    // Expected 12 spare across the types; one locked bed fewer reads as "1 short" in total.
    const record = forecastTrackRecord([
      reading(1, [0, 4, 4, 4], [0, 4, 4, 4]),
      reading(2, [-1, 4, 4, 4], [0, 0, 0, 0]),
    ]);
    expect(record.days[0]!.miss).toBe(-13);
    expect(record.days[0]!.typeMiss).toBe(0.25);
    expect(record.averageMiss).toBe(0.3);
  });

  it("does not hide wrong beds that cancel in the total, and still asks for a reason", () => {
    const record = forecastTrackRecord([
      reading(1, [0, 0, 0, 0], [-3, 0, 0, 0]),
      reading(2, [0, -3, 0, 0], [0, 0, 0, 0]),
    ]);
    expect(record.days[0]!.miss).toBe(0);
    expect(record.averageMiss).toBe(1.5);
    expect(dayDiffered(record.days[0]!)).toBe(true);
  });

  it("loads older history, lists it, and never gives it a type-by-type figure", () => {
    const stored = [old(1, 2, 3), old(2, 1, 1), { ...old(3, 0, 0), kinds: { youth: { now: 1 } } }];
    const history = parseForecastHistory(JSON.stringify(stored));
    expect(history).toEqual([old(1, 2, 3), old(2, 1, 1), old(3, 0, 0)]);
    const record = forecastTrackRecord(history);
    expect(record.days).toHaveLength(2);
    expect(record).toMatchObject({ scoredDays: 0, averageMiss: null });
    expect(trackRecordMissText(record)).toBe("Average miss not shown: no day has its bed type figures saved.");
    const mixed = forecastTrackRecord([
      old(1, 0, 0),
      reading(2, [0, 0, 0, 0], [1, 0, 0, 0]),
      reading(3, [0, 0, 0, 0], [0, 0, 0, 0]),
    ]);
    expect(trackRecordMissText(mixed)).toBe(
      "Average miss 0.3 beds for each bed type. Too few days scored to say if it usually expects too many or too few. 1 day not scored by bed type: those figures were not saved.",
    );
  });

  it("survives a save and reload", () => {
    const entry = reading(1, [1, 2, 3, 4], [4, 3, 2, 1]);
    expect(parseForecastHistory(JSON.stringify([entry]))).toEqual([entry]);
  });

  it("gives a shared entry its bed types only from the very same reading", () => {
    const own = reading(1, [1, 0, 0, 0], [2, 0, 0, 0]);
    const { kinds, ...shared } = own;
    expect(withKindReadings([shared], [own])).toEqual([{ ...shared, kinds }]);
    expect(withKindReadings([{ ...shared, at: shared.at + 1 }], [own])[0]!.kinds).toBeUndefined();
    expect(withKindReadings([{ ...shared, nowGap: 9 }], [own])[0]!.kinds).toBeUndefined();
  });
});

describe("R2-42-02: the lean beside the average", () => {
  /** Days 1 to n, each day's expected surplus over what happened given in `over`. */
  const record = (over: number[]) =>
    forecastTrackRecord([
      ...over.map((beds, index) => reading(index + 1, [0, 0, 0, 0], [beds, 0, 0, 0])),
      reading(over.length + 1, [0, 0, 0, 0], [0, 0, 0, 0]),
    ]);
  it("says too many, too few or no clear lean, with the days behind it", () => {
    expect(trackRecordMissText(record([4, 4, -4]))).toContain("Usually expects too many beds (2 of 3 days).");
    expect(trackRecordMissText(record([-4, -4, -4, 0]))).toContain("Usually expects too few beds (3 of 4 days).");
    expect(trackRecordMissText(record([4, -4, 4, -4]))).toContain(
      "No clear lean: too many beds expected on 2 of 4 days, too few on 2.",
    );
    expect(trackRecordMissText(record([4, 4]))).toContain("Too few days scored");
  });
});

describe("R2-42-04: hours between the two readings", () => {
  it("says the real gap, short or long", () => {
    expect(readingGapText({ forecastAt: 0, actualAt: 39 * 60 })).toBe("39 hours between readings");
    expect(readingGapText({ forecastAt: 0, actualAt: 62 })).toBe("1 hour between readings");
    expect(readingGapText({ forecastAt: 0, actualAt: 20 })).toBe("Less than an hour between readings");
  });
});
