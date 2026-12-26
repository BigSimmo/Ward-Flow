// src/components/ward-management/forecast/forecast-history.ts
//
// The forecast's track record (forecasting build, Josh, 23 Oct 2026, screen 8). Once a demo day,
// the first forecast view records tomorrow's range and today's gap. A later day's gap is then
// compared with the range forecast for it the day before. Nothing is scored by a model: a day is
// either inside the range or not, and the miss is a count of beds.
//
// 🔒 **COUNTS AND A DEMO DAY ONLY.** Kept in the browser's localStorage per scenario, reseed and demo
// day 0 (so `day` always counts from the day 0 it was taken under; time audit C3/G7), and shared by
// the desk once the server has migration 16 (proposal 013, forecast-shared-history.ts).
//
// R2-42-01 (26 Dec 2026): each bed type is scored on its own, then the misses are averaged, because
// the combined figure can turn one wrong bed into a miss of many, or hide several. The per-type
// readings are optional: an older entry, or one another browser took (the server keeps totals only),
// has none and is shown as not scored by bed type.
import type { BedKindId } from "@/components/ward-management/capacity/capacity-derivations";
import { dayOf, type Instant } from "@/components/ward-management/ward-clock";

export const FORECAST_HISTORY_STORAGE_KEY = "ward-flow-forecast-history";
const HISTORY_LIMIT = 60;

const KIND_IDS: readonly BedKindId[] = ["locked_adult", "open_adult", "older_adult", "youth"];

/** One bed type's gap when the entry was taken, and its likely gap for the next day. */
export type KindReading = { now: number; likely: number };
export type KindReadings = Record<BedKindId, KindReading>;

export type ForecastHistoryEntry = {
  day: number;
  at: Instant;
  /** The mismatch table's total gap when the entry was taken. */
  nowGap: number;
  tomorrow: { low: number; likely: number; high: number };
  /** Absent on entries saved before R2-42-01 and on ones only the server holds. */
  kinds?: KindReadings;
};

/** Adds today's entry unless today already has one. Oldest entries drop off past the limit. */
export function recordForecastHistory(
  history: readonly ForecastHistoryEntry[],
  entry: ForecastHistoryEntry,
): ForecastHistoryEntry[] {
  if (history.some((existing) => existing.day === entry.day)) return [...history];
  return [...history, entry].sort((a, b) => a.day - b.day).slice(-HISTORY_LIMIT);
}

export function historyEntry(
  now: Instant,
  nowGap: number,
  tomorrow: ForecastHistoryEntry["tomorrow"],
  kinds: readonly ({ id: BedKindId } & KindReading)[] = [],
): ForecastHistoryEntry {
  const byKind = Object.fromEntries(kinds.map(({ id, now: gap, likely }) => [id, { now: gap, likely }]));
  return {
    day: dayOf(now),
    at: now,
    nowGap,
    tomorrow: { low: tomorrow.low, likely: tomorrow.likely, high: tomorrow.high },
    ...(isKindReadings(byKind) ? { kinds: byKind } : {}),
  };
}

const wholeNumber = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value);

/** All four bed types, whole numbers only: a partial set is never averaged as if it were complete. */
function isKindReadings(value: unknown): value is KindReadings {
  if (typeof value !== "object" || value === null) return false;
  const readings = value as Partial<Record<BedKindId, Partial<KindReading> | null>>;
  return KIND_IDS.every((id) => wholeNumber(readings[id]?.now) && wholeNumber(readings[id]?.likely));
}

/**
 * The desk's shared entries with the bed type readings this browser kept for the very same reading
 * (same day, time and totals). A reading another browser took stays without them.
 */
export function withKindReadings(
  shared: readonly ForecastHistoryEntry[],
  local: readonly ForecastHistoryEntry[],
): ForecastHistoryEntry[] {
  return shared.map((entry) => {
    if (entry.kinds) return entry;
    const kinds = local.find(
      (own) =>
        own.day === entry.day &&
        own.at === entry.at &&
        own.nowGap === entry.nowGap &&
        own.tomorrow.low === entry.tomorrow.low &&
        own.tomorrow.likely === entry.tomorrow.likely &&
        own.tomorrow.high === entry.tomorrow.high,
    )?.kinds;
    return kinds ? { ...entry, kinds } : entry;
  });
}

