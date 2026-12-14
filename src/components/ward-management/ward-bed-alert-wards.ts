import type { Admission } from "@/components/ward-management/ward-admissions";
import type { BedRelease, Unit } from "@/components/ward-management/ward-model";
import { BED_ALERT_THRESHOLD_PERCENT } from "./shell/ward-service-bed-alerts";
import { occupancyPercent } from "./statistics/statistics-occupancy";
import { wardBedsInUse } from "./ward-occupancy";

/**
 * Role audit 14 Dec 2026 (D-446): the one count of wards at or over the bed alert line. The
 * Statistics hero ("1 ward at or over 95%") and the sidebar pill ("None at or over 95% full") each
 * counted their own way (wards against places) and disagreed on the same data. Both now read this.
 * A ward with no beds is never over the line.
 */
export function wardIsAtBedAlertLine(figure: { beds: number; inUse: number }): boolean {
  return figure.beds > 0 && occupancyPercent(figure) >= BED_ALERT_THRESHOLD_PERCENT;
}

/** How many of these wards are at or over the line. `inUse` is Occupied plus Pulled. */
export function countWardsAtBedAlertLine(wards: readonly { beds: number; inUse: number }[]): number {
  return wards.filter(wardIsAtBedAlertLine).length;
}

/** The same count straight from the world: each ward's beds and its stays in them. */
export function wardsAtBedAlertLineIn(
  units: readonly Unit[],
  admissions: readonly Admission[],
  bedReleases: readonly BedRelease[],
): number {
  return countWardsAtBedAlertLine(
    units.map((unit) => ({ beds: unit.beds, inUse: wardBedsInUse(unit, admissions, bedReleases) })),
  );
}

/**
 * The sidebar's count for a desk's own wards, or `undefined` when the desk holds no wards (ED, team
 * and jobs desks), so the chip keeps counting the health service rows that the card shows instead of
 * reading "None" beside a service at or over the line (review of D-446).
 */
export function deskWardsAtBedAlertLine(
  deskUnits: readonly Unit[],
  admissions: readonly Admission[],
  bedReleases: readonly BedRelease[],
): number | undefined {
  return deskUnits.length > 0 ? wardsAtBedAlertLineIn(deskUnits, admissions, bedReleases) : undefined;
}
