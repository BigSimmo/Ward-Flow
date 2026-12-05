import { MINUTES_PER_DAY, type Instant } from "@/components/ward-management/ward-clock";

/** The two stamps the strip reads from an admission. Both are real recorded times, never guessed. */
export type SinceYesterdayAdmission = { arrivedAt: Instant | null; leftAt: Instant | null };

export type SinceYesterday = { arrived: number; left: number };

/**
 * C14-3 (D-339 smalls): what changed on the wards in the last 24 hours, as two counts for the top
 * of the bed meeting. Arrivals and departures only, from the recorded times; a time in the future
 * or missing is not counted.
 */
export function sinceYesterday(admissions: readonly SinceYesterdayAdmission[], now: Instant): SinceYesterday {
  const since = now - MINUTES_PER_DAY;
  const within = (at: Instant | null) => at !== null && Number.isFinite(at) && at > since && at <= now;
  return {
    arrived: admissions.filter((a) => within(a.arrivedAt)).length,
    left: admissions.filter((a) => within(a.leftAt)).length,
  };
}

/** "Since yesterday: 4 arrived, 3 left", or "Since yesterday: no arrivals or discharges recorded". */
export function sinceYesterdayText({ arrived, left }: SinceYesterday): string {
  if (arrived === 0 && left === 0) return "Last 24 hours: no arrivals or discharges recorded";
  return `Last 24 hours: ${arrived} ${arrived === 1 ? "arrival" : "arrivals"}, ${left} ${left === 1 ? "discharge" : "discharges"}`;
}
