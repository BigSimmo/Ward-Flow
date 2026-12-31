import { describe, expect, it } from "vitest";
import { occupancyTrend, onePageFigures, weekChange } from "@/components/ward-management/reports/weekly-one-page";
import { declinedTotal } from "@/components/ward-management/reports/weekly-report";

describe("item 48: one-page weekly print", () => {
  const base = {
    hoursText: "4h",
    edWaits: 3,
    outOfAreaDays: 12,
    delayedDays: 7,
    delayedUnknown: false,
    occupancy: "91%",
    declined: 5,
  };
  it("has five figures, last week beside each, one sentence each", () => {
    const figures = onePageFigures({
      ...base,
      last: { edWaits: 2, outOfAreaDays: 10, delayedDays: 9, occupancy: "89%", declined: 4 },
    });
    expect(figures).toHaveLength(5);
    expect(figures.map((f) => f.last)).toEqual(["2", "10", "9", "89%", "4"]);
    for (const f of figures) expect(f.sentence.match(/\./g)).toHaveLength(1);
  });
  it("says who is still waiting beside a week with no new long wait (REG-299)", () => {
    const [ed] = onePageFigures({ ...base, edWaits: 0, waitingNow: "2 waiting over 24 h now" });
    expect(ed!.value).toBe("0");
    expect(ed!.sentence).toBe("People whose wait in ED passed 4h this week, 2 waiting over 24 h now.");
  });
  it("says there is no earlier week and holds back unknown counts", () => {
    const figures = onePageFigures({ ...base, delayedUnknown: true, declined: "—" });
    expect(figures.every((f) => f.last === undefined)).toBe(true);
    expect(figures[2]!.value).toBe("—");
    expect(figures[4]!.sentence).toMatch(/held back/i);
    expect(figures.every((f) => f.change.words === "No earlier week")).toBe(true);
    expect(declinedTotal({ placement: 2, referral: "—" })).toBe("—");
    expect(declinedTotal({ placement: 2, referral: 3 })).toBe(5);
  });
  it("prints Not recorded and the people when no travel time is recorded (R2-40-04)", () => {
    const none = onePageFigures({ ...base, outOfAreaDays: null, outOfAreaNotRecorded: "3 people" })[1]!;
    expect([none.value, none.unit, none.sentence]).toEqual([
      "Not recorded",
      undefined,
      "Travel time not recorded for 3 people.",
    ]);
    const some = onePageFigures({ ...base, outOfAreaNotRecorded: "3 people" })[1]!;
    expect([some.value, some.sentence]).toEqual([
      "12",
      "Bed days used by people placed outside their area, 3 people not recorded.",
    ]);
  });
  it("says each week-on-week change in words beside its arrow", () => {
    const figures = onePageFigures({
      ...base,
      last: { edWaits: 0, outOfAreaDays: 12, delayedDays: "—", occupancy: "64%", declined: 9 },
    });
    expect(figures.map((f) => [f.change.direction, f.change.words, f.change.from])).toEqual([
      ["up", "Up 3", "from 0 last week"],
      ["same", "No change", "from 12 days last week"],
      ["none", "Last week —", undefined],
      ["up", "Up 27 points", "from 64% last week"],
      ["down", "Down 4", "from 9 last week"],
    ]);
    expect(weekChange("54.6", "2")).toEqual({ direction: "up", words: "Up 52.6", from: "from 2 last week" });
    expect(weekChange("80%", "79%").words).toBe("Up 1 point");
    expect(weekChange("54.6", "2", "days")).toEqual({
      direction: "up",
      words: "Up 52.6 days",
      from: "from 2 days last week",
    });
    expect(weekChange("2", "1", "days")).toEqual({ direction: "up", words: "Up 1 day", from: "from 1 day last week" });
  });
  it("N-40: shows last week as a full week, with no change words, until this week ends", () => {
    const last = { edWaits: 0, outOfAreaDays: 1, delayedDays: 2, occupancy: "64%", declined: 9 };
    const running = onePageFigures({ ...base, delayedUnknown: true, unfinished: true, last });
    expect(running.map((f) => f.change)).toEqual([
      { direction: "none", words: "Last full week 0" },
      { direction: "none", words: "Last full week 1 day" },
      { direction: "none", words: "Last full week 2 days" },
      { direction: "none", words: "Last full week 64%" },
      { direction: "none", words: "Last full week 9" },
    ]);
    expect(JSON.stringify(running)).not.toMatch(/\b(up|down|no change)\b/i);
    expect(onePageFigures({ ...base, unfinished: true })[0]!.change.words).toBe("No earlier week");
    expect(onePageFigures({ ...base, unfinished: false, last })[0]!.change.words).toBe("Up 3");
  });
  it("says the declined split in its sentence, once", () => {
    const declined = onePageFigures({ ...base, declined: 22, declinedSplit: { placement: 7, referral: 15 } })[4]!;
    expect(declined.sentence).toBe("7 placement and 15 referral requests that wards declined.");
  });
  it("draws the occupied time trend only from the first counted week, and only with two or more", () => {
    const week = (id: string, percent: number | null) => ({ id, label: id, percent });
    expect(occupancyTrend([week("a", null), week("b", 60), week("c", null), week("d", 70)]).map((w) => w.id)).toEqual([
      "b",
      "c",
      "d",
    ]);
    expect(occupancyTrend([week("a", null), week("b", 60)])).toEqual([]);
    expect(occupancyTrend([week("a", null)])).toEqual([]);
  });
});
