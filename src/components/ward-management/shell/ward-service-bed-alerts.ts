import {
  trackServiceBedCapacity,
  METRO_HEALTH_SERVICES,
  type CapacityAlertCode,
  type CompoundEscalationAlert,
  type HospitalBedTracking,
  type ServiceEdSummary,
} from "@/components/ward-management/capacity/service-capacity-tracker";
import {
  type BedRelease,
  type HealthService,
  type Movement,
  type Site,
  type Unit,
} from "@/components/ward-management/ward-model";
import { wardSites } from "@/components/ward-management/ward-sites";
import {
  acceptedNotPulledInEd,
  acceptedReferralsAwaitingPull,
} from "@/components/ward-management/ward-accepted-awaiting-pull";
import type { Referral } from "@/components/ward-management/ward-model";
import type { Instant } from "@/components/ward-management/ward-clock";
import { CLINICAL_VALUES } from "@/components/ward-management/ward-clinical-values";
import { exactOccupancyPercent } from "@/components/ward-management/ward-occupancy";
import { bedsPendingPreparationToOffer } from "@/components/ward-management/ward-bed-availability";
import type { Admission } from "@/components/ward-management/ward-admissions";
import type { ReservationReferral } from "@/components/ward-management/ward-bed-states";
import {
  OCCUPANCY_ALERT_PERCENT,
  OCCUPANCY_CRITICAL_PERCENT,
} from "@/components/ward-management/ward-operational-defaults";

export { METRO_HEALTH_SERVICES };

export type ServiceBedAlertCode = CapacityAlertCode;

export interface ServiceBedAlert {
  id: string;
  name: string;
  shortName: HealthService;
  facilities: string;
  /** Colour band only — tied to occupancy, not a clinical "Code Red" claim. */
  code: ServiceBedAlertCode;
  /** Computed short label: the occupancy percent itself. */
  codeLabel: string;
  occupancyPercent: number;
  occupiedBeds: number;
  totalBeds: number;
  freeBeds: number;
  /** Free and occupied counts only — no handwritten clinical story. */
  escalation: string;
  /** Official hospital codes for facilities within this service (e.g. ["SCGH", "KEMH", "PCH", "JHC", "GRY"]). */
  hospitalCodes?: string[];
  /** Service remaining bed capacity as a percentage (0 - 100%). */
  remainingCapacityPercent?: number;
  /** Detailed per-hospital breakdown including codes, beds, and ED presence. */
  hospitals?: HospitalBedTracking[];
  /** Aggregated ED capacity and pressure summary for this service. */
  edSummary?: ServiceEdSummary;
  /** Compound escalation assessment (combining Inpatient Capacity + ED Pressure). */
  compoundEscalation?: CompoundEscalationAlert;
}

export interface ServiceBedAlertsSummary {
  services: ServiceBedAlert[];
  /** Sum of each row's freeBeds (`readyBedsNow`) — must equal the header. */
  totalFreeBeds: number;
  /** Released beds still being made ready (`bedsPendingPreparation`), counted apart from free beds (D-179 item 8). */
  totalBeingMadeReady: number;
  /** Occupied/total for the three metro services only; null when they have no beds. */
  metroOccupancyPercent: number | null;
  /** Every service's wards together, the same count as `wardOccupancy` (`ward-occupancy.ts`). */
  statewideOccupancyPercent: number | null;
  /** Remaining capacity percent for the three metro services only; null when they have no beds. */
  metroRemainingCapacityPercent?: number | null;
  mostPressing: ServiceBedAlert | null;
  /** Metro-wide ED pressure summary. */
  metroEdSummary?: ServiceEdSummary;
}

/**
 * The whole percent the alert line and colour bands test: to one decimal place, then to a whole number,
 * as they always have. N-33: screens now round once (17 of 19 beds reads 89%), but rounding once here
 * would move which wards and services flag (17 of 19 at 90%, 77 of 79 at 98%), so the test is unchanged.
 */
function flaggedPercent(occupancyPercent: number): number {
  return Math.round(Math.round(occupancyPercent * 10) / 10);
}

