import type { Instant } from "@/components/ward-management/ward-clock";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import type { CapacityFigure } from "@/components/ward-management/ward-model-vocabulary";

/**
 * Reading a recorded outage: which one stands and whether a ward has confirmed its beds since. Apart
 * from `ward-outage-catch-up.ts` (recording one, and the catch-up prompt) because every page reads
 * these through the downtime pack, and the rest is only for the screens that record or catch up.
 */

export type OutageWindowRecord = {
  id: string;
  /** When Ward Flow went down, as the coordinator typed it. */
  from: Instant;
  /** When it came back, as the coordinator typed it. */
  to: Instant;
  recordedAt: Instant;
  by: WardFlowRole;
};

/**
 * The recorded outages that still stand (R2-50-10). "Change times" adds a second record for the same
 * outage, so a record is replaced when one recorded after it covers any of the same time. Two separate
 * outages both stand.
 */
export function standingOutages(records: readonly OutageWindowRecord[] | undefined): OutageWindowRecord[] {
  const all = records ?? [];
  return all.filter((row, index) => !all.slice(index + 1).some((later) => later.from < row.to && later.to > row.from));
}

/**
 * The outage a ward catches up from: the one recorded last (ended at or before now), so a coordinator's
 * "Change times" correction replaces the earlier entry even when it moves the end earlier. `null`
 * when none is recorded, so no ward is ever asked to catch up from a guessed outage.
 */
export function latestOutage(
  records: readonly OutageWindowRecord[] | undefined,
  now: Instant,
): OutageWindowRecord | null {
  let latest: OutageWindowRecord | null = null;
  for (const record of records ?? [])
    if (record.to <= now && (latest === null || record.recordedAt >= latest.recordedAt)) latest = record;
  return latest;
}

export type CatchUpUnit = { id: string; beds: number; allocatable: CapacityFigure };

/**
 * When the ward itself last confirmed its beds ("Beds still correct"), or `null`. A figure confirmed
 * by the bed manager or the coordinator is not the ward's confirmation, and does not erase it:
 * `CapacityFigure.wardConfirmedAt` keeps the ward's own last confirm. A figure recorded before either
 * field existed, with no `confirmedBy`, was the ward's own.
 */
export function wardOwnConfirmationAt(unit: CatchUpUnit): Instant | null {
  const figure = unit.allocatable;
  if (figure.source !== "ward") return null;
  if (figure.wardConfirmedAt !== undefined) return figure.wardConfirmedAt;
  return (figure.confirmedBy ?? "ward") === "ward" ? figure.confirmedAt : null;
}

/** True when the ward confirmed its beds at or after the outage ended. A confirm before the end does not count. */
export function bedsConfirmedSinceOutage(unit: CatchUpUnit, outage: OutageWindowRecord | null): boolean {
  if (outage === null) return true;
  const at = wardOwnConfirmationAt(unit);
  return at !== null && at >= outage.to;
}
