// M120 (master audit list, 10 Nov 2026): forecasts stay honest. A fixed synthetic history checks the
// track-record arithmetic by hand; a read-through of every forecast surface finds no "will get"
// wording; D-108's "Not a prediction" stays on Home's tomorrow line. The method-line gaps it found are fixed (D-125).
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  forecastTrackRecord,
  type ForecastHistoryEntry,
} from "../src/components/ward-management/forecast/forecast-history";

// One bed type carries the whole figure here, so each type-by-type miss is the total miss over 4.
const entry = (day: number, nowGap: number, low: number, likely: number, high: number): ForecastHistoryEntry => ({
  day,
  at: day * 1440 + 480,
  nowGap,
  tomorrow: { low, likely, high },
  kinds: {
    locked_adult: { now: nowGap, likely },
    open_adult: { now: 0, likely: 0 },
    older_adult: { now: 0, likely: 0 },
    youth: { now: 0, likely: 0 },
  },
});

describe("M120 forecast track record arithmetic (fixed synthetic history)", () => {
  // Day 1 forecasts day 2 as 2 to 6 (likely 4). Day 2's gap is 5: inside, miss +1.
  // Day 2 forecasts day 3 as 1 to 5 (likely 3). Day 3's gap is 7: outside, miss +4.
  // Day 4 is missing, so day 5 is not scored (no forecast the day before).
  // Day 5 forecasts day 6 as 0 to 4 (likely 2). Day 6's gap is 4, on the top edge: inside, miss +2.
  // Day 6 forecasts day 7 as 3 to 7 (likely 5). Day 7's gap is 2: outside, miss -3 (counted as 3).
  const history = [
    entry(3, 7, 4, 6, 8),
    entry(1, 3, 2, 4, 6),
    entry(2, 5, 1, 3, 5),
    entry(5, 0, 0, 2, 4),
    entry(6, 4, 3, 5, 7),
    entry(7, 2, 0, 0, 0),
  ];
  const record = forecastTrackRecord(history);

  it("scores only days whose previous day holds a forecast, in day order", () => {
    expect(record.days.map((day) => day.day)).toEqual([2, 3, 6, 7]);
  });
  it("counts a day on the range's edge as inside, and every other day exactly", () => {
    expect(record.days.map((day) => day.inRange)).toEqual([true, false, true, false]);
    expect(record.inRange).toBe(2);
  });
  it("signs each miss as actual minus likely and averages their sizes to one decimal", () => {
    expect(record.days.map((day) => day.miss)).toEqual([1, 4, 2, -3]);
    // R2-42-01: each of four bed types is scored, so (1 + 4 + 2 + 3) / 4 days / 4 types = 0.625.
    expect(record.averageMiss).toBe(0.6);
  });
  it("is empty, with no average, until two consecutive days exist", () => {
    expect(forecastTrackRecord([entry(1, 3, 2, 4, 6)])).toEqual({
      days: [],
      inRange: 0,
      scoredDays: 0,
      averageMiss: null,
      lean: { kind: "too-few-days", high: 0, low: 0 },
    });
    expect(forecastTrackRecord([entry(1, 3, 2, 4, 6), entry(3, 3, 2, 4, 6)]).averageMiss).toBeNull();
  });
});

const root = path.resolve(__dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const SURFACES = [
  "src/components/ward-management/forecast/ed-access-risk-card.tsx",
  "src/components/ward-management/forecast/ed-access-risk.ts",
  "src/components/ward-management/forecast/forecast-alerts-group.tsx",
  "src/components/ward-management/forecast/forecast-alerts.ts",
  "src/components/ward-management/forecast/forecast-brief.ts",
  "src/components/ward-management/forecast/forecast-brief-panel.tsx",
  "src/components/ward-management/forecast/forecast-track-record.tsx",
  "src/components/ward-management/bed-meeting/bed-meeting-tv.tsx",
  "src/components/ward-management/coordinator/planned-list.tsx",
];

describe("M120 forecast wording read-through", () => {
  it.each(SURFACES)("%s promises no bed to anyone", (file) => {
    // Strings only: comments may quote the forbidden words when explaining the rule.
    const strings = read(file).match(/(["'`])(?:\\.|(?!\1)[^\\])*\1/g) ?? [];
    const promise =
      /\bwill (get|be given|be admitted|be placed|receive)\b|\bguarantee|\bpromised (a |the )?bed|\bbed (is )?secured\b|\bconfirmed bed\b/i;
    expect(strings.filter((text) => promise.test(text))).toEqual([]);
  });
  it("D-108: Home's tomorrow line still says Not a prediction", () => {
    expect(read("src/components/ward-management/coordinator/planned-list.tsx")).toContain("Not a prediction.");
  });
  // Fixed (Josh approved, D-125, 10 Nov 2026). The rendered checks are in
  // tests/ward-audit-m120-forecast-card.dom.test.tsx; these pin the source so a copy cannot drift.
  const METHOD = "From recorded waits and releases. Not a prediction.";
  it("M120 fixed: one method line, in plain words", () => {
    expect(read("src/components/ward-management/ward-forecast-method.ts")).toContain(`"${METHOD}"`);
  });
  it("M120 fixed: the ED 'May pass' card names nobody, has no Find a bed button and carries the method line", () => {
    // Code only: the header comment explains what was taken out.
    const card = read("src/components/ward-management/forecast/ed-access-risk-card.tsx").replace(/^\s*\/\/.*$/gm, "");
    expect(card).not.toMatch(/usePatientOf|formalName|umrn|Find a bed|movementHref/);
    expect(card).toContain("{FORECAST_METHOD_LINE}");
  });
  it("M120 fixed: the bed meeting TV Tomorrow column and brief carry the method line", () => {
    expect(read("src/components/ward-management/bed-meeting/bed-meeting-tv.tsx")).toMatch(
      /bed-meeting-tv-tomorrow-method[^>]*>\s*Tomorrow: \{FORECAST_METHOD_LINE\}/,
    );
    expect(read("src/components/ward-management/forecast/forecast-brief-panel.tsx")).toContain(
      "{FORECAST_METHOD_LINE}",
    );
  });
  it("M120 fixed: forecast alerts ('May pass the ED access target') carry the method line", () => {
    expect(read("src/components/ward-management/forecast/forecast-alerts-group.tsx")).toContain(
      "{FORECAST_METHOD_LINE}",
    );
  });
});
