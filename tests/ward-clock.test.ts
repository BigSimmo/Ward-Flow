import { describe, expect, it, vi } from "vitest";

import {
  MINUTES_PER_DAY,
  absoluteWallClockMinutes,
  calendarDateOf,
  clockState,
  dayOf,
  daysBetween,
  demoDayZero,
  elapsedMinutesSinceMount,
  formatElapsed,
  formatInstant,
  formatInstantWithDay,
  formatRemaining,
  formatSheetMoment,
  perthCalendarDay,
  perthDateTimeLocal,
  perthDayLabel,
  perthMidnight,
  minuteOfDay,
  minutesUntil,
  splitDuration,
  wallClockNow,
  DEFAULT_DUE_SOON_THRESHOLDS,
} from "../src/components/ward-management/ward-clock";
const NOW = 10 * 60 + 42; // 10:42 on the synthetic day

describe("ward clock", () => {
  it("counts minutes forward and backward from now", () => {
    expect(minutesUntil(NOW + 93, NOW)).toBe(93);
    expect(minutesUntil(NOW - 42, NOW)).toBe(-42);
  });

  it("classifies a deadline by how much time is left", () => {
    expect(clockState(NOW - 1, NOW, DEFAULT_DUE_SOON_THRESHOLDS)).toBe("breached");
    expect(clockState(NOW + 30, NOW, DEFAULT_DUE_SOON_THRESHOLDS)).toBe("critical");
    expect(clockState(NOW + 120, NOW, DEFAULT_DUE_SOON_THRESHOLDS)).toBe("due");
    expect(clockState(NOW + 400, NOW, DEFAULT_DUE_SOON_THRESHOLDS)).toBe("clear");
    expect(clockState(NaN, NOW, DEFAULT_DUE_SOON_THRESHOLDS)).toBe("due");
  });

  it("formats a remaining duration for a coordinator, not a machine", () => {
    expect(formatRemaining(93)).toBe("1 h 33 min left");
    expect(formatRemaining(45)).toBe("45 min left");
    expect(formatRemaining(-42)).toBe("42 min overdue");
    expect(formatRemaining(-93)).toBe("1 h 33 min overdue");
  });

  it("formats an instant as a wall-clock time", () => {
    expect(formatInstant(NOW)).toBe("10:42 am");
    expect(formatInstant(9 * 60 + 5)).toBe("9:05 am");
  });

  it("wraps a negative instant into a valid wall-clock time instead of printing -1:-14", () => {
    // A synthetic movement can be authored with openedAt before the day began; the audit
    // timeline must still render a real time, not a negative fragment.
    expect(formatInstant(-14)).toBe("11:46 pm");
    expect(formatInstant(-1440)).toBe("12:00 am");
    expect(formatInstant(-310)).toBe("6:50 pm");
  });

  it("formats an elapsed duration as a wait, never as a breach", () => {
    // A movement opened 95 minutes ago: minutesUntil(now, openedAt) = now - openedAt.
    expect(formatElapsed(minutesUntil(NOW, NOW - 95))).toBe("1 h 35 min waiting");
    expect(formatElapsed(45)).toBe("45 min waiting");
    // formatRemaining would call this "overdue"; formatElapsed must not, and must not go
    // negative even if given a future instant by mistake. RC 2.5 (F-35): nor may it read "0m
    // waiting", which looks like a new arrival; it says the start time is in the future.
    expect(formatElapsed(-10)).toBe("Start time is in the future");
  });

  it("measures elapsed minutes across two same-day readings without wrapping", () => {
    expect(elapsedMinutesSinceMount(NOW, NOW + 93)).toBe(93);
    // Mounted and read at the exact same minute: no elapsed time, not a wrap.
    expect(elapsedMinutesSinceMount(NOW, NOW)).toBe(0);
  });

  it("unwraps a midnight rollover instead of freezing the clock", () => {
    // Mounted late in the day (23:50) and read again after the wallClockNow() wrap to 0 at
    // midnight (00:10): a plain subtraction (10 - 1430) is negative, and clamping that at zero
    // — the pre-fix behaviour — makes every deadline on every screen look frozen at the
    // moment of the wrap. 20 real minutes passed; this must report 20, not 0.
    const mountedAt = 23 * 60 + 50; // 23:50
    const readAfterMidnight = 10; // 00:10 the next day
    expect(elapsedMinutesSinceMount(mountedAt, readAfterMidnight)).toBe(20);
  });

  it("unwraps the boundary case: mounted and read at exactly the same minute across the wrap", () => {
    // A session mounted at 23:59 and read one minute later, at 00:00, must report 1 minute
    // elapsed, not a full day.
    expect(elapsedMinutesSinceMount(23 * 60 + 59, 0)).toBe(1);
    // The wrap is exactly `MINUTES_PER_DAY` wide: mounted at minute 0, read at the last
    // minute of the day before rolling over, is the whole day minus one minute — no wrap
    // needed since `current` is still greater than `mountedAt`.
    expect(elapsedMinutesSinceMount(0, MINUTES_PER_DAY - 1)).toBe(MINUTES_PER_DAY - 1);
  });
});

