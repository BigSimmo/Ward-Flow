// One age marker for a ready-bed count (R-BEDS-1, item 2): "Confirmed 12 min ago", worded once here
// so every surface that shows a ready-bed count says how old the ward's count is in the same words.
// It is only a label. It moves no figure and asks nothing of anyone (no shift-start prompt).
import { bedCountAgeWords, type Instant } from "@/components/ward-management/ward-clock";

/** "Confirmed 12 min ago", "Confirmed 2 h ago", "Confirmed just now". A future stamp reads as just now. */
export function bedCountMarker(confirmedAt: Instant, now: Instant): string {
  const age = Math.max(0, Math.floor(now - confirmedAt));
  return age < 1 ? "Confirmed just now" : `Confirmed ${bedCountAgeWords(age)} ago`;
}

/** The marker for a set of wards: the OLDEST count, since a total is only as fresh as its oldest part. */
export function oldestBedCountMarker(
  confirmedAts: readonly Instant[],
  now: Instant,
  /** Wards in the total with no confirmation stamp: the total is then not confirmed, whatever the rest say. */
  unstamped = 0,
): string | undefined {
  if (unstamped > 0) return "Not confirmed";
  if (confirmedAts.length === 0) return undefined;
  const oldest = Math.min(...confirmedAts);
  const text = bedCountMarker(oldest, now);
  return confirmedAts.length === 1 ? text : `Oldest count: ${text.toLowerCase()}`;
}
