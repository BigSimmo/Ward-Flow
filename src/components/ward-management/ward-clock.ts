import { DUE_SOON_MINUTES, DUE_SOON_URGENT_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import { WARD_TIME_ZONE, zoneOffsetMs } from "@/lib/ward-time-zone";
/**
 * Minutes elapsed since midnight on the synthetic operating day.
 *
 * The whole model stores durations rather than fixed times so the board can tick. This is
 * the ONLY module permitted to read the wall clock: everything else receives `now` as a
 * parameter, which is what keeps tests and screenshots deterministic.
 */
/**
 * A point on the demo's timeline, in minutes, counted from midnight at the start of the day the
 * demonstration opened.
 *
 * IT IS NOT A TIME OF DAY, and reading it as one is the defect this comment exists to stop. Day 0 is
 * the opening day, so 642 is 10:42 that morning; 2082 is 10:42 the NEXT morning; and -798 is 10:42
 * the morning BEFORE. `ward-admissions-seed.ts` has always relied on this - `arrivedAt` for someone
 * admitted four days ago is `ANCHOR - 4 * MINUTES_PER_DAY`, a large negative number - and
 * `daysInBed` divides the difference by `MINUTES_PER_DAY` to count days.
 *
 * The value therefore has TWO parts, and code that needs one must not read the other: `dayOf` for
 * which day, `minuteOfDay` for the clock face. Differences between two instants are plain
 * subtraction and are correct across any number of days.
 */
export type Instant = number;

export type ClockState = "breached" | "critical" | "due" | "clear";

/** Minutes in a day. `wallClockNow()` wraps to 0 at 24:00, so anything that measures elapsed
 * time across two of its readings has to know this to unwrap the rollover. */
export const MINUTES_PER_DAY = 24 * 60;

/**
 * How far the app's time zone (`WARD_TIME_ZONE`, Perth by default) is ahead of UTC at a real moment, in
 * milliseconds: 8 hours for AWST. Read from the zone's own rules rather than typed as a fixed figure,
 * so changing the one setting moves every clock, and a zone with daylight saving is right on each date
 * (Josh, 14 Nov 2026).
 */
export function wardZoneOffsetMs(at: number): number {
  return zoneOffsetMs(WARD_TIME_ZONE, at);
}

/** "+08:00": the app zone's offset from UTC at a real moment, written as an ISO date-time ends. */
export function wardZoneOffsetText(at: number): string {
  const minutes = Math.round(wardZoneOffsetMs(at) / 60_000);
  const size = Math.abs(minutes);
  return `${minutes < 0 ? "-" : "+"}${String(Math.floor(size / 60)).padStart(2, "0")}:${String(size % 60).padStart(2, "0")}`;
}

/**
 * A typed `datetime-local` value ("2026-10-12T14:30") with the app zone's offset on that date added, so
 * it names one real moment ("2026-10-12T14:30+08:00" in Perth). A value that is not a real wall time
 * takes today's offset, as the fixed "+08:00" it replaces did.
 */
export function wardZonedLocalIso(value: string): string {
  return `${value}${wardZoneOffsetText(perthDateTimeLocal(value)?.getTime() ?? Date.now())}`;
}

/** The real moment a wall time in the app's zone names (`minutes` past that day's midnight there). */
function zoneWallTime(year: number, monthIndex: number, day: number, minutes: number): Date {
  const asUtc = Date.UTC(year, monthIndex, day, 0, minutes);
  // Twice: the first guess can sit across a daylight-saving change from the answer.
  const guess = asUtc - wardZoneOffsetMs(asUtc);
  return new Date(asUtc - wardZoneOffsetMs(guess));
}

/** The Perth (AWST) clock face now, 0-1439, whatever the device's time zone. */
export function wallClockNow(): Instant {
  return minuteOfDay(absoluteWallClockMinutes());
}

/**
 * NO LONGER USED BY THE PROVIDER, and kept rather than removed on purpose.
 *
 * The provider now reads `absoluteWallClockMinutes()`, so elapsed time is a plain subtraction and the
 * midnight rollover this unwraps cannot arise there. What is left is still a correct utility for the
 * genuine minute-of-day case, and its tests pin the boundary behaviour that took a real defect to
 * find. Removing an exported symbol in this repository goes through `check:dead-code-candidate`
 * rather than through a judgement that nothing imports it - "nothing imports it" is necessary and
 * nowhere near sufficient here, and four survivors of one cleanup sweep had zero importers and were
 * all alive. Flagged for that gate rather than quietly taken out in a commit about clocks.
 */
/**
 * Minutes elapsed between two `wallClockNow()` readings — a mount instant and a later
 * reading, both already resolved by the caller. `wallClockNow()` wraps to 0 at 24:00: a
 * session mounted late in the day and read again after midnight sees `current < mountedAt`
 * even though real time moved forward, so a plain subtraction goes negative and, clamped at
 * zero, makes the clock look frozen. A negative difference here can only mean the day rolled
 * over exactly once, so add one day's worth of minutes back in. This function never reads the
 * wall clock itself — both instants are supplied by the caller.
 */
export function elapsedMinutesSinceMount(mountedAt: Instant, current: Instant): number {
  const raw = current - mountedAt;
  return raw < 0 ? raw + MINUTES_PER_DAY : raw;
}

/**
 * Minutes since the Unix epoch, counted in PERTH (AWST, UTC+8) wall-clock terms.
 *
 * `wallClockNow()` returns a minute of the day and throws the date away, which is why
 * `elapsedMinutesSinceMount` has to guess at midnight: two readings of a 0-1439 counter cannot say
 * how many days apart they are, so a negative difference is ASSUMED to mean exactly one rollover.
 * That assumption holds only because the provider re-reads every thirty seconds, and it is a patch
 * over a missing concept rather than a solution.
 *
 * This carries the date, so the difference between two readings is simply their difference, over any
 * span. Dividing by `MINUTES_PER_DAY` gives the Perth day, which is what makes "which day is this
 * instant on" answerable at all.
 *
 * Perth rather than UTC deliberately: a ward's day starts at local midnight, and a demonstration in
 * Perth that rolled its day over at 08:00 because the epoch is UTC would be wrong in the one way
 * nobody would think to check. Perth rather than the device's zone too (F-22, 19 Oct 2026): every
 * printed date and day 0 (`demoDayZero`) are already Perth, so a clock read in a Sydney or UTC
 * browser put the board's "now" hours away from the dates beside it. The zone is the one setting
 * `WARD_TIME_ZONE`, its offset read from the zone's own rules (`wardZoneOffsetMs`).
 */
export function absoluteWallClockMinutes(): number {
  const now = Date.now();
  return Math.floor((now + wardZoneOffsetMs(now)) / 60_000);
}

/**
 * The calendar date that the demo's day 0 falls on - Perth midnight of the Perth day a session opened.
 *
 * An `Instant` counts minutes from this moment, so it and this date together are a real point in
 * time. Held by the provider rather than derived per call: two components computing it separately
 * would disagree across midnight, which is the two-clocks-on-one-card failure a layer down.
 *
 * L7 (site review, 12 Oct 2026): Perth midnight, not the browser's. Every printed date is formatted
 * in Australia/Perth and every clock face is read as AWST, so a day 0 at the browser's own midnight
 * printed the wrong day outside Perth (a 01:00 Monday event read as Sunday under a Sydney clock).
 */
export function demoDayZero(openedAt: Date): Date {
  const { year, monthIndex, day } = perthCalendarDay(openedAt);
  return perthMidnight(year, monthIndex, day);
}

/**
 * Perth midnight at the start of a Perth calendar day (`monthIndex` 0-11), as a real moment. "Perth"
 * in these names means the app's zone, `WARD_TIME_ZONE`, which is Perth unless that setting changes.
 */
export function perthMidnight(year: number, monthIndex: number, day: number): Date {
  return zoneWallTime(year, monthIndex, day, 0);
}

/** The Perth calendar day (and weekday, 0 Sunday) a real moment falls on, whatever the browser's zone. */
export function perthCalendarDay(date: Date): { year: number; monthIndex: number; day: number; weekday: number } {
  const shifted = new Date(date.getTime() + wardZoneOffsetMs(date.getTime()));
  return {
    year: shifted.getUTCFullYear(),
    monthIndex: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),
  };
}

