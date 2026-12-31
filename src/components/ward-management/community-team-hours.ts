import { calendarDateOf, perthIsoDay, type Instant } from "@/components/ward-management/ward-clock";
import { WA_PUBLIC_HOLIDAYS } from "@/components/ward-management/wa-public-holidays";

/**
 * COMMUNITY TEAM OPENING HOURS (clinical sitting 26 Dec 2026, Q26): the reply clock counts only the
 * hours a community team is open. Nobody holds the teams' real hours, so none are written here: a
 * coordinator enters each team's hours in Settings, and until then that team's clock runs as before.
 * Ward clocks never use this. Teams are named from the fixed list (the reducer checks it, so this file stays light); everything else is a number, a
 * date or a yes or no, so no typed words are kept.
 */
export type OpenSpan = { readonly open: number; readonly close: number };
export type CommunityTeamHours = {
  /** Monday first. Minutes from midnight; `null` is a day the team is closed. */
  readonly week: readonly (OpenSpan | null)[];
  /** Whether the team closes on the listed WA public holidays. Always answered, never assumed. */
  readonly closedPublicHolidays: boolean;
  /** Other days the team is closed, "YYYY-MM-DD". */
  readonly closedDates: readonly string[];
};
export type CommunityTeamHoursByTeam = Readonly<Record<string, CommunityTeamHours>>;

export const WEEK_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
const DAY = 24 * 60;
const STEP = 15;
const MAX_CLOSED_DATES = 60;
/** How far ahead the next opening is looked for; past it the team reads only as closed. */
const LOOK_AHEAD_DAYS = 60;

function isSpan(value: unknown): boolean {
  if (value === null) return true;
  if (typeof value !== "object" || Array.isArray(value)) return false;
  const { open, close, ...rest } = value as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return false;
  return (
    [open, close].every((n) => Number.isInteger(n) && (n as number) % STEP === 0) &&
    (open as number) >= 0 &&
    (close as number) <= DAY &&
    (open as number) < (close as number)
  );
}

function isIsoDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isTeamHours(value: unknown): value is CommunityTeamHours {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const { week, closedPublicHolidays, closedDates, ...rest } = value as Record<string, unknown>;
  return (
    Object.keys(rest).length === 0 &&
    Array.isArray(week) &&
    week.length === 7 &&
    week.every(isSpan) &&
    // A team that never opens would never be late; that is an entry mistake.
    week.some((span) => span !== null) &&
    typeof closedPublicHolidays === "boolean" &&
    Array.isArray(closedDates) &&
    closedDates.length <= MAX_CLOSED_DATES &&
    closedDates.every(isIsoDay)
  );
}

export function isCommunityTeamHoursByTeam(value: unknown): value is CommunityTeamHoursByTeam {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  return Object.entries(value).every(([team, hours]) => team !== "" && isTeamHours(hours));
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * One team's entry never overwrites another's. `undefined` in the request leaves the saved hours as
 * they are (an older rules file, or Restore defaults). Returns "conflict" when the same team moved.
 */
export function mergeCommunityTeamHours(
  current: CommunityTeamHoursByTeam | undefined,
  requested: CommunityTeamHoursByTeam | undefined,
  base: CommunityTeamHoursByTeam | undefined,
): CommunityTeamHoursByTeam | undefined | "conflict" {
  if (requested === undefined) return current;
  const next: Record<string, CommunityTeamHours> = { ...current };
  for (const team of new Set([...Object.keys(requested), ...Object.keys(base ?? {})])) {
    const [was, wanted, now] = [base?.[team], requested[team], current?.[team]];
    if (same(was, wanted) || same(now, wanted)) continue;
    if (!same(now, was)) return "conflict";
    if (wanted) next[team] = wanted;
    else delete next[team];
  }
  return next;
}

const HOLIDAYS = new Set(WA_PUBLIC_HOLIDAYS.map((holiday) => holiday.date));

/** The opening span on the Perth day that starts `day` days after day zero. */
function spanOn(hours: CommunityTeamHours, day: number, dayZero: Date): OpenSpan | null {
  // Midday, so the day read never depends on a rounding at midnight.
  const midday = calendarDateOf(day * DAY + DAY / 2, dayZero);
  const iso = perthIsoDay(midday);
  if (hours.closedDates.includes(iso) || (hours.closedPublicHolidays && HOLIDAYS.has(iso))) return null;
  const weekday = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return hours.week[(weekday + 6) % 7] ?? null;
}

/** Minutes the team was open between the two moments. */
export function openMinutesBetween(hours: CommunityTeamHours, from: Instant, to: Instant, dayZero: Date): number {
  let minutes = 0;
  for (let day = Math.floor(from / DAY); day * DAY < to; day += 1) {
    const span = spanOn(hours, day, dayZero);
    if (!span) continue;
    minutes += Math.max(0, Math.min(to, day * DAY + span.close) - Math.max(from, day * DAY + span.open));
  }
  return minutes;
}

/** When the team next opens; `undefined` while it is open now, `null` when no opening is in sight. */
export function nextOpening(hours: CommunityTeamHours, now: Instant, dayZero: Date): Instant | null | undefined {
  const today = Math.floor(now / DAY);
  for (let day = today; day <= today + LOOK_AHEAD_DAYS; day += 1) {
    const span = spanOn(hours, day, dayZero);
    if (!span || now >= day * DAY + span.close) continue;
    const opens = day * DAY + span.open;
    if (now >= opens) return undefined;
    return opens;
  }
  return null;
}

/** The moment the team has been open for `limit` minutes since it was asked. */
export function openMinutesReachedAt(
  hours: CommunityTeamHours,
  from: Instant,
  limit: number,
  dayZero: Date,
): Instant | undefined {
  let left = limit;
  const first = Math.floor(from / DAY);
  for (let day = first; day <= first + LOOK_AHEAD_DAYS; day += 1) {
    const span = spanOn(hours, day, dayZero);
    if (!span) continue;
    const start = Math.max(from, day * DAY + span.open);
    const open = Math.max(0, day * DAY + span.close - start);
    if (open >= left) return start + left;
    left -= open;
  }
  return undefined;
}

function clockWords(minutes: number): string {
  const hour = Math.floor(minutes / 60) % 24;
  const past = minutes % 60;
  return `${hour % 12 || 12}${past ? `:${String(past).padStart(2, "0")}` : ""} ${hour < 12 ? "am" : "pm"}`;
}

/** "Team closed until 8 am", with the day when it is not today: "Team closed until Mon 28 Dec, 8 am". */
export function teamClosedLine(opensAt: Instant | null, now: Instant, dayZero: Date): string {
  if (opensAt === null) return "Team closed";
  const time = clockWords(((opensAt % DAY) + DAY) % DAY);
  const days = Math.floor(opensAt / DAY) - Math.floor(now / DAY);
  // The next morning reads plainly by its time alone.
  if (days === 0 || (days === 1 && opensAt - now < DAY / 2 + 4 * 60)) return `Team closed until ${time}`;
  const iso = perthIsoDay(calendarDateOf(Math.floor(opensAt / DAY) * DAY + DAY / 2, dayZero));
  const label = new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })
    .format(new Date(`${iso}T00:00:00Z`))
    .replace(",", "");
  return `Team closed until ${label}, ${time}`;
}
