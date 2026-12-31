import { outOfAreaReasonOf } from "@/components/ward-management/ward-out-of-area-reason-read";
import { OUT_OF_AREA_REASONS, type OutOfAreaReason } from "@/components/ward-management/ward-clinical-reasons";
import { byRecordOrder } from "@/components/ward-management/ward-record-order";
import { bedIsOccupied, type Admission } from "@/components/ward-management/ward-admissions";
import { MINUTES_PER_DAY, perthCalendarDay, type Instant } from "@/components/ward-management/ward-clock";
import { OUT_OF_AREA_BANDS, travelBand } from "@/components/ward-management/ward-distance";
import { createPatientResolver } from "@/components/ward-management/ward-patient-resolver";
import type { Patient } from "@/components/ward-management/ward-patients";
import {
  DECLINE_REASONS,
  type BedRelease,
  type LeaveBed,
  type Movement,
  type Referral,
  type Unit,
} from "@/components/ward-management/ward-model";
import { declinesByReason } from "@/components/ward-management/statistics/statistics-derivations";
import { medianOf } from "@/components/ward-management/ward-statistics";
import { occupiedBeds } from "@/components/ward-management/statistics/statistics-occupancy";
import { edInpatientWaitEnd, isEdOriginJourney, isWaitingInEd } from "@/components/ward-management/ward-ed-presence";
import { edWaitStart } from "@/components/ward-management/ward-shared-figures";
import { endedBedSearches, type EndedBedSearches } from "./ended-bed-searches";
import { reasonLabel } from "./patient-chronology";
import { waitlistStands } from "@/components/ward-management/ward-waitlist";

/**
 * WEEKLY OPERATIONS REPORT — read-only figures for one calendar week (Monday to Sunday), derived
 * from the same records and statistics helpers the live screens use. Nothing new is stored.
 *
 * Every figure counts only what this prototype holds: stays, movements and decisions recorded in
 * the synthetic world. A week before the seed's history began reads as noughts, honestly.
 */

/** How a placement decline whose stored reason is not in DECLINE_REASONS is counted. */
export const UNKNOWN_DECLINE_REASON_LABEL = "Other / unknown reason";

export type ReportWeek = {
  /** 0 is the last full week, 1 the week before it; -1 is this week so far. */
  offset: number;
  start: Instant;
  /** Exclusive. */
  end: Instant;
  /** The end actually counted: `end`, or `now` for a week still under way. */
  countedEnd: Instant;
};

/** The Monday-start week `offset` full weeks before the current one. `dayZero` fixes the weekday. */
export function reportWeek(offset: number, now: Instant, dayZero: Date): ReportWeek {
  const todayIndex = Math.floor(now / MINUTES_PER_DAY);
  const weekdayOfDayZero = (perthCalendarDay(dayZero).weekday + 6) % 7; // Monday 0 … Sunday 6
  const weekdayToday = (((weekdayOfDayZero + todayIndex) % 7) + 7) % 7;
  const thisMonday = todayIndex - weekdayToday;
  const startDay = thisMonday - 7 * (offset + 1);
  const start = startDay * MINUTES_PER_DAY;
  const end = start + 7 * MINUTES_PER_DAY;
  return { offset, start, end, countedEnd: Math.min(end, now) };
}

/** Minutes of `[from, to)` that fall inside the counted week. */
function overlapMinutes(from: Instant, to: Instant, week: ReportWeek): number {
  return Math.max(0, Math.min(to, week.countedEnd) - Math.max(from, week.start));
}

function inWeek(at: Instant | null | undefined, week: ReportWeek): boolean {
  return typeof at === "number" && Number.isFinite(at) && at >= week.start && at < week.countedEnd;
}

/** Bed days to one decimal place. */
function days(minutes: number): number {
  return Math.round((minutes / MINUTES_PER_DAY) * 10) / 10;
}