/**
 * Occupancy colour band applied the same way to every service.
 * Labels are the occupancy figure, not invented clinical codes. D-122 (Josh, 10 Nov 2026) extends
 * D-109: each band tests the whole percent shown, so "90%" is always in the 90% band.
 */
export function occupancyTone(occupancyPercent: number): {
  code: ServiceBedAlertCode;
  codeLabel: string;
} {
  const codeLabel = formatOccupancyPercent(occupancyPercent);
  const tested = flaggedPercent(occupancyPercent);
  if (tested >= OCCUPANCY_CRITICAL_PERCENT) return { code: "red", codeLabel };
  if (tested >= OCCUPANCY_ALERT_PERCENT) return { code: "yellow", codeLabel };
  return { code: "green", codeLabel };
}

/**
 * The rail's Bed alerts threshold (v6 shell boards 02 and 03b, Josh, 7 October 2026; 95% from
 * D-438, 13 Dec 2026): a service at or over this occupancy shows a filled amber circle, an amber
 * meter and counts as one alert; under it, a neutral ring. Meters carry the 85% marker tick
 * (`BED_MARKER_TICK_PERCENT`), not a tick at this value. It is a display threshold for the
 * synthetic prototype, separate from `OCCUPANCY_ALERT_PERCENT`'s colour bands, and not a clinical
 * standard. Synthetic until clinically signed, with the 90% colour band listed beside it in
 * `ward-clinical-values.ts`.
 */
export const BED_ALERT_THRESHOLD_PERCENT = CLINICAL_VALUES.bedAlertLine.value;

/**
 * D-438 (Josh, 13 Dec 2026, MIND-11): the old 85% line stays as a thin marker tick on meters, rings
 * and bars only. It colours, counts and flags nothing; the amber line is `BED_ALERT_THRESHOLD_PERCENT`.
 */
export const BED_MARKER_TICK_PERCENT = CLINICAL_VALUES.bedMarkerTick.value;

/**
 * True when an occupancy figure is at or over the rail's Bed alerts threshold. D-109 (Josh, 9 Nov
 * 2026): it tests the whole percent shown, so a dot never sits beside "85%" without the alert.
 */
export function isBedAlert(occupancyPercent: number): boolean {
  return flaggedPercent(occupancyPercent) >= BED_ALERT_THRESHOLD_PERCENT;
}

/** Whole percent, the one rule for every percentage (Josh, 5 Nov 2026, CL-9): `85%`, `78%`. */
export function formatOccupancyPercent(occupancyPercent: number): string {
  return `${Math.round(occupancyPercent)}%`;
}