/** The Perth calendar day a moment falls on, written "YYYY-MM-DD" as a date input reads it. */
export function perthIsoDay(moment: Date): string {
  const perth = perthCalendarDay(moment);
  return `${perth.year}-${String(perth.monthIndex + 1).padStart(2, "0")}-${String(perth.day).padStart(2, "0")}`;
}

/**
 * A `datetime-local` value ("2026-10-12T14:30") read as Perth wall time, or undefined when it is not
 * a well-formed, real date and time. `new Date(value)` reads it in the browser's zone instead (L7).
 */
export function perthDateTimeLocal(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return undefined;
  const [year, month, day, hours, minutes] = match.slice(1).map(Number) as [number, number, number, number, number];
  if (hours > 23 || minutes > 59) return undefined;
  const midnight = perthMidnight(year, month - 1, day);
  const read = perthCalendarDay(midnight);
  if (read.year !== year || read.monthIndex !== month - 1 || read.day !== day) return undefined;
  return zoneWallTime(year, month - 1, day, hours * 60 + minutes);
}

/** The real calendar moment an instant refers to, given the day 0 the session opened on. */
export function calendarDateOf(instant: Instant, dayZero: Date): Date {
  return new Date(dayZero.getTime() + instant * 60_000);
}

/**
 * A real moment's Perth calendar day as text, with no comma after the weekday: "Wed 4 Nov", not the
 * "Wed, 4 Nov" that `en-AU` gives for a short weekday (phone audit, 1 Nov 2026; CL-4, 5 Nov 2026).
 * Any comma later in the text, such as the one before a time, is kept.
 */