describe("an instant carries a day as well as a clock face", () => {
  /*
   * WHY THESE EXIST. `Instant` was documented as a bare number and used as two different things:
   * `ward-admissions-seed.ts` writes `ANCHOR - stayDays * MINUTES_PER_DAY` for someone admitted days
   * ago, while `formatInstant` and `wallClockNow` treated every value as a minute of one day. The
   * two meanings never visibly collided, and that is the defect's mechanism rather than luck - a
   * WRAPPING formatter cannot fail on an out-of-range value, it silently produces an in-range one.
   * There is no reading of that system that shows a problem, which is why no test caught it and no
   * screen ever looked wrong.
   */
  it("splits an instant into the day it falls on and the time it shows", () => {
    expect(dayOf(10 * 60 + 42), "642 is 10:42 on the opening day").toBe(0);
    expect(dayOf(10 * 60 + 42 + MINUTES_PER_DAY), "the same clock face, the next day").toBe(1);
    expect(dayOf(10 * 60 + 42 - MINUTES_PER_DAY), "the same clock face, the day before").toBe(-1);
    expect(minuteOfDay(10 * 60 + 42 + 3 * MINUTES_PER_DAY), "three days on, still 10:42").toBe(10 * 60 + 42);
    expect(minuteOfDay(-798), "a negative instant is a real time on an earlier day, not a broken one").toBe(
      10 * 60 + 42,
    );
  });

  it("counts whole days between two instants, across any number of them", () => {
    const arrived = 642 - 4 * MINUTES_PER_DAY;
    expect(daysBetween(arrived, 642), "four days in a bed is four days, not 96 hours").toBe(4);
    expect(daysBetween(642, 642 + 209 * MINUTES_PER_DAY), "a long stay must not overflow into nonsense").toBe(209);
    expect(daysBetween(642, 642 + MINUTES_PER_DAY - 1), "part of a day is not a day").toBe(0);
  });

  it("says a long wait in days, because nobody reads a wait in hundreds of hours", () => {
    // The measured defect, not a hypothetical: seeded out-of-area stays of one to two hundred days
    // rendered through this function as `25 h 30 min` through `5041 h 30 min`. Every number correct, every
    // number unreadable, and the suite entirely green because no assertion was about the format.
    expect(splitDuration(45), "under an hour stays in minutes").toBe("45 min");
    expect(splitDuration(185), "under a day stays in hours and minutes").toBe("3 h 05 min");
    expect(splitDuration(MINUTES_PER_DAY), "exactly one day is a day, not 24 h 00 min").toBe("1 d");
    expect(splitDuration(MINUTES_PER_DAY + 90), "a day and a half").toBe("1 d 1 h");
    expect(splitDuration(30 * 60), "the 30-hour wait that used to read as six hours").toBe("1 d 6 h");
    expect(splitDuration(5041 * 60 + 30), "the measured 5041 h 30 min becomes readable").toBe("210 d 1 h");
  });

  it("leaves every duration below a day exactly as it was", () => {
    // The change must be invisible to the screens that never exceed a day - access targets, bed
    // holds, decision times. A formatter that quietly re-rendered short durations too would move
    // figures on screens nobody asked to change.
    for (const minutes of [0, 1, 59, 60, 61, 239, 240, MINUTES_PER_DAY - 1]) {
      const hours = Math.floor(minutes / 60);
      const remainder = minutes % 60;
      // Item 47 (30 Nov 2026 rulings): a whole hour reads "4 h", never "4 h 00 min".
      const expected =
        hours > 0
          ? remainder === 0
            ? `${hours} h`
            : `${hours} h ${String(remainder).padStart(2, "0")} min`
          : `${remainder} min`;
      expect(splitDuration(minutes), `${minutes} minutes must render unchanged`).toBe(expected);
    }
  });
});

