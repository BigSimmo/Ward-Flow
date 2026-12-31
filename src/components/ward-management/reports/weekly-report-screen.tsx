"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CalendarDays, Printer } from "lucide-react";

import { Button, HeroFigures, Menu, SrOnly, buttonClass, useIsPhone } from "@/components/wf";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";
import {
  formatDatedMoment,
  formatSheetMoment,
  splitDuration,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { printPage, usePrinting } from "@/components/ward-management/use-printing";
import { originName } from "@/components/ward-management/ward-movement-origin";
import { edById, edShortName } from "@/components/ward-management/ward-sites";
import { LONG_WAIT_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import { ShortLabel } from "@/components/ward-management/statistics/redesign/statistics-redesign-parts";
import { WeeklyBody } from "@/components/ward-management/statistics/redesign/statistics-redesign-weekly";
import {
  DelayedReasonsCard,
  ReleasedDelayedReasonsCard,
} from "@/components/ward-management/statistics/redesign/statistics-redesign-delayed-reasons";
import { OutOfAreaReasonsCard } from "@/components/ward-management/statistics/redesign/statistics-redesign-out-of-area-reasons";
import { delayedBedDaysByReason } from "@/components/ward-management/ward-delayed-discharge";
import { dateOf } from "../statistics/statistics-dates";
import { StatisticsHero, useStatisticsLive } from "../statistics/statistics-hero";
import { useShareOutput } from "../statistics/statistics-share";

import { OUT_OF_AREA_BANDS, TRAVEL_BAND_LABELS } from "@/components/ward-management/ward-distance";
import { useEffectiveWardAccess } from "../shell/ward-access-store";
import { useWardShellPublic } from "../shell/ward-shell-public-context";
import { useExecutiveStatistics, useExecutiveStatisticsControl } from "../statistics/executive-statistics-context";
import type { ExecutiveReportingWeek } from "../statistics/executive-statistics-contract";
import {
  ExecutiveStatisticsUnavailable,
  statisticsCountText as reportCount,
} from "../statistics/statistics-small-numbers";

import { useOperationalPilot, usePilotFigures, type WeeklyPilot } from "./pilot-measures-section";
import {
  declinedTotal,
  headlineFigures,
  reportWeek,
  weeklyOperationsReport,
  type WeeklyReport,
  type ReportWeek,
} from "./weekly-report";
import { useStatisticsSamples } from "@/components/ward-management/statistics/statistics-samples";
import { WeeklyOnePage, occupancyTrend, onePageFigures, type OnePageFact, type TrendWeek } from "./weekly-one-page";
import { useOwnUnits } from "./use-own-units";
import { WeeklyDelayHeatmap, preloadWeeklyDelayHeatmap } from "./weekly-delay-heatmap-lazy";
import { bedTurnaround, type BedTurnaround } from "./bed-turnaround";
import { createReadmissionIndex, readmissionsArrivedIn } from "@/components/ward-management/ward-readmission";
import {
  LocalSettingsNote,
  usePageSettingsConfiguration,
} from "@/components/ward-management/shell/local-settings-note";
import type { WardConfiguration } from "@/components/ward-management/ward-configuration";
import styles from "./reports.module.css";
import phoneHero from "./weekly-hero-phone.module.css";
import weekly from "./weekly-report.module.css";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";

const WAITING_HREF = "/bedchart/waiting";

/** The out of area bands, in the words the rest of the app uses for them. */
const OUT_OF_AREA_META = OUT_OF_AREA_BANDS.map((band) => TRAVEL_BAND_LABELS[band]).join(" or ");

/** Offsets offered in the week picker: this week so far, the last full week, then seven before it. */
const WEEK_OFFSETS = [-1, 0, 1, 2, 3, 4, 5, 6, 7] as const;
/** A hero label with its people count ("out of area, 3 people"); a held-back count is left out. */
/** A figure's sub line: its people count ("3 people"); nothing when the count is not a number. */
/** " day" or " days" after a figure (REG-215). */
const daysUnit = (count: number | string | undefined) => (count === 1 ? " day" : " days");

function withLast(sub: ReactNode, last: number | string | undefined, unfinished: boolean, unit = ""): ReactNode {
  if (last === undefined) return sub;
  // N-40: beside a week still running, last week's figure says it is a full week.
  const line = (
    <span data-testid="ward-weekly-last-week">
      {unfinished ? "Last full week" : "Last week"} {last}
      {typeof last === "number" ? unit : ""}
    </span>
  );
  return sub ? (
    <>
      {sub}
      <br />
      {line}
    </>
  ) : (
    line
  );
}
function peopleSub(people: number | string): string | undefined {
  return typeof people === "number" ? `${people} ${people === 1 ? "person" : "people"}` : undefined;
}
/** R2-40-04: "3 people" with no travel time recorded; nothing when there are none or the count is held back. */
function notRecordedPeople(outOfArea: WeeklyViewReport["outOfArea"]): string | undefined {
  return outOfArea.notRecorded === 0 ? undefined : peopleSub(outOfArea.notRecorded);
}
/** The out of area figure's sub line: who it counts, and how many people it could not place. */
function outOfAreaSub(outOfArea: WeeklyViewReport["outOfArea"]): string | undefined {
  const missing = notRecordedPeople(outOfArea);
  if (outOfArea.bedDays === null) return missing;
  return [peopleSub(outOfArea.people), missing && `${missing} not recorded`].filter(Boolean).join(", ") || undefined;
}
const OCCUPIED_TIME_DEFINITION =
  "Recorded occupied stay time divided by the current total bed count and counted time. Closed beds stay in the denominator; time pulled for arrival is excluded. Historical bed capacity and pull times are not reconstructed.";

/**
 * "19 – 25 Oct", or "26 Oct – 1 Nov" across a month: the week button's label. The list it opens
 * still names each week in full ("Last full week · …"), so the button fits beside Print (Q199).
 */
function shortRange(week: ReportWeek, dayZero: Date): string {
  const [, startDay, startMonth] = dateOf(week.start, dayZero).split(" ");
  const [, endDay, endMonth] = dateOf(week.end - 1, dayZero).split(" ");
  return startMonth === endMonth
    ? `${startDay} – ${endDay} ${endMonth}`
    : `${startDay} ${startMonth} – ${endDay} ${endMonth}`;
}

/** Item 48: the trend's weeks, oldest first, as steps back from the chosen week. */
const TREND_STEPS = [5, 4, 3, 2, 1, 0] as const;

/** "14 Dec": a trend column names its week by its Monday. */
function trendLabel(week: ReportWeek, dayZero: Date): string {
  return dateOf(week.start, dayZero).split(" ").slice(1).join(" ");
}

function weekLabel(week: ReportWeek, dayZero: Date): string {
  const range = `${dateOf(week.start, dayZero)} to ${dateOf(week.end - 1, dayZero)}`;
  if (week.offset === -1) return `This week so far · ${range}`;
  if (week.offset === 0) return `Last full week · ${range}`;
  return range;
}

/**
 * WEEKLY OPERATIONS REPORT — one chosen week (default the last full week), printable. Every figure
 * is derived from the live synthetic world by `weeklyOperationsReport`; nothing is stored.
 */
export function WeeklyReportScreen() {
  const access = useEffectiveWardAccess();
  const controls = useExecutiveStatisticsControl();
  const [offset, setOffset] = useState<number>(-1);
  return controls.executive || access.role === "executive" ? (
    <ExecutiveWeeklyReport offset={offset} setOffset={setOffset} />
  ) : (
    <OperationalWeeklyReport offset={offset} setOffset={setOffset} />
  );
}

type WeekPicker = { offset: number; setOffset: (offset: number) => void };
type WeeklyViewReport = {
  edWaits: Omit<WeeklyReport["edWaits"], "count" | "rows" | "longestMinutes"> & {
    count: number | string;
    rows?: WeeklyReport["edWaits"]["rows"];
    longestMinutes: number | null;
  };
  outOfArea: Omit<WeeklyReport["outOfArea"], "people" | "notRecorded" | "byReason"> & {
    people: number | string;
    notRecorded: number | string;
  };
  delayedDischarge: Omit<WeeklyReport["delayedDischarge"], "people" | "unmeasuredStays"> & {
    people: number | string;
    unmeasuredStays: number | string;
  };
  declines: {
    placement: number | string;
    referral: number | string;
    byReason: { reason: string; count: number | string }[];
  };
  overrides: {
    placement: number | string;
    referral: number | string;
    byReason: { reason: string; count: number | string }[];
  };
  occupancy: WeeklyReport["occupancy"];
  /** Operational desks only: the executive foundation carries no referral figures. */
  referralPressure?: WeeklyReport["referralPressure"];
  /** R2-39-05: operational desks only, as referral pressure is. */
  endedSearches?: WeeklyReport["endedSearches"];
};
type LastWeek = ReturnType<typeof headlineFigures>;

function executiveReport(report: ExecutiveReportingWeek["report"]): WeeklyViewReport {
  const paired = (value: ExecutiveReportingWeek["report"]["declines"]) => ({
    placement: reportCount(value.placement),
    referral: reportCount(value.referral),
    byReason: value.byReason.map((entry) => ({ reason: entry.reason, count: reportCount(entry.count) })),
  });
  return {
    ...report,
    edWaits: { ...report.edWaits, count: reportCount(report.edWaits.count) },
    outOfArea: {
      ...report.outOfArea,
      people: reportCount(report.outOfArea.people),
      notRecorded: reportCount(report.outOfArea.notRecorded),
    },
    delayedDischarge: {
      ...report.delayedDischarge,
      people: reportCount(report.delayedDischarge.people),
      unmeasuredStays: reportCount(report.delayedDischarge.unmeasuredStays),
    },
    declines: paired(report.declines),
    overrides: paired(report.overrides),
  };
}

function ExecutiveWeeklyReport({ offset, setOffset }: WeekPicker) {
  const data = useExecutiveStatistics();
  const controls = useExecutiveStatisticsControl();
  const samples = useStatisticsSamples();
  const selected = data?.weeks.find((entry) => entry.week.offset === offset);
  // D-331: the week before, from the same foundation; the oldest offered week has none.
  const before = data?.weeks.find((entry) => entry.week.offset === offset + 1);
  if (!data || !selected)
    return (
      <main id="main-content" className={styles.main} data-testid="ward-weekly-unavailable">
        <h1>Weekly operations</h1>
        <ExecutiveStatisticsUnavailable />
      </main>
    );
  return (
    <WeeklyReportView
      // R2-40-01 (Josh, 26 Dec 2026): readmissions and delayed days by reason, small numbers still hidden.
      readmissions={
        selected.report.readmissions && {
          arrivals: reportCount(selected.report.readmissions.arrivals),
          readmitted: reportCount(selected.report.readmissions.readmitted),
        }
      }
      delayedReasons={
        selected.report.delayedReasons ? (
          <ReleasedDelayedReasonsCard data={selected.report.delayedReasons} />
        ) : undefined
      }
      offset={offset}
      setOffset={setOffset}
      week={selected.week}
      report={executiveReport(selected.report)}
      lastWeek={before ? headlineFigures(executiveReport(before.report), before.week) : undefined}
      dayZero={new Date(data.network.asAt.dayZero)}
      now={data.network.asAt.now}
      paused={controls.paused}
      togglePause={controls.togglePause}
      scopeLabel={data.network.scope.kind === "statewide" ? "Statewide" : data.network.scope.service}
      pilot={selected.pilot}
      exampleJourneysLeftOut={samples}
      configuration={data.publicConfiguration ?? null}
      trend={TREND_STEPS.map((step) => {
        const entry = data.weeks.find((candidate) => candidate.week.offset === offset + step);
        return {
          id: String(offset + step),
          label: trendLabel(
            reportWeek(offset + step, data.network.asAt.now, new Date(data.network.asAt.dayZero)),
            new Date(data.network.asAt.dayZero),
          ),
          percent: entry ? entry.report.occupancy.averagePercent : null,
        };
      })}
    />
  );
}

function OperationalWeeklyReport({ offset, setOffset }: WeekPicker) {
  const { state, now, paused, togglePause } = useStatisticsLive();
  const { movements, referrals, admissions, patients, bedReleases, leaveBeds, configuration, dayZero } = state;
  // Beds are the desk's own wards only (issue #628), so its occupancy is its stays over its beds.
  const units = useOwnUnits(state.units);
  useEffect(preloadWeeklyDelayHeatmap, []);

  const week = useMemo(() => reportWeek(offset, now, dayZero), [offset, now, dayZero]);
  const pilot = useOperationalPilot(
    {
      movements,
      referrals,
      patients,
      now,
      pullHoldMinutes: configuration.pullHoldMinutes,
      units,
      morningRollupConfirmations: state.morningRollupConfirmations,
      morningRollupDeadlineMinutes: configuration.morningRollupDeadlineMinutes,
    },
    week,
  );
  const report = useMemo(
    () =>
      weeklyOperationsReport(
        {
          movements,
          referrals,
          admissions,
          patients,
          units,
          bedReleases,
          leaveBeds,
          edAccessTargetMinutes: configuration.edAccessTargetMinutes,
          now,
        },
        week,
      ),
    [
      movements,
      referrals,
      admissions,
      patients,
      units,
      bedReleases,
      leaveBeds,
      configuration.edAccessTargetMinutes,
      now,
      week,
    ],
  );
  // D-331: the week before, derived the same way, for the "Last week" figures.
  const lastWeek = useMemo(() => {
    const before = reportWeek(offset + 1, now, dayZero);
    return headlineFigures(
      weeklyOperationsReport(
        {
          movements,
          referrals,
          admissions,
          patients,
          units,
          bedReleases,
          leaveBeds,
          edAccessTargetMinutes: configuration.edAccessTargetMinutes,
          now,
        },
        before,
      ),
      before,
    );
  }, [
    movements,
    referrals,
    admissions,
    patients,
    units,
    bedReleases,
    leaveBeds,
    configuration.edAccessTargetMinutes,
    now,
    offset,
    dayZero,
  ]);
  // Item 48: occupied bed time for this week and the five before it, the same derivation as the week.
  const trend = useMemo(
    () =>
      TREND_STEPS.map((step) => {
        const trendWeek = reportWeek(offset + step, now, dayZero);
        const percent = weeklyOperationsReport(
          {
            movements,
            referrals,
            admissions,
            patients,
            units,
            bedReleases,
            leaveBeds,
            edAccessTargetMinutes: configuration.edAccessTargetMinutes,
            now,
          },
          trendWeek,
        ).occupancy.averagePercent;
        return {
          id: String(trendWeek.offset),
          label: trendLabel(trendWeek, dayZero),
          percent,
          partial: trendWeek.countedEnd < trendWeek.end,
        };
      }),
    [
      movements,
      referrals,
      admissions,
      patients,
      units,
      bedReleases,
      leaveBeds,
      configuration.edAccessTargetMinutes,
      now,
      offset,
      dayZero,
    ],
  );
  // Item 5: delayed bed days by reason, the desk's own wards, over the counted week.
  const delayedReasons = useMemo(
    () =>
      delayedBedDaysByReason(
        admissions,
        units.map((unit) => unit.id),
        { from: week.start, to: week.countedEnd },
      ),
    [admissions, units, week],
  );

  // Feature 29 (Josh, 9 Nov 2026): stays arriving in the week that carry the 28 day readmission flag.
  const readmissions = useMemo(
    () =>
      readmissionsArrivedIn(
        admissions.filter((admission) => units.some((unit) => unit.id === admission.unitId)),
        movements,
        createReadmissionIndex({ admissions, patients, referrals, movements, units: state.units }),
        week.start,
        week.countedEnd,
      ),
    [admissions, patients, referrals, movements, units, state.units, week],
  );

  // 42a (Josh approved 4 Dec 2026): discharge-to-ready time for beds marked ready in the week.
  const turnaround = useMemo(
    () => bedTurnaround(bedReleases, new Set(units.map((unit) => unit.id)), week.start, week.countedEnd),
    [bedReleases, units, week],
  );

  return (
    <WeeklyReportView
      offset={offset}
      setOffset={setOffset}
      week={week}
      report={report}
      lastWeek={lastWeek}
      trend={trend}
      dayZero={dayZero}
      now={now}
      paused={paused}
      togglePause={togglePause}
      configuration={configuration}
      readmissions={readmissions}
      turnaround={turnaround}
      heatmap={(isPhone) => (
        // Feature 42 (Josh, 9 Nov 2026): bed days lost to delayed discharge, ward by day.
        <WeeklyDelayHeatmap
          units={units}
          admissions={admissions}
          bedReleases={bedReleases}
          week={week}
          now={now}
          dayZero={dayZero}
          isPhone={isPhone}
          // Pressure this week counts every stay in view, so it is compared only when the grid's
          // wards are all of them; a scoped desk's grid covers its own wards alone.
          pressureBedDays={units.length === state.units.length ? report.delayedDischarge.bedDays : undefined}
        />
      )}
      admissionLabel={(movementId) =>
        admissions.find((admission) => admission.movementId === movementId)?.id ?? "Not yet admitted"
      }
      pilot={pilot}
      delayedReasons={
        <>
          <OutOfAreaReasonsCard outOfArea={report.outOfArea} />
          <DelayedReasonsCard
            data={delayedReasons}
            wardName={(unitId) => units.find((unit) => unit.id === unitId)?.name ?? unitId}
          />
        </>
      }
    />
  );
}

function WeeklyReportView({
  offset,
  setOffset,
  week,
  report,
  lastWeek,
  pilot,
  exampleJourneysLeftOut = false,
  dayZero,
  now,
  paused,
  togglePause,
  admissionLabel,
  scopeLabel,
  readmissions,
  turnaround,
  heatmap,
  delayedReasons,
  configuration,
  trend,
}: WeekPicker & {
  delayedReasons?: ReactNode;
  /** The settings behind these figures: held with them while paused (M123). */
  configuration: WardConfiguration | null;
  week: ReportWeek;
  report: WeeklyViewReport;
  /** D-331: the week before this one, same derivation; absent when none can be shown. */
  lastWeek?: LastWeek;
  pilot: WeeklyPilot;
  /** R2-40-07: other desks' step times include the replayed example journeys; these do not. */
  exampleJourneysLeftOut?: boolean;
  dayZero: Date;
  now: Instant;
  paused: boolean;
  togglePause: (() => void) | null;
  admissionLabel?: (movementId: string) => string;
  scopeLabel?: string;
  /** Feature 29. R2-40-01: the executive's counts arrive with small numbers already hidden. */
  readmissions?: { arrivals: number | string; readmitted: number | string };
  /** 42a: operational desks only. */
  turnaround?: BedTurnaround;
  heatmap?: (isPhone: boolean) => ReactNode;
  /** Item 48: occupied bed time for this week and the five before it, oldest first. */
  trend?: readonly TrendWeek[];
}) {
  const zone = useClockZoneLabel();
  const shellPlace = useWardShellPublic()?.placeLabel;
  const isPhone = useIsPhone();
  const printing = usePrinting();
  const figures = usePilotFigures(pilot);
  // REG-299: a week with no new long wait can still have people waiting, so the current count sits beside it.
  const waitingNow =
    figures.now.waitingOver24h === undefined
      ? undefined
      : `${figures.now.waitingOver24h} waiting over ${LONG_WAIT_MINUTES / 60} h now`;
  usePageSettingsConfiguration(configuration);
  const unfinished = week.countedEnd < week.end;
  const rows = report.edWaits.rows;
  // The phone names each ED by its short name (stats-14); the desktop keeps the full name.
  const edLabel = (movement: NonNullable<typeof rows>[number]["movement"]) => {
    const full = originName(movement) ?? movement.originEdId;
    return isPhone ? edShortName(edById(movement.originEdId)) || full : full;
  };
  const longestRow = rows?.reduce<(typeof rows)[number] | undefined>(
    (best, row) => (best && best.waitedMinutes >= row.waitedMinutes ? best : row),
    undefined,
  );
  const longestWait =
    report.edWaits.longestMinutes !== null && report.edWaits.count !== 0
      ? splitDuration(report.edWaits.longestMinutes)
      : "—";

  // Whole hours ("24h") on every device, not "1d 0h" here and "24h" on the phone (UX audit 21 Oct 2026).
  const hoursText = `${Math.round(report.edWaits.targetMinutes / 60)} h`;
  const occupancyText = report.occupancy.averagePercent === null ? "—" : `${report.occupancy.averagePercent}%`;
  const weekRange = `${dateOf(week.start, dayZero)} to ${dateOf(week.end - 1, dayZero)}`;
  const outputMoment = (at: Instant) => formatSheetMoment(at, dayZero, { includeYearAndZone: true, zone });
  // Expected dates set after the week began leave the week only partly measured (audit stats-11).
  const delayedFrom = report.delayedDischarge.recordedFrom;
  const delayedUnknown = delayedFrom !== null && delayedFrom >= week.countedEnd;
  const delayedUnmeasured = report.delayedDischarge.unmeasuredStays;
  const delayedSkipped =
    !delayedUnknown && delayedUnmeasured !== 0
      ? `${delayedUnmeasured} ${delayedUnmeasured === 1 ? "stay" : "stays"} not counted: ${
          delayedUnmeasured === 1 ? "its date was" : "their dates were"
        } changed after this week.`
      : null;
  const delayedFromNote =
    delayedFrom === null || delayedUnknown
      ? null
      : `Latest expected date set ${dateOf(delayedFrom, dayZero)}. Each stay counts from when its date was set`;
  const delayedNote =
    delayedFromNote && delayedSkipped ? `${delayedFromNote}. ${delayedSkipped}` : (delayedFromNote ?? delayedSkipped);
  const print = () => {
    printPage();
  };
  // Item 48: the printed page's scope and the counts behind its five figures, each already on screen.
  const placeLabel = scopeLabel ?? shellPlace;
  const pressure = report.referralPressure;
  const onePageFacts: OnePageFact[] = [
    {
      id: "longest",
      label: "Longest ED wait",
      value: longestRow
        ? `${longestWait} · ${edShortName(edById(longestRow.movement.originEdId)) || edLabel(longestRow.movement)}`
        : longestWait,
    },
    {
      id: "delayed-people",
      label: "People past their date",
      value: delayedUnknown ? "—" : String(report.delayedDischarge.people),
    },
    {
      id: "in-use",
      label: "Beds in use now",
      value: `${report.occupancy.now.inUse} of ${report.occupancy.now.beds}`,
    },
    ...(pressure
      ? [
          {
            id: "wait-list",
            label: "Put on a wait list",
            value: `${pressure.waitedForBed} ${pressure.waitedForBed === 1 ? "person" : "people"}`,
          },
        ]
      : []),
    // R2-39-05: the count and its reasons on one line, so the parts add up on paper too.
    ...(report.endedSearches
      ? [
          {
            id: "ended-searches",
            label: "Bed searches ended without a bed",
            value: [
              String(report.endedSearches.total),
              ...report.endedSearches.byReason.map((row) => `${row.reason} ${row.count}`),
            ].join(" · "),
          },
        ]
      : []),
  ];
  // Final look (26 Nov 2026): Share at the end of the tabs row, as on Network, Compare and a ward's
  // page. Print the one-page summary is its item, so the hero's own Print button closes up. A phone keeps its
  // own Print under the report, as Network's phone tabs carry no Share.
  const printShared = useShareOutput(
    isPhone ? null : { id: "weekly-print", kind: "print", label: "Print the one-page summary", order: 0, pinned: true },
    print,
  );

  // The title states the week's main fact, as on Capacity and Waiting; with no published time, the page name.
  const arrivalTitle = figures.arrival.minutes === null ? null : figures.arrival.typical;
  // F50: the typical time is said once, in Pilot measures below, so the title names the week, as the
  // phone's does.
  const weekName = offset === -1 ? "This week so far" : offset === 0 ? "Last full week" : "Weekly operations";
  const title = arrivalTitle ? (
    <>
      <SrOnly>Weekly operations, </SrOnly>
      {weekName}
    </>
  ) : (
    "Weekly operations"
  );

  // The week picker: the kit menu with one radio item per week, not the browser's own select (owner
  // polish, 3 Nov 2026). The trigger keeps the short range and the `ward-weekly-week` test id.
  const picker = (
    <Menu
      label="Week"
      className={weekly.weekPick}
      items={WEEK_OFFSETS.map((candidate) => ({
        id: String(candidate),
        label: weekLabel(reportWeek(candidate, now, dayZero), dayZero),
        checkable: "radio" as const,
        checked: candidate === offset,
        onSelect: () => setOffset(candidate),
      }))}
      trigger={(props) => (
        <button
          {...props}
          type="button"
          className={buttonClass({ variant: "onHero", size: "sm" })}
          aria-label={`Week, ${shortRange(week, dayZero)}`}
          data-print-hide
          data-testid="ward-weekly-week"
        >
          <CalendarDays size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>{shortRange(week, dayZero)}</span>
        </button>
      )}
    />
  );

  const printLines = (
    <>
      {/* the exact period and the stamp print on every copy; on screen the band names the week. */}
      <p className={styles.disclosure} data-testid="ward-weekly-period">
        Period: {outputMoment(week.start)} (inclusive) to {outputMoment(week.end)} (exclusive).
        {week.countedEnd < week.end ? <> Counted to {outputMoment(week.countedEnd)} (exclusive).</> : null}
      </p>
      <p className={styles.stamp} data-testid="ward-weekly-range">
        {/* the phone's hero names the week, so its line says only when the report was made. */}
        {isPhone ? null : <>Week: {weekLabel(week, dayZero)} · </>}
        Generated {outputMoment(now)}
      </p>
    </>
  );

  return (
    <div className={styles.page} data-testid="ward-weekly-report" data-ward-design="v6">
      <main id="main-content" className={styles.main} data-testid={isPhone ? "ward-weekly-phone" : undefined}>
        {/* Item 48 (mock-up, round 2): paper carries this one page and the stamp; the full report is on screen. */}
        <WeeklyOnePage
          title={arrivalTitle ? `${arrivalTitle} from referral to arrival` : "Weekly operations"}
          eyebrow={`Weekly summary${placeLabel ? ` · ${placeLabel}` : ""}`}
          week={weekLabel(week, dayZero)}
          figures={onePageFigures({
            unfinished,
            hoursText,
            waitingNow,
            edWaits: report.edWaits.count,
            outOfAreaDays: report.outOfArea.bedDays,
            outOfAreaNotRecorded: notRecordedPeople(report.outOfArea),
            delayedDays: report.delayedDischarge.bedDays,
            delayedUnknown,
            occupancy: occupancyText,
            declined: declinedTotal(report.declines),
            declinedSplit: report.declines,
            last: lastWeek && {
              edWaits: lastWeek.edWaits,
              outOfAreaDays: lastWeek.outOfAreaDays,
              delayedDays: lastWeek.delayedDays,
              occupancy: lastWeek.occupancy,
              declined: lastWeek.declined,
            },
          })}
          trend={occupancyTrend(trend ?? [])}
          trendNote={
            week.countedEnd < week.end
              ? `Hatched column: ${shortRange(week, dayZero)}, so far, counted to ${dateOf(week.countedEnd - 1, dayZero)}.`
              : undefined
          }
          facts={onePageFacts}
          stamp={printLines}
        />
        <div className={weekly.fullReport}>
          <StatisticsHero
            section="weekly"
            now={now}
            eyebrow={
              isPhone ? (
                `Statistics · Weekly report${scopeLabel ? ` · ${scopeLabel}` : ""}`
              ) : (
                <>Weekly report · synthetic demo data{scopeLabel ? ` · ${scopeLabel}` : ""}</>
              )
            }
            title={title}
            soft={scopeLabel}
            titleAction={
              // Design review (27 Nov 2026): the week chip sits on the title line, after the title, so
              // the hero has no chip row holding it alone.
              isPhone ? null : (
                <span className={weekly.titleTools}>
                  {picker}
                  {/* Q198 (Josh, 1 Nov 2026): the report keeps opening on the last full week; when that
                    week has no arrivals to state, one step takes the reader to this week so far. The
                    phone already has its own Last full week / This week so far switch under the hero. */}
                  {offset === 0 && arrivalTitle === null ? (
                    <Button variant="onHero" size="sm" onClick={() => setOffset(-1)} data-testid="ward-weekly-so-far">
                      See this week so far
                    </Button>
                  ) : null}
                </span>
              )
            }
            tools={
              isPhone || printShared ? undefined : (
                <span data-print-hide>
                  <Button
                    variant="onHero"
                    size="sm"
                    icon={Printer}
                    onClick={print}
                    data-testid="ward-weekly-print"
                    title="Print the one-page summary"
                  >
                    Print
                  </Button>
                </span>
              )
            }
            phone={{
              // The week names the page; the typical time is said once, in Pilot measures below.
              title: weekName,
              sub: weekRange,
              stats: (
                <HeroFigures
                  label="Week figures"
                  items={[
                    {
                      id: "ed-waits",
                      // Clinical sitting 26 Dec 2026 (DA-118, Q15): plain, and words set small enough to fit.
                      value:
                        typeof report.edWaits.count === "string" ? (
                          <span className={phoneHero.phoneWords}>{report.edWaits.count}</span>
                        ) : (
                          report.edWaits.count
                        ),
                      word: typeof report.edWaits.count === "string",
                      label: <ShortLabel short={`${hoursText}+ waits`} full={`New ED waits ${hoursText}+`} />,
                      sub: withLast(waitingNow, lastWeek?.edWaits, unfinished),
                    },
                    // Phone review F-26 and F-33: each figure names its unit and what it averages.
                    {
                      id: "out-of-area",
                      value: report.outOfArea.bedDays ?? "Not recorded",
                      label: (
                        <span className={phoneHero.phoneLabel}>
                          <ShortLabel short="Out-of-area days" full="Out of area bed days" />
                        </span>
                      ),
                      sub: withLast(
                        report.outOfArea.notRecorded === 0 ? undefined : outOfAreaSub(report.outOfArea),
                        lastWeek?.outOfAreaDays,
                        unfinished,
                        daysUnit(lastWeek?.outOfAreaDays),
                      ),
                    },
                    {
                      id: "occupancy",
                      value: occupancyText,
                      label: <span className={phoneHero.phoneLabel}>Occupied bed time</span>,
                      sub: withLast(undefined, lastWeek?.occupancy, unfinished),
                    },
                  ]}
                />
              ),
            }}
            // Audit two (#98, #109): the kit figures carry what the old Pressure this week card added,
            // each figure's people count or now-count on its sub line, so the card goes on a desktop.
            stats={
              <HeroFigures
                label="Week figures"
                items={[
                  {
                    id: "ed-waits",
                    value: <span data-testid="ward-weekly-ed-count">{report.edWaits.count}</span>,
                    label: `new ED waits over ${hoursText}`,
                    sub: withLast(waitingNow, lastWeek?.edWaits, unfinished),
                  },
                  {
                    id: "out-of-area",
                    value: <span data-testid="ward-weekly-ooa-days">{report.outOfArea.bedDays ?? "Not recorded"}</span>,
                    unit: report.outOfArea.bedDays === null ? undefined : <>&thinsp;days</>,
                    label: "out of area",
                    sub: withLast(
                      outOfAreaSub(report.outOfArea),
                      lastWeek?.outOfAreaDays,
                      unfinished,
                      daysUnit(lastWeek?.outOfAreaDays),
                    ),
                  },
                  // "not enough history" is said in the label, never set as a big figure.
                  delayedUnknown
                    ? {
                        id: "delayed",
                        value: <span data-testid="ward-weekly-delayed-days">—</span>,
                        label: "delayed discharge",
                        sub: withLast(
                          "not enough history yet",
                          lastWeek?.delayedDays,
                          unfinished,
                          daysUnit(lastWeek?.delayedDays),
                        ),
                      }
                    : {
                        id: "delayed",
                        value: <span data-testid="ward-weekly-delayed-days">{report.delayedDischarge.bedDays}</span>,
                        unit: <>&thinsp;days</>,
                        label: "delayed discharge",
                        sub: withLast(
                          peopleSub(report.delayedDischarge.people),
                          lastWeek?.delayedDays,
                          unfinished,
                          daysUnit(lastWeek?.delayedDays),
                        ),
                      },
                  {
                    id: "occupancy",
                    value: <span data-testid="ward-weekly-occupancy">{occupancyText}</span>,
                    label: "occupied bed time",
                    sub: withLast(
                      `${report.occupancy.now.inUse} of ${report.occupancy.now.beds} in use now`,
                      lastWeek?.occupancy,
                      unfinished,
                    ),
                  },
                ]}
              />
            }
            paused={paused}
            onTogglePause={togglePause ?? undefined}
          />
          <WeeklyBody
            isPhone={isPhone}
            pilot={figures}
            exampleJourneysLeftOut={exampleJourneysLeftOut}
            targetText={hoursText}
            edWaits={{
              count: report.edWaits.count,
              longest: longestWait,
              longestEd: longestRow ? edLabel(longestRow.movement) : undefined,
              waitedTo: `Waited to ${dateOf(week.countedEnd - 1, dayZero)}`,
              rows: rows?.map((row) => ({
                id: row.movement.id,
                admission: admissionLabel?.(row.movement.id),
                ed: edLabel(row.movement) ?? "Emergency department",
                opened: printing
                  ? formatSheetMoment(row.movement.openedAt, dayZero)
                  : formatDatedMoment(row.movement.openedAt, dayZero),
                waited: splitDuration(row.waitedMinutes),
                stillWaiting: row.stillWaiting,
              })),
            }}
            outOfArea={{
              bedDays: report.outOfArea.bedDays,
              people: report.outOfArea.people,
              notRecorded: notRecordedPeople(report.outOfArea),
              meta: OUT_OF_AREA_META,
            }}
            delayed={{
              bedDays: report.delayedDischarge.bedDays,
              people: report.delayedDischarge.people,
              unknown: delayedUnknown,
              note: delayedNote,
            }}
            occupancy={{
              percent: occupancyText,
              value: report.occupancy.averagePercent,
              inUse: report.occupancy.now.inUse,
              beds: report.occupancy.now.beds,
              bedDays: report.occupancy.occupiedBedDays,
              definition: OCCUPIED_TIME_DEFINITION,
            }}
            referralPressure={
              report.referralPressure && {
                waited: report.referralPressure.waitedForBed,
                onListsNow: report.referralPressure.onWaitListsNow,
                typicalToBed:
                  report.referralPressure.acceptedToBed.medianMinutes === null
                    ? "—"
                    : splitDuration(report.referralPressure.acceptedToBed.medianMinutes),
                arrived: report.referralPressure.acceptedToBed.arrived,
              }
            }
            endedSearches={report.endedSearches}
            declines={report.declines}
            overrides={report.overrides}
            waitingHref={WAITING_HREF}
            week={{ value: String(offset), onChange: (next) => setOffset(Number(next)) }}
            onPrint={print}
            printLines={null}
            readmissions={readmissions}
            turnaround={turnaround}
            heatmap={heatmap?.(isPhone)}
            delayedReasons={delayedReasons}
          />
        </div>
        {/* M123: on paper the shell's print footer carries the same line, so paper shows it once. */}
        <div data-print-hide>
          <LocalSettingsNote
            className={styles.disclosure}
            testId="ward-weekly-local-settings"
            configuration={configuration}
          />
        </div>
        <WardPrototypeFooter testId="ward-weekly-footer" note="Synthetic data" />
      </main>
    </div>
  );
}