/** Site codes for a service row (`RPH · ARM · BENT`), or a count once there are too many to read. */
export function bedAlertSiteLabel(alert: Pick<ServiceBedAlert, "hospitalCodes">): string {
  const codes = alert.hospitalCodes ?? [];
  if (codes.length === 0) return "";
  if (codes.length > 4) return `${codes.length} sites`;
  return codes.join(" · ");
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Group live wards by the health service already stored on each site.
 * Free beds are the one ready figure, `readyBedsNow` (Audit 24-4 NA2-08). Occupied is the board's buckets.
 * Optionally accepts `movements` and `now` to track ED capacity warnings and hospital codes.
 */
export function deriveServiceBedAlerts(
  units: readonly Unit[],
  bedReleases: readonly BedRelease[],
  sites: readonly Site[] = wardSites,
  movements: readonly Movement[] = [],
  now: Instant = 0,
  /** The configured ED access target; the rail passes `state.configuration.edAccessTargetMinutes`. */
  accessTargetMinutes?: number,
  /** Admissions, so a live pull counts as a bed in use (`ward-occupancy.ts`). */
  admissions: readonly Admission[] = [],
  /** Accepted referrals; with `movements` they are the named holds Free leaves out (D-115 item 3). */
  referrals: readonly ReservationReferral[] = [],
): ServiceBedAlertsSummary {
  // WORDS-3 (D-420): the popover's per-service ED figure counts accepted people with no bed pulled, as the
  // service picker and Waiting do, so the services add up to the same total. Each is placed by the passed
  // `sites`, so a scoped report neither imports a waiter from an omitted site nor misses a custom one.
  const siteServices = new Map(sites.map((site) => [site.code, site.service]));
  const acceptedByService = new Map<HealthService, number>();
  for (const item of acceptedNotPulledInEd(
    acceptedReferralsAwaitingPull(
      referrals.filter((row): row is Referral => "destinations" in row),
      units,
      movements,
    ),
  )) {
    const code = item.referral.originSiteCode;
    const service = code === undefined ? undefined : siteServices.get(code);
    if (service !== undefined) acceptedByService.set(service, (acceptedByService.get(service) ?? 0) + 1);
  }

  // Leverage the comprehensive backend tracker
  const report = trackServiceBedCapacity(
    units,
    bedReleases,
    movements,
    now,
    sites,
    accessTargetMinutes,
    admissions,
    referrals,
    acceptedByService,
  );

  const codePriority: Record<ServiceBedAlertCode, number> = {
    black: 4,
    red: 3,
    yellow: 2,
    green: 1,
  };

  const services: ServiceBedAlert[] = [];
  for (const s of report.services) {
    const occTone = occupancyTone(s.occupancyPercent);
    const effectiveCode: ServiceBedAlertCode =
      (codePriority[s.compoundEscalation?.level ?? "green"] ?? 0) > (codePriority[occTone.code] ?? 0)
        ? (s.compoundEscalation?.level as ServiceBedAlertCode)
        : occTone.code;

    services.push({
      id: s.id,
      name: s.service,
      shortName: s.service,
      facilities: s.facilitiesList,
      code: effectiveCode,
      codeLabel: occTone.codeLabel,
      // Not rounded: it is rounded once, where it is shown (N-33).
      occupancyPercent: exactOccupancyPercent({ beds: s.totalBeds, inUse: s.occupiedBeds }) ?? 0,
      occupiedBeds: s.occupiedBeds,
      totalBeds: s.totalBeds,
      freeBeds: s.remainingBeds,
      escalation: `${s.remainingBeds} ready · ${s.occupiedBeds} occupied`,
      hospitalCodes: s.hospitalCodes,
      remainingCapacityPercent: s.remainingCapacityPercent,
      hospitals: s.hospitals,
      edSummary: s.edSummary,
      compoundEscalation: s.compoundEscalation,
    });
  }

  const totalFreeBeds = services.reduce((sum, row) => sum + row.freeBeds, 0);
  const siteCodes = new Set(sites.map((site) => site.code));
  const totalBeingMadeReady = units
    .filter((unit) => siteCodes.has(unit.siteCode))
    .reduce((sum, unit) => sum + bedsPendingPreparationToOffer(unit, [...bedReleases]), 0);

  let metroOccupied = 0;
  let metroTotal = 0;
  let metroFree = 0;
  for (const row of services) {
    if (!(METRO_HEALTH_SERVICES as readonly string[]).includes(row.shortName)) continue;
    metroOccupied += row.occupiedBeds;
    metroTotal += row.totalBeds;
    metroFree += row.freeBeds;
  }
  const metroOccupancyPercent = exactOccupancyPercent({ beds: metroTotal, inUse: metroOccupied });
  const metroRemainingCapacityPercent = metroTotal > 0 ? roundOneDecimal((metroFree / metroTotal) * 100) : null;

  const mostPressing = report.mostPressingService
    ? (services.find((s) => s.shortName === report.mostPressingService?.service) ?? null)
    : services.length === 0
      ? null
      : services.reduce((highest, current) => {
          if ((codePriority[current.code] ?? 0) > (codePriority[highest.code] ?? 0)) return current;
          if ((codePriority[current.code] ?? 0) < (codePriority[highest.code] ?? 0)) return highest;
          if (current.occupancyPercent > highest.occupancyPercent) return current;
          return highest;
        });

  return {
    services,
    totalFreeBeds,
    totalBeingMadeReady,
    metroOccupancyPercent,
    statewideOccupancyPercent: exactOccupancyPercent({ beds: report.totalBeds, inUse: report.totalOccupiedBeds }),
    metroRemainingCapacityPercent,
    mostPressing,
    metroEdSummary: report.metroEdSummary,
  };
}