describe("the clock knows what day it is, not only what time it is", () => {
  it("agrees with the minute-of-day clock about the time of day", () => {
    /*
     * The two-clocks hazard, pinned. `wallClockNow()` and `absoluteWallClockMinutes()` are separate
     * readings of the same real clock, and a screen showing a stamp from one beside figures from the
     * other would assert a moment it is not displaying. They must never disagree about the minute.
     *
     * Read three times to tolerate a minute boundary falling between two of them: if the first pair
     * disagrees, the boundary moved and the second pair settles it. Without that this flakes roughly
     * once in every few thousand runs, which is worse than not testing it - a test that fails rarely
     * and for no reason teaches people to re-run rather than to look.
     */
    const first = minuteOfDay(absoluteWallClockMinutes());
    const second = wallClockNow();
    if (first !== second) {
      expect(
        minuteOfDay(absoluteWallClockMinutes()),
        "the absolute clock and the minute-of-day clock disagree about the time of day",
      ).toBe(wallClockNow());
    } else {
      expect(first).toBe(second);
    }
  });

  it("carries the date, which is the whole reason it exists", () => {
    // Dividing by a day must give a day index that moves. A minute-of-day reading is always under
    // 1440, so this is exactly the assertion a regression to the old clock fails.
    expect(
      Math.floor(absoluteWallClockMinutes() / MINUTES_PER_DAY),
      "absoluteWallClockMinutes returned a value inside a single day, so it is not carrying a date - " +
        "which is the missing concept the midnight workaround existed to paper over",
    ).toBeGreaterThan(0);
  });

  it("anchors day 0 to Perth midnight of the Perth day the session opened (L7)", () => {
    // 14:37 AWST on 30 August 2026 is 06:37 UTC.
    const opened = new Date(Date.UTC(2026, 7, 30, 6, 37, 12, 500));
    const zero = demoDayZero(opened);
    expect(zero.toISOString()).toBe("2026-08-29T16:00:00.000Z");
    expect(perthCalendarDay(zero)).toEqual({ year: 2026, monthIndex: 7, day: 30, weekday: 0 });
    // 23:30 UTC is already 07:30 the next morning in Perth, so day 0 is that Perth day.
    expect(demoDayZero(new Date(Date.UTC(2026, 7, 30, 23, 30))).toISOString()).toBe("2026-08-30T16:00:00.000Z");
    expect(perthMidnight(2026, 7, 30).getTime()).toBe(zero.getTime());
  });

  it("turns an instant plus day zero back into a real moment", () => {
    const zero = perthMidnight(2026, 7, 30);
    const perth = (instant: number) => perthCalendarDay(calendarDateOf(instant, zero));
    expect(calendarDateOf(10 * 60 + 42, zero).toISOString()).toBe("2026-08-30T02:42:00.000Z");
    expect(perth(10 * 60 + 42).day, "same day").toBe(30);
    expect(perth(10 * 60 + 42 + MINUTES_PER_DAY).day, "the next day").toBe(31);
    expect(perth(10 * 60 + 42 - MINUTES_PER_DAY).day, "the day before").toBe(29);
  });

  it("prints the Perth day whatever the browser's time zone (L7)", () => {
    // The day zero a Sydney browser gets at 01:00 Monday 31 August AEST (15:00 UTC Sunday), which is
    // 23:00 Sunday in Perth: the demo day is Perth's Sunday, and its 01:00 is Sunday 01:00 AWST.
    const zero = demoDayZero(new Date(Date.UTC(2026, 7, 30, 15, 0)));
    expect(formatSheetMoment(60, zero)).toBe("Sun 30 Aug, 01:00");
    expect(formatSheetMoment(60 + MINUTES_PER_DAY, zero)).toBe("Mon 31 Aug, 01:00");
  });

  it("identifies saved output across a Perth year boundary without changing compact timestamps", () => {
    const zero = perthMidnight(2026, 11, 31);
    // RC 2.6 (F-113, D-190): the zone words are the caller's; left out, they are the local demo's.
    expect(formatSheetMoment(0, zero, { includeYearAndZone: true })).toBe("Thu 31 Dec 2026, 00:00 demo time");
    const signedIn = { includeYearAndZone: true, zone: "AWST" } as const;
    expect(formatSheetMoment(0, zero, signedIn)).toBe("Thu 31 Dec 2026, 00:00 AWST");
    expect(formatSheetMoment(MINUTES_PER_DAY, zero, signedIn)).toBe("Fri 1 Jan 2027, 00:00 AWST");
    expect(formatSheetMoment(-1, zero, signedIn)).toBe("Wed 30 Dec 2026, 23:59 AWST");
    expect(formatSheetMoment(0, zero)).toBe("Thu 31 Dec, 00:00");
  });

  it("keeps patient day labels in the session's Perth year across midnight", () => {
    const zero = perthMidnight(2026, 11, 31);
    expect(perthDayLabel(0, zero)).toBe("Thu 31 Dec");
    expect(perthDayLabel(MINUTES_PER_DAY - 1, zero)).toBe("Thu 31 Dec");
    expect(perthDayLabel(MINUTES_PER_DAY, zero)).toBe("1 Jan 2027");
    expect(perthDayLabel(-MINUTES_PER_DAY * 365, zero)).toBe("31 Dec 2025");
    expect(perthDayLabel(0, perthMidnight(2027, 0, 1))).toBe("Fri 1 Jan");
  });

  it("reuses calendar formatters across rows instead of constructing them for every label", () => {
    const formatter = vi.spyOn(Intl, "DateTimeFormat");
    try {
      const zero = perthMidnight(2026, 11, 31);
      const labels = Array.from({ length: 20 }, (_, day) => perthDayLabel(day * MINUTES_PER_DAY, zero));
      expect(labels[0]).toBe("Thu 31 Dec");
      expect(labels[1]).toBe("1 Jan 2027");
      expect(formatter.mock.calls.length).toBeLessThanOrEqual(2);
    } finally {
      formatter.mockRestore();
    }
  });

  it("reads a typed date and time as Perth wall time, and refuses one that is not real", () => {
    expect(perthDateTimeLocal("2026-08-30T14:30")?.toISOString()).toBe("2026-08-30T06:30:00.000Z");
    expect(perthDateTimeLocal("2026-02-31T10:00")).toBeUndefined();
    expect(perthDateTimeLocal("2026-08-30T24:00")).toBeUndefined();
    expect(perthDateTimeLocal("2026-08-30")).toBeUndefined();
  });

  it("says the day out loud whenever an instant is not today", () => {
    // The defect this exists to stop: a bare clock face SILENTLY ASSERTS today. A patient who
    // arrived three days ago reading as "2:00 pm" looks like this morning, and no test on the current
    // fixture can contradict it because nothing seeded is older than today.
    const now = 10 * 60 + 42;
    expect(formatInstantWithDay(9 * 60, now), "today needs no day said").toBe("9:00 am");
    expect(formatInstantWithDay(9 * 60 - MINUTES_PER_DAY, now)).toBe("9:00 am yesterday");
    expect(formatInstantWithDay(9 * 60 + MINUTES_PER_DAY, now)).toBe("9:00 am tomorrow");
    expect(formatInstantWithDay(9 * 60 - 3 * MINUTES_PER_DAY, now)).toBe("9:00 am, 3 days ago");
    expect(formatInstantWithDay(9 * 60 + 4 * MINUTES_PER_DAY, now)).toBe("9:00 am, in 4 days");
  });

  it("counts the day from the calendar day, not from the hours between", () => {
    // 23:50 today and 00:10 tomorrow are twenty minutes apart and are DIFFERENT DAYS. A rule based
    // on elapsed hours calls that "today" and is wrong on exactly the night shift this prototype is
    // about.
    const lateTonight = 23 * 60 + 50;
    const earlyTomorrow = MINUTES_PER_DAY + 10;
    expect(formatInstantWithDay(lateTonight, earlyTomorrow), "twenty minutes earlier, and yesterday").toBe(
      "11:50 pm yesterday",
    );
  });
});