/**
 * When the person left the emergency department, or `now` while they are still there. `null` when
 * they have gone (moving or arrived) but no departure time was recorded: the wait has no known end,
 * so it is left out rather than counted as still waiting.
 */
export function edWaitEnd(movement: Movement, now: Instant): Instant | null {
  return edInpatientWaitEnd(movement, now);
}

type ReasonCount = { reason: string; count: number };

export type WeeklyReport = {
  week: ReportWeek;
  edWaits: {
    targetMinutes: number;
    /** People whose wait passed the target during the week (crossing time inside it). */
    count: number;
    /** The longest wait any of them reached by the end of the week (or now). */
    longestMinutes: number;
    rows: { movement: Movement; waitedMinutes: number; stillWaiting: boolean }[];
  };
  /**
   * R2-40-04: `notRecorded` counts the people in a bed that week with no travel time recorded.
   * `bedDays` is `null` when that is everyone, so an unknown figure is never read as nobody.
   */
  outOfArea: {
    bedDays: number | null;
    people: number;
    notRecorded: number;
    /** R2-39-03 (26 Dec 2026): the same bed days split by the reason recorded for each stay, list order. */
    byReason: { reason: OutOfAreaReason; bedDays: number; stays: number }[];
  };
  delayedDischarge: {
    bedDays: number;
    people: number;
    /**
     * When the latest expected date behind the week's figure was set, if inside the week: the
     * figure only counts from then, so it reads low (audit stats-11). `null` when the week is fully
     * covered. Equal to or after the week's counted end means no stay in the week could be measured.
     */
    recordedFrom: Instant | null;
    /**
     * Stays past their expected date during the week whose date was set at or after the week's
     * counted end, so they are left out of the figure.
     */
    unmeasuredStays: number;
  };
  declines: { placement: number; referral: number; byReason: ReasonCount[] };
  overrides: { placement: number; referral: number; byReason: ReasonCount[] };
  /**
   * Referral pressure (D-331). Wards run near full, so a referral often goes to a ward with no bed.
   * `waitedForBed`: people a ward put on its wait list (answered "waitlisted") during the week, once
   * each. `onWaitListsNow`: people on a ward wait list at this moment, whatever week is chosen.
   * `acceptedToBed`: for referrals accepted during the week that have since reached a bed, the typical
   * (median) minutes from acceptance to arrival; `null` when none has arrived yet. Accepted referrals
   * still waiting for a bed are not in it, so a recent week reads short.
   */
  referralPressure: {
    waitedForBed: number;
    onWaitListsNow: number;
    acceptedToBed: { medianMinutes: number | null; arrived: number };
  };
  /** R2-39-05: bed searches that ended in the week without a bed, by grouped reason. */
  endedSearches: EndedBedSearches;
  occupancy: {
    beds: number;
    occupiedBedDays: number;
    /** Occupied bed days over available bed days, whole percent. `null` when no time was counted. */
    averagePercent: number | null;
    /** Right now. `inUse` is Occupied + Pulled, the one occupancy count every page prints. */
    now: { beds: number; occupied: number; pulled: number; inUse: number };
  };
};

export type WeeklyReportInput = {
  movements: readonly Movement[];
  referrals: readonly Referral[];
  admissions: readonly Admission[];
  patients: readonly Patient[];
  units: readonly Unit[];
  bedReleases: BedRelease[];
  leaveBeds: readonly LeaveBed[];
  /** The ED access target, minutes (a default set in Settings, not a legal limit). */
  edAccessTargetMinutes: number;
  now: Instant;
};

function tally(reasons: string[]): ReasonCount[] {
  const counts = new Map<string, number>();
  for (const reason of reasons) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  return [...counts.entries()]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));
}

/**
 * When the week's delayed figure is only partly measured. Only stays that were past their expected
 * date during the week matter; earlier dates are not kept, so a stay counts from when its current
 * date was set. Returns the latest such set time inside the week, or `null` when the week is fully
 * covered. A set time at or after the week's end is returned only when no stay in the week could be
 * measured, so a date changed later does not hide the stays that were measured. A date with no set
 * time is treated as always known. Also counts the stays left out because their date was set later.
 */
