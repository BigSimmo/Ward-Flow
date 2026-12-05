import type { Instant } from "@/components/ward-management/ward-clock";
import type { BedRelease } from "@/components/ward-management/ward-model";
import { medianOf } from "@/components/ward-management/ward-statistics";

/**
 * 42a (Josh approved 4 Dec 2026): bed turnaround, from the patient leaving to the bed being marked
 * ready. Read only from the two recorded times (`confirmedAt` is the departure time on a discharged
 * release, `readyAt` the ready mark). A bed with no ready mark yet is not counted, and a ready mark
 * before the departure is ignored as incoherent. Informational: no target, nothing is gated.
 */
export type BedTurnaround = {
  /** Beds marked ready in the window. */
  count: number;
  /** Median minutes from leaving to ready; null when none. */
  typicalMinutes: number | null;
  /** The longest single turnaround in minutes; null when none. */
  longestMinutes: number | null;
};

export function bedTurnaround(
  bedReleases: readonly BedRelease[],
  unitIds: ReadonlySet<string>,
  start: Instant,
  end: Instant,
): BedTurnaround {
  const minutes: number[] = [];
  for (const release of bedReleases) {
    if (release.state !== "discharged" || !unitIds.has(release.unitId)) continue;
    const readyAt = release.readyAt;
    if (readyAt === undefined || !Number.isFinite(readyAt) || readyAt < start || readyAt >= end) continue;
    const gap = readyAt - release.confirmedAt;
    if (Number.isFinite(gap) && gap >= 0) minutes.push(gap);
  }
  return {
    count: minutes.length,
    typicalMinutes: medianOf(minutes),
    longestMinutes: minutes.length === 0 ? null : Math.max(...minutes),
  };
}