export function perthDateText(moment: Date, options: Intl.DateTimeFormatOptions): string {
  const parts = new Intl.DateTimeFormat("en-AU", { ...options, timeZone: WARD_TIME_ZONE }).formatToParts(moment);
  return parts
    .map((part, index) => (part.type === "literal" && parts[index - 1]?.type === "weekday" ? " " : part.value))
    .join("");
}

/** An instant's Perth calendar day as text, e.g. `{ weekday: "short", day: "numeric", month: "short" }`. */
export function perthDateLabel(instant: Instant, dayZero: Date, options: Intl.DateTimeFormatOptions): string {
  return perthDateText(calendarDateOf(instant, dayZero), options);
}

/**
 * A real moment's clock face on the Perth (AWST) clock, whatever the device's zone, am/pm on screen
 * ("2:05 pm"). For a time something was recorded at, so it reads on the same clock as the board
 * (CL-2, 5 Nov 2026).
 */
export function perthClockTime(moment: Date): string {
  return formatInstant(perthMinute(moment));
}

/** `perthClockTime` on the 24-hour face ("14:05"), for text that is parsed or printed. */
export function perthClock24(moment: Date): string {
  return formatClock24(perthMinute(moment));
}

function perthMinute(moment: Date): number {
  return Math.floor((moment.getTime() + wardZoneOffsetMs(moment.getTime())) / 60_000);
}

/** "Thu 10:42": a recorded moment's Perth weekday and clock face, for a list of recent answers. */
export function perthWeekdayTime(moment: Date): string {
  return `${perthDateText(moment, { weekday: "short" })} ${perthClockTime(moment)}`;
}

// Reuse fixed formats without making routes that only import clock arithmetic pay for Intl setup.
let perthDayParts: Intl.DateTimeFormat | undefined;
let perthYear: Intl.DateTimeFormat | undefined;

/**
 * The one way a calendar day is written: "Thu 29 Oct" in the demo's own year, "17 Aug 2026" in any
 * other year. No commas (phone audit, 1 Nov 2026). Perth calendar, from the clock's day zero.
 */
export function perthDayLabel(instant: Instant, dayZero: Date): string {
  perthDayParts ??= new Intl.DateTimeFormat("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: WARD_TIME_ZONE,
  });
  perthYear ??= new Intl.DateTimeFormat("en-AU", { year: "numeric", timeZone: WARD_TIME_ZONE });
  const { weekday, day, month, year } = Object.fromEntries(
    perthDayParts.formatToParts(calendarDateOf(instant, dayZero)).map((part) => [part.type, part.value]),
  );
  return year === perthYear.format(dayZero) ? `${weekday} ${day} ${month}` : `${day} ${month} ${year}`;
}