function dischargeDatesRecordedFrom(
  admissions: readonly Admission[],
  week: ReportWeek,
  now: Instant,
): { recordedFrom: Instant | null; unmeasuredStays: number } {
  let latestInWeek = -Infinity;
  let unmeasuredStays = 0;
  let earliestAfter = Infinity;
  let measured = false;
  for (const admission of admissions) {
    const expected = admission.expectedDischargeAt;
    if (expected === null || !Number.isFinite(expected) || expected >= week.countedEnd) continue;
    if (admission.arrivedAt === null || !Number.isFinite(admission.arrivedAt)) continue;
    const to = admission.leftAt ?? (bedIsOccupied(admission) ? now : admission.arrivedAt);
    if (overlapMinutes(Math.max(expected, admission.arrivedAt), to, week) <= 0) continue;
    const setAt = admission.dischargeDateSetAt;
    if (typeof setAt !== "number" || !Number.isFinite(setAt) || setAt < week.countedEnd) {
      measured = true;
      if (typeof setAt === "number" && Number.isFinite(setAt)) latestInWeek = Math.max(latestInWeek, setAt);
    } else {
      earliestAfter = Math.min(earliestAfter, setAt);
      unmeasuredStays += 1;
    }
  }
  if (!measured) {
    return { recordedFrom: Number.isFinite(earliestAfter) ? (earliestAfter as Instant) : null, unmeasuredStays };
  }
  return { recordedFrom: latestInWeek > week.start ? (latestInWeek as Instant) : null, unmeasuredStays };
}

/** Placement and referral declines as one figure; "—" when either count is held back. */
export function declinedTotal(declines: { placement: number | string; referral: number | string }): number | string {
  return typeof declines.placement === "number" && typeof declines.referral === "number"
    ? declines.placement + declines.referral
    : "—";
}

/** The headline figures as text or numbers, for the "Last week" line beside each (D-331). */
export function headlineFigures(
  report: {
    edWaits: { count: number | string };
    outOfArea: { bedDays: number | null };
    delayedDischarge: { bedDays: number; recordedFrom: Instant | null };
    occupancy: { averagePercent: number | null };
    /** Optional: the one-page print's fifth figure. Absent for callers that do not print it. */
    declines?: { placement: number | string; referral: number | string };
  },
  week: ReportWeek,
) {
  const delayedUnknown =
    report.delayedDischarge.recordedFrom !== null && report.delayedDischarge.recordedFrom >= week.countedEnd;
  return {
    edWaits: report.edWaits.count,
    outOfAreaDays: report.outOfArea.bedDays ?? "not recorded",
    delayedDays: delayedUnknown ? "—" : report.delayedDischarge.bedDays,
    occupancy: report.occupancy.averagePercent === null ? "—" : `${report.occupancy.averagePercent}%`,
    declined: report.declines ? declinedTotal(report.declines) : undefined,
  };
}

