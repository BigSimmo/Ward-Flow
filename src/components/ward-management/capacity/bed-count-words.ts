import { bedIsOccupied, type Admission } from "@/components/ward-management/ward-admissions";
import { BED_COUNT_FRESH_MINUTES, isBedCountStale } from "@/components/ward-management/ward-clinical-values";
import { MINUTES_PER_DAY, formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import type { BedRelease, Unit } from "@/components/ward-management/ward-model";

/**
 * One home for how old and how firm a bed count is, in words, so Capacity, the bed meeting TV, the
 * downtime pack and Handover all say it the same way.
 */

/** "in the last hour": the signed bed count time, in words. */
export function bedCountWindowWords(minutes: number = BED_COUNT_FRESH_MINUTES): string {
  if (minutes === 60) return "in the last hour";
  return minutes % 60 === 0 ? `in the last ${minutes / 60} hours` : `in the last ${minutes} min`;
}

/** "Graylands Older Adult, last counted": the words before the time. */
export function lastCountedLabel(wardName: string): string {
  return `${wardName}, last counted`;
}

/** "Graylands Older Adult, last counted 5:42 am". */
export function lastCountedWords(wardName: string, countedAt: Instant, now: Instant): string {
  return `${lastCountedLabel(wardName)} ${formatInstantWithDay(countedAt, now)}`;
}

export type FreshBedCounts = {
  confirmed: number;
  total: number;
  /** Wards whose count is past the signed bed count time, oldest first. */
  outOfDate: Unit[];
};

/** How many wards' counts are inside the signed bed count time, and which are not. */
export function freshBedCounts(units: readonly Unit[], now: Instant): FreshBedCounts {
  const outOfDate = units
    .filter((unit) => isBedCountStale(unit.allocatable.confirmedAt, now))
    .sort((a, b) => a.allocatable.confirmedAt - b.allocatable.confirmedAt || a.name.localeCompare(b.name));
  return { confirmed: units.length - outOfDate.length, total: units.length, outOfDate };
}

/** Of the discharges due today and tomorrow on open wards, how many a ward has confirmed. */
export function confirmedDueOut(
  units: readonly Unit[],
  admissions: readonly Admission[],
  releases: readonly BedRelease[],
  now: Instant,
): number {
  const open = new Set(units.filter((unit) => !unit.isClosed).map((unit) => unit.id));
  const confirmed = new Set(
    releases.filter((release) => release.state === "confirmed").map((release) => release.admissionId),
  );
  const today = Math.floor(now / MINUTES_PER_DAY);
  return admissions.filter((admission) => {
    if (!open.has(admission.unitId) || !confirmed.has(admission.id)) return false;
    if (!bedIsOccupied(admission) || admission.expectedDischargeAt === null) return false;
    const offset = Math.floor(admission.expectedDischargeAt / MINUTES_PER_DAY) - today;
    return offset === 0 || offset === 1;
  }).length;
}

/** "22 due today and tomorrow, none confirmed by a ward yet". */
export function dueOutWords(due: number, confirmed: number): string {
  if (due === 0) return "None due today or tomorrow";
  return `${due} due today and tomorrow, ${confirmed === 0 ? "none confirmed by a ward yet" : `${confirmed} confirmed by a ward`}`;
}