/**
 * An instant, with its day said out loud whenever it is not today.
 *
 * `formatInstant` renders a bare clock face, which silently ASSERTS today - a patient who arrived
 * three days ago reads as "14:00" and looks like this morning. That is the defect: not the wrapping
 * itself, but a display making a claim about the day without checking it. Anything that may fall on
 * another day uses this.
 *
 * Relative wording rather than a date because the reader is oriented to now rather than to a
 * calendar. A date belongs only where somebody would say one aloud.
 */
/**
 * A moment written out in full — weekday, date and clock face — for something that will be PRINTED.
 *
 * `formatInstant` gives a bare clock face and `formatInstantWithDay` gives one relative to now
 * ("yesterday", "in 2 days"). Both are right on screen and both are wrong on paper: a sheet
 * outlives the day it was taken on, and "14:32" or "14:32 yesterday" on a printed handover cannot
 * say which day it means once it has been carried out of the room.
 *
 * Takes `dayZero` because an `Instant` is an offset, not a moment — see `calendarDateOf`.
 */
export function formatSheetMoment(
  instant: Instant,
  dayZero: Date,
  options: { includeYearAndZone?: boolean; zone?: ClockZoneLabel; amPm?: boolean } = {},
): string {
  // No comma after the weekday, the one rule for every written day (Josh, 5 Nov 2026, CL-4).
  const day = perthDateText(calendarDateOf(instant, dayZero), {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(options.includeYearAndZone ? { year: "numeric" as const } : {}),
  });
  // WORDS-11: on-screen moments read am/pm ("Mon 14 Dec, 9:30 am"); printed and copied sheets keep 24-hour.
  return `${day}, ${options.amPm ? formatInstant(instant) : formatClock24(instant)}${options.includeYearAndZone ? ` ${options.zone ?? clockZoneLabel(false)}` : ""}`;
}

/** A calendar date with the board's 12-hour clock, for dated history on screen. */
export function formatDatedMoment(instant: Instant, dayZero: Date): string {
  const day = perthDateLabel(instant, dayZero, { weekday: "short", day: "numeric", month: "short" });
  return `${day}, ${formatInstant(instant)}`;
}

/**
 * RC 2.6 (F-113, D-190, 13 Nov 2026): the words written after a clock face to say which clock it is.
 *
 * The signed-in workspace runs on the real Perth clock, so its times are "AWST". The local demo
 * runs on a scripted board clock (it opens at 10:42 and can be stepped), so calling its times AWST
 * claimed a real time zone for a time nobody's watch shows; there they read "demo time". Every
 * zone label is this one call, never a typed "AWST", so the two can never disagree. Screens read it
 * with `useClockZoneLabel()`; calculations take it as a parameter (the React Compiler rule above).
 */
export type ClockZoneLabel = "AWST" | "demo time";

export function clockZoneLabel(signedIn: boolean): ClockZoneLabel {
  return signedIn ? "AWST" : "demo time";
}

export function formatInstantWithDay(instant: Instant, now: Instant): string {
  return withDayWords(formatInstant(instant), instant, now);
}

/**
 * Glue every clock time's am/pm to its digits with a no-break space, so "10:11 am" never splits
 * across lines in a narrow cell (review fix, 18 Dec 2026).
 */
export function keepTimesWhole(text: string): string {
  return text.replace(/(\d) (am|pm)\b/gu, "$1\u00a0$2");
}

/** `formatInstantWithDay` on the 24-hour face, for a legal form time shown as entered. */
export function formatClock24WithDay(instant: Instant, now: Instant): string {
  return withDayWords(formatClock24(instant), instant, now);
}

function withDayWords(clockFace: string, instant: Instant, now: Instant): string {
  const dayDifference = dayOf(instant) - dayOf(now);
  if (dayDifference === 0) return clockFace;
  if (dayDifference === -1) return `${clockFace} yesterday`;
  if (dayDifference === 1) return `${clockFace} tomorrow`;
  if (dayDifference < -1) return `${clockFace}, ${Math.abs(dayDifference)} days ago`;
  return `${clockFace}, in ${dayDifference} days`;
}