export function weeklyOperationsReport(input: WeeklyReportInput, week: ReportWeek): WeeklyReport {
  const { movements, referrals, admissions, patients, units, now } = input;
  const target = input.edAccessTargetMinutes;

  // ED waits that passed the target inside the week. A wait that crossed it in an earlier week was
  // counted there, so a long wait is counted once, in the week it went over.
  const edRows = movements
    .filter(isEdOriginJourney)
    .map((movement) => {
      const end = edWaitEnd(movement, now);
      // Item 2 (30 Nov 2026 rulings): no recorded ED arrival never crosses the target.
      const start = edWaitStart(movement);
      if (end === null || start === undefined) return null;
      const crossed = start + target;
      if (!(crossed >= week.start && crossed < week.countedEnd && end > crossed)) return null;
      const waitedMinutes = Math.min(end, week.countedEnd) - start;
      return { movement, waitedMinutes, stillWaiting: isWaitingInEd(movement) };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .sort((a, b) => b.waitedMinutes - a.waitedMinutes || byRecordOrder(a.movement, b.movement));

  // Stays: arrival to departure (or now), for admissions that reached a bed.
  const stays = admissions
    .filter((admission) => admission.arrivedAt !== null && Number.isFinite(admission.arrivedAt))
    .map((admission) => ({
      admission,
      from: admission.arrivedAt as Instant,
      to: admission.leftAt ?? (bedIsOccupied(admission) ? now : (admission.arrivedAt as Instant)),
    }));

  // People, not stays: resolved through the archived D-14 resolver (this module never reads the patient link
  // itself); an unresolved stay counts as its own person.
  const resolve = createPatientResolver({ patients, referrals, movements });
  const personOf = (admission: Admission) => resolve(admission).patient?.id ?? `stay:${admission.id}`;
  let outOfAreaMinutes = 0;
  const outOfAreaPeople = new Set<string>();
  const outOfAreaReasons = new Map(OUT_OF_AREA_REASONS.map((reason) => [reason, { minutes: 0, stays: 0 }]));
  const travelRecorded = new Set<string>();
  const travelNotRecorded = new Set<string>();
  let delayedMinutes = 0;
  const delayedPeople = new Set<string>();
  let occupiedMinutes = 0;
  for (const stay of stays) {
    const minutes = overlapMinutes(stay.from, stay.to, week);
    occupiedMinutes += minutes;
    const unit = units.find((candidate) => candidate.id === stay.admission.unitId);
    const band =
      unit && stay.admission.homeRegion !== null ? travelBand(stay.admission.homeRegion, unit.siteCode) : undefined;
    if (minutes > 0) (band === undefined ? travelNotRecorded : travelRecorded).add(personOf(stay.admission));
    if (band !== undefined && OUT_OF_AREA_BANDS.includes(band) && minutes > 0) {
      outOfAreaMinutes += minutes;
      outOfAreaPeople.add(personOf(stay.admission));
      const tallied = outOfAreaReasons.get(outOfAreaReasonOf(stay.admission))!;
      tallied.minutes += minutes;
      tallied.stays += 1;
    }
    // Today's expected date. Stays now keep their earlier dates (`dischargeDateTrail`, feature 6),
    // but not when the first one was set, and older stays have no trail, so this still reads the
    // current date only. It counts only from when it was set, so a past week is not measured
    // against a date nobody had chosen yet.
    const expected = stay.admission.expectedDischargeAt;
    const setAt = stay.admission.dischargeDateSetAt;
    if (expected !== null && Number.isFinite(expected)) {
      const from = Math.max(
        expected,
        stay.from,
        typeof setAt === "number" && Number.isFinite(setAt) ? setAt : -Infinity,
      );
      const late = overlapMinutes(from, stay.to, week);
      if (late > 0) {
        delayedMinutes += late;
        delayedPeople.add(personOf(stay.admission));
      }
    }
  }

  // Declines and overrides: placement ones on the movement, referral ones on each addressing.
  // A decline whose reason is outside DECLINE_REASONS (stale or malformed stored data) would make
  // declinesByReason throw and take the whole report down; count it as "other / unknown" instead.
  const knownDeclineReasons = new Set<string>(DECLINE_REASONS);
  let unknownPlacementDeclines = 0;
  const weekMovements = movements.map((movement) => ({
    ...movement,
    declines: movement.declines.filter((decline) => {
      if (!inWeek(decline.at, week)) return false;
      if (decline.reason !== undefined && knownDeclineReasons.has(decline.reason)) return true;
      unknownPlacementDeclines += 1;
      return false;
    }),
  }));
  const placementDeclines = declinesByReason(weekMovements);
  const referralDeclines = referrals.flatMap((referral) =>
    referral.destinations.filter((addressing) => addressing.state === "declined" && inWeek(addressing.decidedAt, week)),
  );
  const placementOverrides = movements.flatMap((movement) =>
    movement.overrides.filter((override) => inWeek(override.at, week)),
  );
  const referralOverrides = referrals.flatMap((referral) =>
    referral.destinations.filter(
      (addressing) =>
        addressing.state === "accepted" &&
        addressing.acceptOverrideReason !== undefined &&
        inWeek(addressing.decidedAt, week),
    ),
  );

  const waitedForBed = new Set<string>();
  let onWaitListsNow = 0;
  const toBedMinutes: number[] = [];
  for (const movement of movements) {
    if (movement.referralAnswerHistory?.some((entry) => entry.answer === "waitlisted" && inWeek(entry.at, week)))
      waitedForBed.add(movement.id);
    // Only a wait list answer that still stands: the reducer keeps the marker after a withdrawal or
    // a later decline, so the marker alone is history, not membership.
    if (
      !movement.closure &&
      movement.acceptedUnitId === undefined &&
      (movement.waitlistedUnitIds ?? []).some((unitId) => waitlistStands(movement, unitId))
    )
      onWaitListsNow += 1;
    if (inWeek(movement.acceptedAt, week)) {
      const arrivals = admissions
        .filter((admission) => admission.movementId === movement.id && admission.arrivedAt !== null)
        .map((admission) => admission.arrivedAt as Instant)
        .filter((at) => Number.isFinite(at) && at >= (movement.acceptedAt as Instant));
      if (arrivals.length > 0) toBedMinutes.push(Math.min(...arrivals) - (movement.acceptedAt as Instant));
    }
  }

  const beds = units.reduce((sum, unit) => sum + unit.beds, 0);
  const countedMinutes = Math.max(0, week.countedEnd - week.start);

  return {
    week,
    edWaits: {
      targetMinutes: target,
      count: edRows.length,
      longestMinutes: edRows[0]?.waitedMinutes ?? 0,
      rows: edRows,
    },
    outOfArea: {
      bedDays: travelRecorded.size === 0 && travelNotRecorded.size > 0 ? null : days(outOfAreaMinutes),
      people: outOfAreaPeople.size,
      notRecorded: travelNotRecorded.size,
      byReason: [...outOfAreaReasons].map(([reason, row]) => ({
        reason,
        bedDays: days(row.minutes),
        stays: row.stays,
      })),
    },
    delayedDischarge: {
      bedDays: days(delayedMinutes),
      people: delayedPeople.size,
      ...dischargeDatesRecordedFrom(admissions, week, now),
    },
    declines: {
      placement: placementDeclines.totalCount + unknownPlacementDeclines,
      referral: referralDeclines.length,
      byReason: tally([
        ...placementDeclines.tallies.flatMap((entry) => Array<string>(entry.count).fill(reasonLabel(entry.reason))),
        ...Array<string>(unknownPlacementDeclines).fill(UNKNOWN_DECLINE_REASON_LABEL),
        ...referralDeclines.map((addressing) => reasonLabel(addressing.declineReason)),
      ]),
    },
    overrides: {
      placement: placementOverrides.length,
      referral: referralOverrides.length,
      byReason: tally([
        ...placementOverrides.map((override) => override.reason),
        ...referralOverrides.flatMap((addressing) =>
          addressing.acceptOverrideReason ? [addressing.acceptOverrideReason] : [],
        ),
      ]),
    },
    referralPressure: {
      waitedForBed: waitedForBed.size,
      onWaitListsNow,
      acceptedToBed: { medianMinutes: medianOf(toBedMinutes), arrived: toBedMinutes.length },
    },
    endedSearches: endedBedSearches(movements, admissions, week, (subject) => resolve(subject).patient?.id),
    occupancy: {
      beds,
      occupiedBedDays: days(occupiedMinutes),
      averagePercent:
        beds > 0 && countedMinutes > 0 ? Math.round((occupiedMinutes / (beds * countedMinutes)) * 100) : null,
      now: occupiedBeds(units, admissions, input.bedReleases, input.leaveBeds),
    },
  };
}