it("does not initialise date-label formatters on routes that only import the clock", async () => {
  vi.resetModules();
  const formatter = vi.spyOn(Intl, "DateTimeFormat");
  try {
    const clock = await import("../src/components/ward-management/ward-clock");
    expect(formatter).not.toHaveBeenCalled();
    const zero = clock.perthMidnight(2026, 9, 29);
    expect(clock.perthDayLabel(0, zero)).toBe("Thu 29 Oct");
    expect(clock.perthDayLabel(1440, zero)).toBe("Fri 30 Oct");
    // One zone-offset reader (`zoneOffsetMs`, the app's one time zone setting) plus the two labels.
    expect(formatter).toHaveBeenCalledTimes(3);
  } finally {
    formatter.mockRestore();
  }
});

it("keeps Perth labels correct through leap day and mixed session years without new formatters", async () => {
  vi.resetModules();
  const clock = await import("../src/components/ward-management/ward-clock");
  const formatter = vi.spyOn(Intl, "DateTimeFormat");
  try {
    const zero = clock.perthMidnight(2028, 1, 28);
    const nextYear = clock.perthMidnight(2029, 0, 1);
    for (let iteration = 0; iteration < 20; iteration += 1) {
      expect(clock.perthDayLabel(1440, zero)).toBe("Tue 29 Feb");
      expect(clock.perthDayLabel(2880, zero)).toBe("Wed 1 Mar");
      expect(clock.perthDayLabel(-1440, nextYear)).toBe("31 Dec 2028");
      expect(clock.perthDayLabel(1440, nextYear)).toBe("Tue 2 Jan");
    }
    // One zone-offset reader (`zoneOffsetMs`, the app's one time zone setting) plus the two labels.
    expect(formatter).toHaveBeenCalledTimes(3);
  } finally {
    formatter.mockRestore();
  }
});