export function minutesUntil(due: Instant, now: Instant) {
  return due - now;
}

/**
 * The two warnings before a recorded legal due time, in minutes. Josh's defaults (1 hour and 3
 * hours), changeable in Settings (26 Sept 2026, "All yes", question 3).
 *
 * Passed in, never read from a module-wide value (Josh's card, 15 Oct 2026, "Pass values in"):
 * the React Compiler caches a calculation on the inputs it can see, so a warning time it cannot
 * see would leave a screen on the old warnings after a Settings change. Screens read them with
 * `useDueSoonThresholds()`; calculations take them as a parameter.
 */
export type DueSoonThresholds = { readonly urgentMinutes: number; readonly soonMinutes: number };

export const DEFAULT_DUE_SOON_THRESHOLDS: DueSoonThresholds = Object.freeze({
  urgentMinutes: DUE_SOON_URGENT_MINUTES,
  soonMinutes: DUE_SOON_MINUTES,
});

let lastThresholds: DueSoonThresholds = DEFAULT_DUE_SOON_THRESHOLDS;

/**
 * The warnings a configuration sets. A configuration saved before these keys existed has neither,
 * so the defaults stand in. The same two numbers give back the same object, so a screen that
 * passes the result on does not look changed to anything that compares it.
 */
export function dueSoonThresholdsOf(
  configuration: { readonly dueSoonUrgentMinutes?: number; readonly dueSoonMinutes?: number } | null | undefined,
): DueSoonThresholds {
  const urgentMinutes = configuration?.dueSoonUrgentMinutes ?? DUE_SOON_URGENT_MINUTES;
  const soonMinutes = configuration?.dueSoonMinutes ?? DUE_SOON_MINUTES;
  if (lastThresholds.urgentMinutes !== urgentMinutes || lastThresholds.soonMinutes !== soonMinutes) {
    lastThresholds = Object.freeze({ urgentMinutes, soonMinutes });
  }
  return lastThresholds;
}

/**
 * THE ONE "HAS THIS TIME PASSED?" RULE (audit L2, D-210 (Josh, 14 Nov 2026)). A time has passed once
 * the board clock is strictly after its minute: at the due minute itself it is still due, and from
 * the next minute it is passed. A legal breach, a pull's time limit, a Pull now answer time, a
 * decision target, a planned time, a closed bed's review and an observation review all read this,
 * so no two screens disagree about the same minute. A time that is not a real number never passes.
 */
export function isTimePassed(due: Instant | null | undefined, now: Instant): boolean {
  return typeof due === "number" && Number.isFinite(due) && Number.isFinite(now) && now > due;
}

/**
 * `clockState(due, now, thresholds) === "breached"` without the warnings, which never decide a breach:
 * past the recorded due time, and a due time that is a real number.
 */
export function isClockBreached(due: Instant, now: Instant): boolean {
  return isTimePassed(due, now);
}

export function clockState(due: Instant, now: Instant, thresholds: DueSoonThresholds): ClockState {
  const remaining = minutesUntil(due, now);
  if (!Number.isFinite(remaining)) return "due";
  if (isTimePassed(due, now)) return "breached";
  // The 1-hour and 3-hour warnings are Josh's defaults, not legal limits (26 Sept 2026 card).
  // Inclusive at each threshold (audit A3-4, 13 Oct 2026): exactly 60m left is act now on every
  // page, matching the Delays board's `dueTone`/`isDueSoon`, so Forms and Delays never disagree.
  if (remaining <= thresholds.urgentMinutes) return "critical";
  if (remaining <= thresholds.soonMinutes) return "due";
  return "clear";
}

/** Which day of the demo an instant falls on. 0 is the opening day, -1 the day before, 1 the next. */
export function dayOf(instant: Instant): number {
  return Math.floor(instant / MINUTES_PER_DAY);
}

/** Where the working day starts, in minutes after midnight (D-338 item 3). */
const WORKING_DAY_STARTS_MINUTE = 7 * 60;

