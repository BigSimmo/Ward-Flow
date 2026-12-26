// FE-60 (D-710): a forecast range that runs from short to spare leads, and the single figure is not
// shown. Every other range keeps the single figure first.
import { describe, expect, it } from "vitest";

import { gapRangeWord } from "@/components/ward-management/capacity/capacity-gap-words";
import { forecastLead, runsShortToSpare } from "@/components/ward-management/forecast/forecast-range";
import { tomorrowLine } from "@/components/ward-management/ward/ward-coming-and-going";

describe("a range that runs from short to spare", () => {
  it("leads with the range in place of the single figure", () => {
    expect(forecastLead({ low: -11, likely: -1, high: 71 }, gapRangeWord)).toBe("11 short to 71 spare that fit");
  });

  it("keeps the single figure when the range stays short, stays spare or only touches enough", () => {
    expect(forecastLead({ low: -4, likely: -1, high: -1 }, gapRangeWord)).toBe("1 short");
    expect(forecastLead({ low: 1, likely: 2, high: 5 }, gapRangeWord)).toBe("2 spare that fit");
    expect(runsShortToSpare({ low: -4, high: 0 })).toBe(false);
    expect(runsShortToSpare({ low: 0, high: 4 })).toBe(false);
  });

  it("reads the same on the ward's own Tomorrow line", () => {
    const outlook = {
      until: 0,
      likely: -1,
      low: -1,
      high: 2,
      likelyOut: 0,
      unconfirmed: 0,
      notFlagged: 0,
      bookedIn: 0,
      flaggedTodayPlannedLater: 0,
    };
    expect(tomorrowLine(outlook)).toBe("1 short to 2 spare · From ward dates");
    expect(tomorrowLine({ ...outlook, high: 0 })).toBe("1 short · range 1 short to 0 spare · From ward dates");
  });
});