it("recovers if the year formatter's first construction fails", async () => {
  vi.resetModules();
  const clock = await import("../src/components/ward-management/ward-clock");
  const OriginalFormatter = Intl.DateTimeFormat;
  let constructions = 0;
  const formatter = vi.spyOn(Intl, "DateTimeFormat").mockImplementation(function (locales, options) {
    constructions += 1;
    // The first construction is the zone-offset reader (`zoneOffsetMs`); the third is the year formatter.
    if (constructions === 3) throw new Error("synthetic formatter startup failure");
    return new OriginalFormatter(locales, options);
  });
  try {
    const zero = clock.perthMidnight(2026, 11, 31);
    expect(() => clock.perthDayLabel(0, zero)).toThrow("synthetic formatter startup failure");
    expect(clock.perthDayLabel(0, zero)).toBe("Thu 31 Dec");
    expect(clock.perthDayLabel(1440, zero)).toBe("1 Jan 2027");
    expect(formatter).toHaveBeenCalledTimes(4);
  } finally {
    formatter.mockRestore();
  }
});

it("does not poison the cached formatters after an invalid instant", async () => {
  vi.resetModules();
  const clock = await import("../src/components/ward-management/ward-clock");
  const formatter = vi.spyOn(Intl, "DateTimeFormat");
  try {
    const zero = clock.perthMidnight(2026, 11, 31);
    expect(() => clock.perthDayLabel(Number.NaN, zero)).toThrow(RangeError);
    expect(clock.perthDayLabel(0, zero)).toBe("Thu 31 Dec");
    expect(clock.perthDayLabel(1440, zero)).toBe("1 Jan 2027");
    // One zone-offset reader (`zoneOffsetMs`, the app's one time zone setting) plus the two labels.
    expect(formatter).toHaveBeenCalledTimes(3);
  } finally {
    formatter.mockRestore();
  }
});