/**
 * The night-shift working day an instant falls in: 07:00 to 07:00, numbered by the calendar day it
 * starts on (D-338 item 3). Lists a night shift hands over (review, closed journeys, left today)
 * use this so they do not empty at midnight. Statistics stay on calendar days (`dayOf`).
 */
export function workingDayOf(instant: Instant): number {
  return Math.floor((instant - WORKING_DAY_STARTS_MINUTE) / MINUTES_PER_DAY);
}

/** The clock face of an instant, 0-1439, with the day discarded. */
export function minuteOfDay(instant: Instant): number {
  return ((instant % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

/** Whole days from one instant to another, floored - the same count `daysInBed` produces. */
export function daysBetween(from: Instant, to: Instant): number {
  return Math.floor((to - from) / MINUTES_PER_DAY);
}

/**
 * A length of time, in the units a person would actually say it in.
 *
 * Under an hour: minutes. Under a day: hours and minutes. A day or more: DAYS and hours, because
 * beyond that scale minutes are noise nobody reads.
 *
 * The last part is a fix rather than a preference. This function used to return hours however large
 * the number got, and the out-of-area screen rendered seeded stays of one to two hundred days as
 * everything from `25h 30m` to `5041h 30m` - every figure correct, every figure unreadable, and the
 * whole suite green, because no assertion was ever about the format. That screen was repaired on its
 * own by switching to a day count; every other screen kept calling this and kept the defect. Fixing
 * it here is what makes a wait longer than a day readable everywhere at once.
 */
export function splitDuration(rawMinutes: number): string {
  // Round first: an average (a total divided by a count) is rarely whole, and `% 60` passes the
  // fraction straight through ("4h 57.88659793814435m"). Rounding before the split also means a
  // value like 59.6 becomes "1 h", never "60 min".
  const totalMinutes = Math.round(rawMinutes);
  // RC 2.5 (F-35, 13 Nov 2026): the sign is handled here, once. A negative length used to run
  // through the floor and modulo below and print minus 90 minutes as "-30m".
  if (totalMinutes < 0) return `-${splitDuration(-totalMinutes)}`;
  if (totalMinutes >= MINUTES_PER_DAY) {
    const days = Math.floor(totalMinutes / MINUTES_PER_DAY);
    const hours = Math.floor((totalMinutes % MINUTES_PER_DAY) / 60);
    return hours > 0 ? `${days} d ${hours} h` : `${days} d`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  // Item 47 (30 Nov 2026 rulings): a whole hour is "8 h", never "8 h 00 min", as the kit's `dur` says.
  if (hours > 0 && minutes === 0) return `${hours} h`;
  return hours > 0 ? `${hours} h ${String(minutes).padStart(2, "0")} min` : `${minutes} min`;
}

/**
 * A bed count's age: "75 min" under two hours, whole hours ("2 h") under two days, then whole days
 * ("18 days"), so no raw minutes reach a desk (H8, D-210, R-BEDS-14).
 */
export function bedCountAgeWords(minutes: number): string {
  if (minutes >= 2 * MINUTES_PER_DAY) return `${Math.floor(minutes / MINUTES_PER_DAY)} days`;
  return minutes < 120 ? `${minutes} min` : `${Math.floor(minutes / 60)} h`;
}

export function formatRemaining(minutes: number) {
  if (minutes < 0) return `${splitDuration(Math.abs(minutes))} overdue`;
  return `${splitDuration(minutes)} left`;
}

/**
 * Formats a duration that has already elapsed (e.g. time since a movement opened).
 * `formatRemaining` is a countdown formatter — "left"/"overdue" against a future deadline —
 * and must not be reused for elapsed time, which has no deadline to be overdue against.
 */
export function formatElapsed(minutes: number) {
  if (minutes < 0) return FUTURE_START_TEXT;
  return `${splitDuration(minutes)} waiting`;
}

/** RC 2.5 (F-35): the one future-start wording, kept in the wf kit so `dur` and `Timer` share it. */
/**
 * RC 2.5 (F-35, 13 Nov 2026): what a time since a start reads when the start is still in the
 * future, a mistyped arrival for example. It used to be clamped and read "0m", which looks like a
 * new arrival. The words are about the record, not the person. The kit keeps the same words
 * (`wf/format.ts`), since neither side may import the other (ward-flow-seam); a test holds the two
 * copies equal (ward-fix-AI-time-words).
 */
export const FUTURE_START_TEXT = "Start time is in the future";

/** Time since `start`, in `splitDuration`'s units, or `FUTURE_START_TEXT` when `start` is after `now`. */
export function formatSince(start: Instant, now: Instant): string {
  return start > now ? FUTURE_START_TEXT : splitDuration(now - start);
}

/**
 * The 24-hour clock face, "14:05": for print, legal form times as entered and time-field text.
 * On screen use `formatInstant` (am/pm).
 *
 * A synthetic movement can be authored with a negative instant (e.g. `openedAt` computed
 * before the day began) — this must still render as a valid wall-clock time rather than
 * `-1:-14`, so wrap into the 0–1439 range before splitting into hours and minutes.
 */
export function formatClock24(instant: Instant): string {
  const wrapped = ((instant % 1440) + 1440) % 1440;
  const hours = Math.floor(wrapped / 60);
  const minutes = wrapped % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/**
 * ON SCREEN, A CLOCK TIME READS AM/PM (item 13, D-215 item 3, D-223 item 4; Josh 14 Nov 2026):
 * "2:05 pm", "12:00 am", "12:00 pm". Lower case, a space before am/pm, no leading zero.
 *
 * The 24-hour face (`formatClock24`) stays where a 24-hour time is the record: printed sheets
 * (`formatSheetMoment`), a legal form time on a printed or exported sheet (D-254: on screen it
 * reads am/pm, "Ends 3:42 pm"), and text a time field reads back ("09:30", `minuteOfDayFromClockText`).
 */
export function formatInstant(instant: Instant): string {
  const wrapped = ((instant % 1440) + 1440) % 1440;
  const hours24 = Math.floor(wrapped / 60);
  const minutes = wrapped % 60;
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(minutes).padStart(2, "0")} ${hours24 < 12 ? "am" : "pm"}`;
}

/**
 * A typed clock time, 24-hour or am/pm, as minutes since midnight (0 to 1439), or `undefined`.
 *
 * Takes "09:30" and "9:30", and four digits ("0930") too, because the iPhone number pad has no
 * ":" key. Digits only must be four: "143" could be 01:43 or a dropped digit from 14:30, so it is
 * refused like "14:3", "14", "24:00" and "9h30". A half-typed time never becomes a time nobody typed.
 */
export function minuteOfDayFromClockText(text: string): number | undefined {
  // Page scores 16 Nov 2026: screens show am/pm (D-219 item 6), so a box also reads "11:59 pm",
  // "11:59pm", "9 am" or "9.30 a.m.". Hours 1 to 12 with am or pm; 12 am is midnight.
  const meridiem = /^(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?\s*m\.?$/i.exec(text.trim());
  if (meridiem) {
    const hour = Number(meridiem[1]);
    const minute = Number(meridiem[2] ?? "0");
    if (hour < 1 || hour > 12 || minute > 59) return undefined;
    const pm = meridiem[3]?.toLowerCase() === "p";
    return ((hour % 12) + (pm ? 12 : 0)) * 60 + minute;
  }
  const match = /^(?:(\d{1,2}):(\d{2})|(\d{2})(\d{2}))$/.exec(text.trim());
  if (!match) return undefined;
  const hours = Number(match[1] ?? match[3]);
  const minutes = Number(match[2] ?? match[4]);
  if (hours > 23 || minutes > 59) return undefined;
  return hours * 60 + minutes;
}

/**
 * A typed `HH:MM` (or "0930") as the latest such time at or before `now`, so "23:50" typed just
 * after midnight means last night. `undefined` when the time cannot be read.
 */
export function pastInstantFromClockText(text: string, now: Instant): Instant | undefined {
  const minute = minuteOfDayFromClockText(text);
  if (minute === undefined) return undefined;
  const today = Math.floor(now / MINUTES_PER_DAY) * MINUTES_PER_DAY + minute;
  return today > now ? today - MINUTES_PER_DAY : today;
}