export type TrackRecordDay = {
  day: number;
  /** When the forecast was taken (the day before) and when the day's gap was taken. */
  forecastAt: Instant;
  actualAt: Instant;
  forecast: ForecastHistoryEntry["tomorrow"];
  actual: number;
  inRange: boolean;
  /** Actual minus likely: negative when the day came in shorter than forecast. */
  miss: number;
  /** Beds missed per bed type on average, sizes only; null when either reading has no bed types. */
  typeMiss: number | null;
  /** The types' misses added with their signs: above 0 expected too many beds, below 0 too few. */
  typeLean: number | null;
};

/**
 * Which way the forecast usually misses: the days that expected too many beds, and too few, across
 * the four types together. "high" or "low" needs more than half of the scored days and at least
 * `LEAN_MIN_DAYS` of them; anything else is no clear lean, or too few days to say.
 */
export type ForecastLean = { kind: "high" | "low" | "none" | "too-few-days"; high: number; low: number };
export const LEAN_MIN_DAYS = 3;

export type TrackRecord = {
  days: TrackRecordDay[];
  inRange: number;
  /** Days scored by bed type. The rest are listed, but left out of the average and the lean. */
  scoredDays: number;
  averageMiss: number | null;
  lean: ForecastLean;
};

/** A day that differed from its expected figure, in total or for any bed type. */
export function dayDiffered(day: Pick<TrackRecordDay, "miss" | "typeMiss">): boolean {
  return day.miss !== 0 || (day.typeMiss ?? 0) > 0;
}

const oneDecimal = (value: number) => Math.round(value * 10) / 10;
const average = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Each recorded day whose previous day also has an entry. Empty until two days exist. */
export function forecastTrackRecord(history: readonly ForecastHistoryEntry[]): TrackRecord {
  const byDay = new Map(history.map((entry) => [entry.day, entry]));
  const days: TrackRecordDay[] = [];
  for (const entry of [...history].sort((a, b) => a.day - b.day)) {
    const before = byDay.get(entry.day - 1);
    if (!before) continue;
    const { low, likely, high } = before.tomorrow;
    const expectedKinds = before.kinds;
    const actualKinds = entry.kinds;
    const over =
      expectedKinds && actualKinds ? KIND_IDS.map((id) => expectedKinds[id].likely - actualKinds[id].now) : null;
    days.push({
      day: entry.day,
      forecastAt: before.at,
      actualAt: entry.at,
      forecast: before.tomorrow,
      actual: entry.nowGap,
      inRange: entry.nowGap >= low && entry.nowGap <= high,
      miss: entry.nowGap - likely,
      typeMiss: over && average(over.map(Math.abs)),
      typeLean: over && over.reduce((sum, value) => sum + value, 0),
    });
  }
  const scored = days.flatMap((day) => (day.typeMiss === null ? [] : [day.typeMiss]));
  const high = days.filter((day) => (day.typeLean ?? 0) > 0).length;
  const low = days.filter((day) => (day.typeLean ?? 0) < 0).length;
  const kind =
    scored.length < LEAN_MIN_DAYS
      ? "too-few-days"
      : high > scored.length / 2
        ? "high"
        : low > scored.length / 2
          ? "low"
          : "none";
  return {
    days,
    inRange: days.filter((day) => day.inRange).length,
    scoredDays: scored.length,
    averageMiss: scored.length ? oneDecimal(average(scored)) : null,
    lean: { kind, high, low },
  };
}

export function parseForecastHistory(raw: string | null): ForecastHistoryEntry[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    const whole = wholeNumber;
    const entries = value.filter(
      (entry): entry is ForecastHistoryEntry =>
        typeof entry === "object" &&
        entry !== null &&
        whole(entry.day) &&
        whole(entry.at) &&
        whole(entry.nowGap) &&
        typeof entry.tomorrow === "object" &&
        entry.tomorrow !== null &&
        whole(entry.tomorrow.low) &&
        whole(entry.tomorrow.likely) &&
        whole(entry.tomorrow.high),
    );
    // An entry with no bed types, or unreadable ones, still loads; it is only not scored by type.
    return entries.map((entry) => {
      if (entry.kinds === undefined || isKindReadings(entry.kinds)) return entry;
      const { kinds: _unreadable, ...rest } = entry;
      void _unreadable;
      return rest;
    });
  } catch {
    return [];
  }
}

/** Hourly counts of ED referrals opened, from `movements.openedAt`, over the demo days on record. */
export function referralsByHour(openedAt: readonly Instant[]): number[] {
  const hours = Array<number>(24).fill(0);
  for (const at of openedAt) {
    const minute = ((at % 1440) + 1440) % 1440;
    hours[Math.floor(minute / 60)]! += 1;
  }
  return hours;
}
