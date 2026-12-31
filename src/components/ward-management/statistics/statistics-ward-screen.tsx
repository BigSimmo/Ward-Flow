"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, Download, Search, Users } from "lucide-react";

import {
  BarList,
  Button,
  Card,
  CardBody,
  CardHead,
  ColumnChart,
  Segmented,
  durMinutes,
  SrOnly,
  StatusGlyph,
  TextInput,
  ShowMoreRow,
  tableClasses,
  useIsPhone,
  Units,
} from "@/components/wf";
import { useCanOpenHref, useStatisticsCounts } from "@/components/ward-management/shell/ward-access";
import {
  cannotBeFormed,
  measured,
  figureText,
  isUnmeasured,
} from "@/components/ward-management/statistics/statistics-absence";
import { dischargeDateCoverage } from "@/components/ward-management/statistics/statistics-ward-discharge-dates";
import { readyNotYetGone } from "@/components/ward-management/statistics/statistics-ward-ready";
import { wardReferralTally } from "@/components/ward-management/statistics/statistics-ward-referrals";
import {
  statisticsSectionById,
  WARD_STAY_CARD_ID as STAY_CARD_ID,
} from "@/components/ward-management/statistics/statistics-sections";
// D-91: the one unit finder, on the Summary page. It still lives with the Statistics mock-up until
// that page is built; repoint this import then.
import { STATISTICS_UNIT_FINDER_HREF } from "./statistics-view-switch";
import { wardStatisticsHref } from "@/components/ward-management/shell/ward-facade";
import { STAY_BANDS, daysInBed, stayBand, type Admission } from "@/components/ward-management/ward-admissions";
import { bedsPendingPreparationToOffer, openBedsNow } from "@/components/ward-management/ward-bed-availability";
import { MINUTES_PER_DAY, dayOf, formatSheetMoment } from "@/components/ward-management/ward-clock";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";
import { SMALL_NUMBER_NOT_SHOWN } from "@/components/ward-management/ward-access-scope";
import { readyBedsNow } from "@/components/ward-management/ward-bed-states";
import { unitCapacity } from "@/components/ward-management/ward-derivations";
import type { LeaveBed, Unit } from "@/components/ward-management/ward-model";
import { siteByCode } from "@/components/ward-management/ward-sites";
import { countStaysAtLongBand, LONG_STAY_BAND_DAYS } from "@/components/ward-management/ward-stranded";
import { medianDays, wardStatistics } from "@/components/ward-management/ward-statistics";

import { HeldUpContextLine, heldUpContext } from "./statistics-held-up-context";
import { StatisticsBedMap, StatisticsBedMapLegend, bedMapCells } from "./statistics-bed-map";
import { PhoneBody, phoneBodyStyles as phone } from "./statistics-phone-parts";
import { dateOf, fromToday, isPastDate, weekdayOf } from "./statistics-dates";
import { downloadCsv } from "./statistics-csv";
import { StatCard, StatisticsPage, useStatisticsLive } from "./statistics-hero";
import { FlushRow, FlushStack } from "./statistics-layout";
import { occupancyPercent, occupiedBeds } from "./statistics-occupancy";
import {
  countInSentence,
  ExecutiveStatisticsUnavailable,
  statisticsCountText,
  exactStatisticsCount,
  sumStatisticsCounts,
  type StatisticsCount,
  PeopleNotListed,
  withheldBar,
} from "./statistics-small-numbers";
import styles from "./statistics-v6.module.css";
import { ReferralsCard } from "./statistics-ward-cards";
import { CompactBedMap } from "./statistics-ward-compact-bed-map";
import { ROSTER_FIRST_ROWS, WardPhone, rosterStatus, stayDaysOf } from "./statistics-ward-phone";
import { voluntaryAbsenceIds } from "@/components/ward-management/ward-absence-words";
import ward from "./statistics-ward.module.css";
import { useShareOutput } from "./statistics-share";
import { wardStatisticsTop, type WardStayStrip } from "./statistics-ward-top";
import { useStatisticsSamples } from "./statistics-samples";
import { useShareMenuHosted } from "./statistics-share";
import { shortSiteName } from "./statistics-screen-parts";

import { useExecutiveStatistics, useExecutiveStatisticsControl } from "./executive-statistics-context";
import { useEffectiveWardAccess } from "../shell/ward-access-store";
import type { WardDetailModel, ReadyView } from "./statistics-wards-index";
import { useShowAll } from "@/components/ward-management/use-printing";

type WardSlots = {
  phone: ReactNode;
  bedMap: ReactNode;
  stay: ReactNode;
  roster: ReactNode;
  /** The phone page-top Length of stay strip (see `wardStatisticsTop`). */
  stayStrip?: WardStayStrip;
};
const exact = exactStatisticsCount;
const positive = (count: StatisticsCount) => exact(count) !== 0;
const share = (numerator: StatisticsCount, denominator: StatisticsCount) => {
  const n = exact(numerator),
    d = exact(denominator);
  return n === null || d === null
    ? cannotBeFormed("not shown")
    : d === 0
      ? cannotBeFormed("no patients on this ward to divide by")
      : measured(Math.round((n / d) * 1000) / 10);
};
export function StatisticsWardScreen(props: { unitId: string; units?: Unit[]; admissions?: Admission[] }) {
  const control = useExecutiveStatisticsControl();
  const access = useEffectiveWardAccess();
  return control.executive || access.role === "executive" ? (
    <ExecutiveWardScreen unitId={props.unitId} />
  ) : (
    <OperationalWardScreen {...props} />
  );
}
function ExecutiveWardScreen({ unitId }: { unitId: string }) {
  const data = useExecutiveStatistics();
  const control = useExecutiveStatisticsControl();
  const item = data?.wards.find((ward) => ward.id === unitId);
  if (!data || !item) return <ExecutiveStatisticsUnavailable />;
  const unit = {
    id: item.id,
    name: item.name,
    siteCode: item.siteCode,
    beds: item.beds.total,
    cohort: item.cohort,
    lockedBeds: item.lockedBeds,
    authorised: item.authorised,
  };
  const ready =
    item.readyToLeave.state === "measured" && item.readyToLeave.total !== null
      ? {
          tallies: item.readyToLeave.byReason,
          total: item.readyToLeave.total,
          population: item.current,
          vocabularySize: item.readyToLeave.byReason.length,
          shareOfWard: share(item.readyToLeave.total, item.current),
        }
      : null;
  const population = sumStatisticsCounts([item.dischargeDates.withDate, item.dischargeDates.withoutDate]);
  const aggregate = { counts: item.bedMapCounts, unplacedRecords: item.unplacedBedMapRecords };
  const model: WardDetailModel = {
    unit,
    openUnits: data.wards.map((ward) => ({
      id: ward.id,
      name: ward.name,
      siteCode: ward.siteCode,
      beds: ward.beds.total,
      cohort: ward.cohort,
      lockedBeds: ward.lockedBeds,
      authorised: ward.authorised,
    })),
    site: data.catalogue.sites.find((site) => site.code === item.siteCode),
    statistics: item.statistics,
    capacity: { available: item.capacityReady },
    pendingPreparation: item.pendingPreparation,
    openBeds: item.openNow,
    emptyBeds: item.empty,
    allocatableBeds: item.allocatable,
    wardOccupancy: { occupied: item.beds.occupied, inUse: item.beds.inUse, pulled: item.beds.pulled },
    occupancyPct: item.beds.total > 0 ? Math.round((item.beds.inUse / item.beds.total) * 100) : 0,
    referrals: item.referrals,
    ready,
    blockedByReasonError: ready === null ? "Statistics are unavailable for this desk." : null,
    dischargeDates: {
      recorded: item.dischargeDates.withDate,
      notRecorded: item.dischargeDates.withoutDate,
      population,
      shareRecorded: share(item.dischargeDates.withDate, population),
    },
    dueByDay: item.dueByDay,
    dueThisWeek: item.dueThisWeek,
    oldestPulled: item.oldestPulledMinutes,
    now: data.network.asAt.now,
    dayZero: new Date(data.network.asAt.dayZero),
    canOpen: () => true,
    paused: control.paused,
    togglePause: control.togglePause,
    countsOnly: true,
  };
  const stay = (onPhone: boolean) => (
    <StayCard
      bands={item.stayBands.map((band) => ({ band: { id: band.id, label: band.label }, count: band.count }))}
      unrecorded={item.unrecordedStay}
      averageStay={item.statistics.averageCompletedStayDays}
      longStays={item.statistics.longStays}
      onPhone={onPhone}
    />
  );
  return (
    <WardDetailView
      model={model}
      slots={{
        phone: (
          <PhoneBody testId="ward-statistics-ward-phone">
            <div className={phone.bedCard} data-testid="ward-statistics-ward-phone-beds">
              <StatisticsBedMap aggregate={aggregate} wardName={item.name} />
              <StatisticsBedMapLegend counts={aggregate.counts} />
            </div>
            <PeopleNotListed testId="ward-statistics-ward-phone-not-listed" />
            {stay(true)}
          </PhoneBody>
        ),
        bedMap: (
          <>
            <StatisticsBedMapLegend counts={aggregate.counts} />
            <StatisticsBedMap aggregate={aggregate} wardName={item.name} />
          </>
        ),
        stay: stay(false),
        roster: <PeopleNotListed testId="ward-statistics-ward-roster-not-listed" />,
        stayStrip: { bands: item.stayBands.map((band) => ({ id: band.id, label: band.label, count: band.count })) },
      }}
    />
  );
}

/**
 * ONE WARD IN DETAIL — the per-ward statistics page.
 *
 * ⚠️ **AN ID THAT RESOLVES TO NOTHING GETS A PAGE THAT SAYS SO.** Not a crash, and — worse — not an
 * empty shell that looks like a ward with no data: "this ward has nothing to show" and "there is no
 * such ward" would render identically. This screen never falls back to a different unit, and it
 * says which id it could not resolve.
 *
 * ⚠️ **AN UNMEASURABLE AVERAGE IS LEFT OFF THE PAGE, NEVER SHOWN AS A NOUGHT.** Counts are counts
 * and show their noughts; an average with nothing to average is absent.
 *
 * **Each figure is drawn once for the eye and said once in words.** The tiles and bar lists are
 * hidden from assistive technology and a sentence beside them carries the same figure, so a
 * screen reader hears "2 admissions on this ward carry a blocker" rather than a bare "2".
 *
 * **The unit comes from the provider's live `units`**, never from `unitById()`, which is what
 * `tests/ward-flow-single-source.test.ts` requires of every screen.
 */
function OperationalWardScreen({
  unitId,
  units: unitsOverride,
  admissions: admissionsOverride,
}: {
  unitId: string;
  units?: Unit[];
  admissions?: Admission[];
}) {
  const live = useStatisticsLive();
  const { countsOnly } = useStatisticsCounts();
  const {
    units: liveUnits,
    admissions: liveAdmissions,
    movements,
    referrals: liveReferrals,
    bedReleases,
    leaveBeds,
    patients,
  } = live.state;
  // D-115: a bed named for an open journey or an accepted referral is not Ready on this page either.
  const namedHolds = useMemo(() => [...movements, ...liveReferrals], [movements, liveReferrals]);
  const now = live.now;
  const { dayZero } = live.state;
  const units = unitsOverride ?? liveUnits;
  const admissions = admissionsOverride ?? liveAdmissions;
  const unit = useMemo(() => units.find((candidate) => candidate.id === unitId), [units, unitId]);
  const voluntaryIds = useMemo(
    () => voluntaryAbsenceIds(leaveBeds, { admissions, movements, patients }),
    [leaveBeds, admissions, movements, patients],
  );
  // D-80: a ward desk is offered only the wards it may open, and no way to the others.
  const canOpen = useCanOpenHref();
  const openUnits = units.filter((each) => each.id === unitId || canOpen(wardStatisticsHref(each.id)));

  const section = statisticsSectionById("units");
  if (!section) throw new Error("statistics-sections.ts no longer defines the 'units' section");

  const site = useMemo(() => (unit ? siteByCode(unit.siteCode) : undefined), [unit]);
  const statistics = useMemo(() => (unit ? wardStatistics(unit.id, admissions, now) : null), [unit, admissions, now]);
  const capacity = useMemo(
    () =>
      unit
        ? { ...unitCapacity(unit, bedReleases), available: readyBedsNow(unit, admissions, bedReleases, namedHolds) }
        : null,
    [unit, admissions, bedReleases, namedHolds],
  );
  const pendingPreparation = useMemo(
    () => (unit ? bedsPendingPreparationToOffer(unit, bedReleases) : 0),
    [unit, bedReleases],
  );
  const openBeds = useMemo(() => (unit ? openBedsNow(unit, bedReleases) : 0), [unit, bedReleases]);
  const bedMap = useMemo(
    () => (unit ? bedMapCells(unit, admissions, bedReleases, leaveBeds, now, namedHolds) : null),
    [unit, admissions, bedReleases, leaveBeds, now, namedHolds],
  );
  const wardOccupancy = useMemo(
    () => (unit ? occupiedBeds([unit], admissions, bedReleases, leaveBeds) : null),
    [unit, admissions, bedReleases, leaveBeds],
  );
  const occupancyPct = useMemo(() => (wardOccupancy ? occupancyPercent(wardOccupancy) : 0), [wardOccupancy]);
  const referrals = useMemo(() => (unit ? wardReferralTally(movements, unit.id) : null), [movements, unit]);
  const readyResult = useMemo(() => {
    if (!unit) return { ready: null as ReadyView | null, blockedByReasonError: null as string | null };
    try {
      return {
        ready: {
          ...readyNotYetGone(admissions, unit.id),
          context: heldUpContext(
            admissions.filter((admission) => admission.unitId === unit.id),
            now,
          ),
        },
        blockedByReasonError: null,
      };
    } catch (error) {
      return {
        ready: null,
        blockedByReasonError: error instanceof Error ? error.message : String(error),
      };
    }
  }, [admissions, unit, now]);
  const dischargeDates = useMemo(
    () =>
      unit
        ? dischargeDateCoverage(
            admissions.filter((admission) => admission.state !== "pulled"),
            unit.id,
          )
        : null,
    [admissions, unit],
  );
  const current = useMemo(
    () =>
      unit ? admissions.filter((admission) => admission.unitId === unit.id && admission.state !== "departed") : [],
    [admissions, unit],
  );
  const today = dayOf(now);
  const dueByDay = useMemo(
    () =>
      Array.from({ length: 7 }, (_, offset) => ({
        offset,
        count: current.filter(
          (admission) =>
            admission.state !== "pulled" &&
            admission.expectedDischargeAt !== null &&
            dayOf(admission.expectedDischargeAt) === today + offset,
        ).length,
      })),
    [current, today],
  );
  const dueThisWeek = useMemo(() => dueByDay.reduce((sum, day) => sum + day.count, 0), [dueByDay]);
  const oldestPulled = useMemo(
    () =>
      current
        .filter((admission) => admission.state === "pulled" && admission.pulledAt !== null && admission.pulledAt <= now)
        .reduce<number | null>((oldest, admission) => {
          const waited = now - (admission.pulledAt ?? now);
          return oldest === null || waited > oldest ? waited : oldest;
        }, null),
    [current, now],
  );

  if (!unit || !statistics || !capacity || !bedMap || !wardOccupancy || !referrals || !dischargeDates) {
    return (
      <StatisticsPage
        section={section}
        navSection="ward"
        testId="ward-statistics-ward-screen"
        title="Ward not found"
        eyebrowLabel="Ward statistics"
        now={now}
        paused={live.paused}
        onTogglePause={live.togglePause}
      >
        <StatCard title="No such ward">
          <CardBody className={styles.bodyStack}>
            <p data-testid="ward-statistics-ward-unresolved">
              No ward has the id <code className={ward.unresolvedId}>{unitId}</code>.
            </p>
            <p>
              <Link href={STATISTICS_UNIT_FINDER_HREF} data-testid="ward-statistics-ward-chooser-link">
                Choose a ward with Open a unit
              </Link>{" "}
              to reach one that does exist.
            </p>
          </CardBody>
        </StatCard>
      </StatisticsPage>
    );
  }

  const stay = (onPhone: boolean) => (
    <StayCard
      bands={STAY_BANDS.map((band) => ({
        band,
        count: current.filter((admission) => stayBand(admission, now)?.id === band.id).length,
      }))}
      unrecorded={current.filter((admission) => stayBand(admission, now) === null).length}
      averageStay={statistics.averageCompletedStayDays}
      longStays={statistics.longStays}
      inBedDays={current.flatMap((admission) => {
        const days = daysInBed(admission, now);
        return days === null ? [] : [days];
      })}
      onPhone={onPhone}
    />
  );
  return (
    <WardDetailView
      model={{
        unit,
        canOpen,
        openUnits,
        site,
        statistics,
        capacity,
        pendingPreparation,
        openBeds,
        emptyBeds: unit.empty.value,
        allocatableBeds: unit.allocatable.value,
        wardOccupancy,
        occupancyPct,
        referrals,
        ...readyResult,
        dischargeDates,
        dueByDay,
        dueThisWeek,
        oldestPulled,
        now,
        dayZero,
        paused: live.paused,
        togglePause: live.togglePause,
        countsOnly,
      }}
      slots={{
        phone: (
          <WardPhone
            unit={unit}
            map={bedMap}
            current={current}
            now={now}
            dayZero={dayZero}
            leaveBeds={leaveBeds}
            voluntaryIds={voluntaryIds}
            stay={stay(true)}
          />
        ),
        // Final round (31 Oct 2026): the compact map carries its own legend, with the swatches of
        // its state fills (statistics-unit-bed-map.tsx), so the app's legend is not drawn above it.
        bedMap: <CompactBedMap map={bedMap} wardName={unit.name} />,
        stay: stay(false),
        roster: (
          <Roster
            unit={unit}
            current={current}
            now={now}
            dayZero={dayZero}
            leaveBeds={leaveBeds}
            voluntaryIds={voluntaryIds}
          />
        ),
        stayStrip: {
          bands: STAY_BANDS.map((band) => ({
            id: band.id,
            label: band.label,
            count: current.filter((admission) => stayBand(admission, now)?.id === band.id).length,
          })),
          inBedDays: current.flatMap((admission) => {
            const days = daysInBed(admission, now);
            return days === null ? [] : [days];
          }),
        },
      }}
    />
  );
}
function WardDetailView({ model, slots }: { model: WardDetailModel; slots: WardSlots }) {
  const {
    unit,
    site,
    statistics,
    capacity,
    wardOccupancy,
    occupancyPct,
    referrals,
    ready,
    blockedByReasonError,
    dischargeDates,
    dueByDay,
    dueThisWeek,
    now,
    dayZero,
    paused,
    togglePause,
    countsOnly,
  } = model;
  const section = statisticsSectionById("units")!;
  const isPhone = useIsPhone();
  // Role view (nurse in charge), D-80: the ward desk's Statistics is this page, as counts.
  const wardDesk = useEffectiveWardAccess().role === "ward";
  const samples = useStatisticsSamples();
  const shareHosted = useShareMenuHosted();
  const small = statisticsCountText;
  const parts = (counts: StatisticsCount[]) => counts.map((count) => small(count));
  const headlineTotal = ready === null ? statistics.readyToLeaveCannot : ready.total;
  const cohortLabel = unit.cohort === "Adult" ? (unit.lockedBeds > 0 ? "Adult locked" : "Adult open") : unit.cohort;
  const averageStay = statistics.averageCompletedStayDays;

  // Executive desk: a count of people under the line is worded, and the parts of a breakdown whose
  // total is on screen are hidden together (`useStatisticsCounts`). Beds and bed states stay exact.
  const dueShown = parts(dueByDay.map((day) => day.count));
  const [datedShown = 0, undatedShown = 0] = parts([dischargeDates.recorded, dischargeDates.notRecorded]);
  const outcomes = statistics.dischargeDateOutcomes;
  const [metShown = 0, missedShown = 0] = parts([outcomes.met, outcomes.missed]);
  const movedShown = small(outcomes.moved);
  const notJudged = outcomes.moveTimeUnknown ? `${outcomes.moveTimeUnknown} not judged` : null;

  return (
    <StatisticsPage
      section={section}
      navSection="ward"
      slug={unit.id}
      testId="ward-statistics-ward-screen"
      title={unit.name}
      top={wardStatisticsTop({
        model,
        isPhone,
        wardDesk,
        cohortLabel,
        siteLabel: site ? (isPhone ? unit.siteCode : shortSiteName(site.name)) : "Hospital not recorded",
        dueThisWeekText: small(dueThisWeek),
        stayStrip: slots.stayStrip,
        samples,
        shareHosted,
      })}
      eyebrowLabel="Ward statistics"
      eyebrowDetail={
        <span data-testid="ward-statistics-ward-identity">
          <span data-testid="ward-statistics-ward-site">{site?.name ?? "Hospital not recorded"}</span>
          {` · ${cohortLabel}`}
        </span>
      }
      now={now}
      paused={paused}
      onTogglePause={togglePause ?? undefined}
      exportFigures={{
        stem: unit.id,
        scope: unit.name,
        figures: () => [
          ["Beds", unit.beds],
          ["Occupied", wardOccupancy.occupied],
          ["In use (occupied or pulled)", wardOccupancy.inUse],
          ["Occupancy percent (occupied or pulled)", occupancyPct],
          ["Pulled, not arrived", wardOccupancy.pulled],
          ["Ready", capacity.available],
          ["Average completed stay, days", averageStay ?? "none"],
          ["Stay so far, median, days", statistics.medianStaySoFarDays ?? "none"],
          ["Discharges due, 7 days", small(dueThisWeek)],
        ],
      }}
    >
      {isPhone ? (
        slots.phone
      ) : (
        <>
          {/* The bed map, length of stay and the discharge barriers on the left. The coordinator's page sets
              referrals beside length of stay and keeps Beds now, Discharge planning and Expected discharges
              on the right (Josh, 30 Oct 2026: referrals at the column's foot stretched into blank space).
              ROLE BRANCH (ward): Beds now's figures are in the hero, so the right column is Discharge
              planning, Expected discharges and Referrals, and both columns end near one height. */}
          <FlushRow layout="lead2" data-testid="ward-statistics-ward-measures">
            <FlushStack>
              {/* Audit two (#100): the Beds now card folds in here for the coordinator. Its four counts
                  are one line in the map's head and the oldest pulled bed is the map's foot line, so
                  Discharges is the right column's one card and stretches to end level. The ward desk
                  has these in its hero. */}
              <StatCard
                title="Bed map"
                meta={
                  wardDesk ? (
                    `${unit.beds} beds`
                  ) : (
                    <span data-testid="ward-statistics-ward-beds-now">
                      {`${unit.beds} beds · `}
                      <span data-testid="ward-stat-capacity-empty">{model.emptyBeds}</span>
                      {" empty · "}
                      <span data-testid="ward-stat-capacity-allocatable">{model.allocatableBeds}</span>
                      {" allocatable · "}
                      {model.openBeds}
                      {" open · "}
                      <span data-testid="ward-stat-capacity-pending-preparation">{model.pendingPreparation}</span>
                      {" pending"}
                    </span>
                  )
                }
                className={ward.tightHead}
                id="ward-bed-map"
                data-testid="ward-statistics-ward-bed-map-card"
              >
                <CardBody className={styles.bodyStack}>
                  {slots.bedMap}
                  {wardDesk || model.oldestPulled === null ? null : (
                    <p className={ward.factLine}>
                      <span className={styles.flagged}>
                        <StatusGlyph tone="warning" size={9} />
                        Oldest pulled bed
                      </span>
                      <span>
                        <b>
                          <Units>{durMinutes(model.oldestPulled)}</Units>
                        </b>{" "}
                        not arrived
                      </span>
                    </p>
                  )}
                </CardBody>
              </StatCard>
              {/* Simplification mock-up (26 Nov 2026): Length of stay takes the column's width under the
                  bed map on the ward desk. Design review (27 Nov 2026): for the coordinator, Discharges ends
                  level with the Bed map and Length of stay spans both columns below, so the Discharges
                  card has no blank lower half. */}
              {wardDesk ? slots.stay : null}
            </FlushStack>

            <FlushStack>
              {/* Simplification mock-up (26 Nov 2026): Discharge planning, Expected discharges and
                  Discharges held up are one Discharges card with three views. */}
              <DischargesCard
                planning={
                  <>
                    <dl className={styles.figures} data-testid="ward-stat-discharge-date-coverage">
                      <div className={styles.figure}>
                        <dd className={styles.figureValue} data-testid="ward-stat-discharge-date-recorded">
                          {datedShown}
                        </dd>
                        <dt className={styles.figureLabel}>With a date</dt>
                      </div>
                      <div className={styles.figure}>
                        <dd className={styles.figureValue} data-testid="ward-stat-discharge-date-not-recorded">
                          {undatedShown}
                        </dd>
                        <dt className={styles.figureLabel}>
                          {positive(dischargeDates.notRecorded) ? <StatusGlyph tone="warning" size={9} /> : null}
                          No date
                        </dt>
                      </div>
                      <div className={styles.figure}>
                        <dd
                          className={styles.figureValue}
                          data-testid="ward-stat-discharge-date-share"
                          data-unmeasured={isUnmeasured(dischargeDates.shareRecorded) ? "" : undefined}
                        >
                          {typeof datedShown === "string" || typeof undatedShown === "string" ? (
                            // A share beside its total would give a hidden part away.
                            <>{SMALL_NUMBER_NOT_SHOWN}</>
                          ) : dischargeDates.shareRecorded.kind === "measured" ? (
                            <>
                              {figureText(dischargeDates.shareRecorded)}%
                              <small className={ward.figureSub}>Of {small(dischargeDates.population)} here</small>
                            </>
                          ) : (
                            <>
                              <span aria-hidden="true">none</span>
                              <SrOnly>{`No share can be stated, ${figureText(dischargeDates.shareRecorded)}.`}</SrOnly>
                            </>
                          )}
                        </dd>
                        <dt className={styles.figureLabel}>Share with a date</dt>
                      </div>
                    </dl>
                    <div data-testid="ward-stat-discharge-outcomes">
                      <SrOnly>
                        {exact(outcomes.consideredCount) === 0 ? (
                          <>No discharge outcome can be judged yet.</>
                        ) : (
                          <>
                            Of {small(outcomes.consideredCount)} whose date can be judged, written down and the person
                            has since left, {said(metShown)} met and {said(missedShown)} missed.
                          </>
                        )}{" "}
                        {notJudged ? <>{notJudged}, as when the date moved is not recorded. </> : null}
                        {exact(outcomes.moved) === 0 ? (
                          <>No admission on this ward has had its discharge date revised.</>
                        ) : (
                          <>
                            Separately, {movedShown}{" "}
                            {movedShown === 1 ? "admission on this ward has" : "admissions on this ward have"} had a
                            discharge date revised at least once.
                          </>
                        )}
                      </SrOnly>
                      <div className={styles.tiles} aria-hidden="true">
                        <div className={styles.tile}>
                          <span className={styles.tileLabel}>Dates met</span>
                          <span className={styles.tileValue}>
                            {exact(outcomes.consideredCount) === 0
                              ? "none judged"
                              : `${metShown} of ${small(outcomes.consideredCount)}`}
                          </span>
                          {notJudged ? <span className={styles.tileLabel}>{notJudged}</span> : null}
                        </div>
                        <div className={styles.tile}>
                          <span className={styles.tileLabel}>Revised</span>
                          <span className={styles.tileValue}>{movedShown}</span>
                        </div>
                        <div className={styles.tile}>
                          <span className={styles.tileLabel}>Ready, not gone</span>
                          <span className={styles.tileValue}>{small(headlineTotal)}</span>
                        </div>
                      </div>
                    </div>
                  </>
                }
                byDay={
                  <>
                    {wardDesk ? (
                      // Role view (nurse in charge): Due out leaves the hero, so its count heads the chart.
                      <p className={ward.headFigure}>
                        <b>{small(dueThisWeek)}</b> due in the next 7 days
                      </p>
                    ) : (
                      <p className={ward.headFigure}>Next 7 days</p>
                    )}
                    <ColumnChart
                      height={200}
                      label="Expected discharges by day, next 7 days"
                      columns={dueByDay.map((day) => ({
                        id: String(day.offset),
                        label: day.offset === 0 ? "Today" : weekdayOf(now + day.offset * MINUTES_PER_DAY, dayZero),
                        ...withheldBar(exact(day.count) ?? 0, dueShown[day.offset] ?? small(day.count)),
                      }))}
                    />
                  </>
                }
                heldUp={<Barriers ready={ready} error={blockedByReasonError} headlineTotal={headlineTotal} bare />}
              />
              {wardDesk ? <ReferralsCard referrals={referrals} statistics={statistics} halfWidth /> : null}
            </FlushStack>
          </FlushRow>

          {wardDesk ? null : slots.stay}

          {wardDesk ? null : <ReferralsCard referrals={referrals} statistics={statistics} />}

          {/* Role view (nurse in charge), D-80: the ward desk's counts grant lists nobody, so the roster
              card, which would only say so, is left out. Its counts are in the cards above. */}
          {!countsOnly ? (
            <MoreFigures>{slots.roster}</MoreFigures>
          ) : wardDesk ? null : (
            <StatCard title="Admission roster" data-testid="ward-statistics-ward-roster">
              <CardBody>
                <PeopleNotListed testId="ward-statistics-ward-roster-not-listed" />
              </CardBody>
            </StatCard>
          )}
        </>
      )}
    </StatisticsPage>
  );
}

/** A count in a sentence: the shared wording (`countInSentence`, F-55). */
const said = countInSentence;

/** The ward page's day buckets for people in beds now (its "This shift, Stay" chart). */
const STAY_DAY_BUCKETS = [
  { id: "0", label: "0 to 3 days", min: 0, max: 3 },
  { id: "4", label: "4 to 7 days", min: 4, max: 7 },
  { id: "8", label: "8 to 14 days", min: 8, max: 14 },
  { id: "15", label: "15 to 28 days", min: 15, max: 28 },
  { id: "29", label: "29 days or more", min: 29, max: Number.POSITIVE_INFINITY },
] as const;

const dayWord = (days: number) => (days === 1 ? "day" : "days");

/**
 * The ward page's "This shift, Stay" chart (people in beds by days, with the median) moves here
 * (owner polish, 3 Nov 2026), so this one card says it all: how many are in beds now and their
 * median stay, the four stay bands and, where each person's days are known, the day buckets. The
 * average over every stay the ward has had is a different group, so it sits in the Data view, never
 * beside the median. The ward page links to it at `${wardStatisticsHref(unitId)}#${WARD_STAY_CARD_ID}`
 * ("#ward-stay"), on a phone too.
 */
function StayCard({
  bands,
  unrecorded,
  averageStay,
  longStays,
  inBedDays,
  onPhone = false,
}: {
  bands: { band: { id: string; label: string }; count: StatisticsCount }[];
  unrecorded: StatisticsCount;
  averageStay: number | null;
  longStays: StatisticsCount;
  /** Each person in a bed now, their whole days so far. Left out where only counts are released. */
  inBedDays?: readonly number[];
  /** The phone layout: the view switch takes the card's width at 40px. */
  onPhone?: boolean;
}) {
  const [view, setView] = useState<"bands" | "days" | "data">("bands");
  // The bands and the unrecorded add up to the ward's admissions, so they are hidden together.
  const parts = (counts: StatisticsCount[]) => counts.map((count) => statisticsCountText(count));
  const shown = parts([...bands.map((entry) => entry.count), unrecorded]);
  const shownOf = (index: number) => shown[index] ?? statisticsCountText(bands[index]?.count ?? unrecorded);
  const longShown = statisticsCountText(longStays);
  // In beds now: each person's days where known, else the bands' own total when every band is exact.
  const bandTotal = bands.every((entry) => exact(entry.count) !== null)
    ? bands.reduce((sum, entry) => sum + (exact(entry.count) ?? 0), 0)
    : null;
  const inBeds = inBedDays ? inBedDays.length : bandTotal;
  const median = inBedDays ? medianDays(inBedDays) : null;
  // 22a: stays at the 21 day long-stay line, read from the same days as the median.
  const longBand = inBedDays ? countStaysAtLongBand(inBedDays) : null;
  const dayRows =
    inBedDays && inBedDays.length > 0
      ? STAY_DAY_BUCKETS.map((bucket) => ({
          id: bucket.id,
          label: bucket.label,
          value: inBedDays.filter((days) => days >= bucket.min && days <= bucket.max).length,
        }))
      : null;
  const choice = view === "days" && !dayRows ? "bands" : view;
  useEffect(() => {
    // Arriving from the ward page's link: the page fills in after hydration, so the browser's own
    // jump to the anchor can land short. Bring the card in once its frame has settled.
    if (window.location.hash !== `#${STAY_CARD_ID}`) return;
    const frame = window.requestAnimationFrame(() =>
      document.getElementById(STAY_CARD_ID)?.scrollIntoView?.({ block: "start" }),
    );
    return () => window.cancelAnimationFrame(frame);
  }, []);
  return (
    <StatCard
      title="Length of stay"
      meta={inBeds === null ? undefined : <span data-testid="ward-stat-stay-in-beds">{`${inBeds} in beds now`}</span>}
      action={
        <Segmented
          label="Length of stay view"
          className={onPhone ? ward.phoneStaySeg : undefined}
          value={choice}
          onChange={setView}
          items={[
            // Simplification mock-up (26 Nov 2026): Days left; Bands and Table say it (audit two #22:
            // the rows view is always Table).
            { id: "bands" as const, label: "Bands" },
            { id: "data" as const, label: "Table" },
          ]}
        />
      }
      id={STAY_CARD_ID}
      className={ward.tightHead}
      data-testid="statistics-ward-stays-chart"
    >
      <CardBody className={styles.bodyStack}>
        {median === null ? null : (
          <p className={ward.headFigure}>
            Stay so far, median{" "}
            <b data-testid="ward-stat-stay-median">
              {median} {dayWord(median)}
            </b>
            {longBand === null ? null : (
              <>
                {" · "}
                {LONG_STAY_BAND_DAYS} days or more <b data-testid="ward-stat-long-band">{longBand}</b>
              </>
            )}
          </p>
        )}
        {choice === "days" && dayRows ? (
          <BarList
            label="People in beds now by days so far"
            labelWidth="9rem"
            rows={dayRows.map((row) => ({ ...row, display: String(row.value) }))}
          />
        ) : choice === "bands" ? (
          <BarList
            label="Current admissions by stay band"
            labelWidth="9rem"
            rows={bands.map(({ band, count }, index) => ({
              id: band.id,
              label: band.label,
              ...withheldBar(exact(count) ?? 0, shownOf(index)),
              display: String(shownOf(index)),
            }))}
          />
        ) : (
          <div
            className={styles.tableWrap}
            tabIndex={0}
            role="region"
            aria-label="Admission stay bands, scrollable table"
          >
            <table className={`${tableClasses.table} ${styles.table}`}>
              <caption className={styles.srOnly}>Current admissions by stay band</caption>
              <thead>
                <tr>
                  <th scope="col">Stay band</th>
                  <th scope="col" className={styles.num}>
                    Admissions
                  </th>
                </tr>
              </thead>
              <tbody>
                {bands.map(({ band, count }, index) => (
                  <tr key={band.id}>
                    <th scope="row">{band.label}</th>
                    <td className={exact(count) === 0 ? `${styles.num} ${styles.muted}` : styles.num}>
                      {shownOf(index)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {choice === "data" && averageStay !== null ? (
          <p className={ward.note}>
            Average completed stay{" "}
            <b data-testid="ward-stat-length-of-stay">
              {averageStay} {dayWord(averageStay)}
            </b>
          </p>
        ) : null}
        <p className={styles.srOnly} data-testid="ward-stat-long-stays">
          {exact(longStays) === 0 ? (
            <>None. No admission on this ward has passed three months.</>
          ) : (
            <>
              {said(longShown, "admission on this ward has", "admissions on this ward have")} been here longer than
              three months.
            </>
          )}
        </p>
        {positive(unrecorded) ? (
          <p className={ward.note}>
            {said(shownOf(bands.length), "admission has", "admissions have")} no recorded stay
          </p>
        ) : null}
      </CardBody>
    </StatCard>
  );
}

function Barriers({
  ready,
  error,
  headlineTotal,
  bare = false,
}: {
  ready: ReadyView | null;
  error: string | null;
  headlineTotal: StatisticsCount;
  /** The Discharges card's Held up view: the body alone, its switch at the top. */
  bare?: boolean;
}) {
  const [show, setShow] = useState<"blocked" | "all">("blocked");
  // The reasons add up to the blocked total beside them, so they are hidden together.
  const small = statisticsCountText;
  const parts = (counts: StatisticsCount[]) => counts.map((count) => small(count));
  const tallyShown = parts(ready === null ? [] : ready.tallies.map((tally) => tally.count));
  const shownFor = (reason: string) => {
    const index = ready === null ? -1 : ready.tallies.findIndex((tally) => tally.reason === reason);
    return tallyShown[index] ?? small(ready?.tallies[index]?.count ?? 0);
  };
  const total = small(headlineTotal);
  const rows = ready === null ? [] : ready.tallies.filter((tally) => show === "all" || positive(tally.count));
  const shownSwitch =
    ready === null ? null : (
      <Segmented
        label="Discharges held up shown"
        value={show}
        onChange={setShow}
        items={[
          { id: "blocked", label: "Held up" },
          { id: "all", label: `All ${ready.vocabularySize}` },
        ]}
      />
    );
  const body = (
    <section
      className={ward.barriers}
      data-testid="ward-stat-ready-section"
      aria-label="Clinically ready, not yet gone"
    >
      <p className={styles.srOnly} data-testid="ward-stat-ready-blocked">
        <span>Clinically ready, not yet gone</span>{" "}
        {exact(headlineTotal) === 0 ? (
          <>0. No admission on this ward is held up.</>
        ) : (
          <>
            {total} {total === 1 ? "admission" : "admissions"} on this ward that {total === 1 ? "has" : "have"} not
            departed {total === 1 ? "carries" : "carry"} a blocker.
          </>
        )}
      </p>
      <p
        className={ward.readyShare}
        data-testid="ward-stat-ready-share"
        data-unmeasured={ready !== null && isUnmeasured(ready.shareOfWard) ? "" : undefined}
      >
        {ready === null ? (
          <span>Share of the ward unavailable</span>
        ) : typeof total === "string" || typeof small(ready.population) === "string" ? (
          // A share beside the ward's population would give the worded count away.
          <>
            <b>{total}</b> ready, not gone, share {SMALL_NUMBER_NOT_SHOWN}
          </>
        ) : ready.shareOfWard.kind === "measured" ? (
          <>
            <b>{small(headlineTotal)}</b> ready, not gone, <b>{figureText(ready.shareOfWard)}%</b> of the{" "}
            {said(small(ready.population), "patient", "patients")} here
          </>
        ) : (
          <span>No share can be stated, {figureText(ready.shareOfWard)}</span>
        )}
      </p>
      {ready === null ? (
        <p className={ward.note} data-testid="ward-stat-blocked-by-reason-error">
          The blocker breakdown could not be computed for this ward: {error}
        </p>
      ) : (
        <>
          <p className={styles.srOnly} data-testid="ward-stat-blocked-by-reason-population">
            {said(small(ready.total), "discharge held up", "discharges held up")} on this ward, out of{" "}
            {said(small(ready.population), "admission", "admissions")} on this ward that have not departed.
          </p>
          {rows.length === 0 ? (
            <p className={ward.note} aria-hidden="true">
              Nothing held up
            </p>
          ) : (
            <div aria-hidden="true">
              <BarList
                label="Discharges held up"
                labelWidth="12rem"
                rows={rows.map((tally) => ({
                  id: tally.reason,
                  label: tally.reason.replaceAll("_", " "),
                  ...withheldBar(exact(tally.count) ?? 0, shownFor(tally.reason)),
                  display: String(shownFor(tally.reason)),
                }))}
              />
            </div>
          )}
          <ul className={styles.srOnly} data-testid="ward-stat-blocked-by-reason-list">
            {ready.tallies.map((tally) => (
              <li key={tally.reason} data-testid={`ward-stat-blocked-by-reason-${tally.reason}`}>
                {tally.reason}:{" "}
                <span data-testid={`ward-stat-blocked-by-reason-${tally.reason}-count`}>{shownFor(tally.reason)}</span>
              </li>
            ))}
          </ul>
          {ready.context ? <HeldUpContextLine context={ready.context} className={ward.note} /> : null}
        </>
      )}
    </section>
  );
  if (bare)
    return (
      <>
        {shownSwitch ? <div className={ward.viewTools}>{shownSwitch}</div> : null}
        {body}
      </>
    );
  return (
    <StatCard title="Discharges held up" id="ward-barriers" action={shownSwitch}>
      <CardBody className={styles.bodyStack}>{body}</CardBody>
    </StatCard>
  );
}

type DischargeView = "planning" | "day" | "held";

/**
 * Discharges (simplification mock-up, 26 Nov 2026): Discharge planning, Expected discharges by day
 * and Discharges held up as three views of one card. Every view is laid out in the same cell, so the
 * card is as tall as its tallest view and nothing jumps when the view changes.
 */
function DischargesCard({ planning, byDay, heldUp }: { planning: ReactNode; byDay: ReactNode; heldUp: ReactNode }) {
  // Opens on By day, the tallest view (the chart): the card is sized to it so nothing jumps, and the
  // default view fills the card.
  const [view, setView] = useState<DischargeView>("day");
  const views: Array<{ id: DischargeView; label: string; body: ReactNode; anchor: string }> = [
    { id: "day", label: "By day", body: byDay, anchor: "ward-discharges" },
    { id: "planning", label: "Planning", body: planning, anchor: "ward-planning" },
    { id: "held", label: "Held up", body: heldUp, anchor: "ward-barriers" },
  ];
  return (
    <StatCard
      title="Discharges"
      meta={view === "planning" ? "Not yet discharged" : view === "day" ? "Expected, by day" : "Ready, not gone"}
      action={
        <Segmented<DischargeView>
          label="Discharges view"
          value={view}
          onChange={setView}
          items={views.map(({ id, label }) => ({ id, label }))}
        />
      }
      id="ward-discharges-card"
      className={ward.tightHead}
      data-testid="ward-statistics-ward-discharges"
    >
      <CardBody className={ward.viewStack}>
        {views.map((entry) => (
          <div
            key={entry.id}
            id={entry.anchor}
            className={styles.bodyStack}
            data-view={entry.id}
            data-testid={entry.id === "planning" ? "ward-statistics-ward-discharge-planning" : undefined}
            aria-hidden={entry.id === view ? undefined : true}
            inert={entry.id === view ? undefined : true}
            data-shown={entry.id === view ? "" : undefined}
          >
            {entry.body}
          </div>
        ))}
      </CardBody>
    </StatCard>
  );
}

/**
 * More figures (simplification mock-up, 26 Nov 2026): the admission roster folds under one Show more
 * row, closed by default, so the measures above lead the page. It stays mounted while closed, so the
 * page's Share menu keeps its roster CSV.
 */
function MoreFigures({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-label="More figures" className={ward.moreFigures} data-testid="ward-statistics-more-figures">
      {/* A full-width card bar: the title is the button, and its cover makes the whole bar take the
          press; the chevron turns when open. */}
      <Card className={ward.moreBar}>
        <CardHead
          icon={Users}
          title={
            <button
              type="button"
              className={ward.moreButton}
              aria-expanded={open}
              aria-controls="ward-statistics-more-figures-body"
              onClick={() => setOpen((value) => !value)}
              data-testid="ward-statistics-more-figures-toggle"
            >
              More figures
            </button>
          }
          meta="Admission roster, bed by bed"
          action={
            <span className={ward.moreChevron} data-open={open ? "" : undefined} aria-hidden="true">
              <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
            </span>
          }
        />
      </Card>
      <div id="ward-statistics-more-figures-body" hidden={!open}>
        {children}
      </div>
    </section>
  );
}

type RosterFilter = "all" | "no-date" | "long" | "blocked" | "pulled";

const SEX_MARK: Record<string, string> = {
  Female: "F",
  Male: "M",
  "Another term": "Another",
  "Not recorded": "Not recorded",
};

function Roster({
  unit,
  current,
  now,
  dayZero,
  leaveBeds,
  voluntaryIds,
}: {
  unit: Unit;
  current: Admission[];
  now: number;
  dayZero: Date;
  leaveBeds: readonly Pick<LeaveBed, "admissionId" | "absentWithoutLeave" | "expectedReturn">[];
  voluntaryIds: ReadonlySet<string>;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<RosterFilter>("all");
  // Redesign (owner rule): a long roster opens on its first rows, then "Show more".
  const [expanded, setExpanded] = useShowAll();
  const zone = useClockZoneLabel();

  // The admission model records a ward, not a numbered bed: each row is a recorded admission.
  const rows = current.map((admission) => {
    const days = stayDaysOf(admission, now);
    return {
      admission,
      status: rosterStatus(admission, leaveBeds, voluntaryIds, now),
      sex: SEX_MARK[admission.sex] ?? admission.sex.toLowerCase(),
      days,
      long: stayBand(admission, now)?.id === "over-3-months",
    };
  });
  const maxDays = Math.max(1, ...rows.map((row) => row.days ?? 0));
  const counts: Record<RosterFilter, number> = {
    all: rows.length,
    "no-date": rows.filter((row) => row.admission.expectedDischargeAt === null).length,
    long: rows.filter((row) => row.long).length,
    blocked: rows.filter((row) => row.admission.blockReason !== null).length,
    pulled: rows.filter((row) => row.admission.state === "pulled").length,
  };
  const needle = query.trim().toLowerCase();
  const shown = rows.filter((row) => {
    if (filter === "no-date" && row.admission.expectedDischargeAt !== null) return false;
    if (filter === "long" && !row.long) return false;
    if (filter === "blocked" && row.admission.blockReason === null) return false;
    if (filter === "pulled" && row.admission.state !== "pulled") return false;
    if (!needle) return true;
    return `${row.admission.id} ${row.status} ${row.admission.blockReason ?? ""}`.toLowerCase().includes(needle);
  });
  const visible = expanded ? shown : shown.slice(0, ROSTER_FIRST_ROWS);

  function exportCsv() {
    const lines = [
      ["Synthetic admission", "Sex", "Status", "Days in bed", "Expected discharge set", "Held up by", "Date revisions"],
      ...shown.map((row) => [
        row.admission.id,
        row.sex,
        row.status,
        row.days ?? "",
        row.admission.expectedDischargeAt === null ? "No" : "Yes",
        row.admission.blockReason ?? "",
        row.admission.dischargeDateMoves,
      ]),
    ];
    downloadCsv(`bedchart-synthetic-${unit.id}-roster.csv`, lines, {
      asAt: formatSheetMoment(now, dayZero, { includeYearAndZone: true, zone }),
      // Audit 24-7 (CT-15): say a search narrowed the rows, never the typed text itself.
      scope: `${unit.name}; matching roster rows; status filter: ${filter}${needle ? "; search applied" : ""}`,
    });
  }

  // With the hero's figures, the roster CSV is an item of the page's Share menu.
  const csvShared = useShareOutput(
    { id: "ward-roster", kind: "csv", label: "Export roster", order: 1, disabled: shown.length === 0 },
    exportCsv,
  );

  return (
    <StatCard title="Admission roster" aside="Bed numbers not recorded" data-testid="ward-statistics-ward-roster">
      <div className={styles.toolbar}>
        <TextInput
          type="search"
          icon={Search}
          boxClassName={styles.search}
          aria-label="Filter recorded admission roster"
          placeholder="ID or status"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onClear={() => setQuery("")}
        />
        <Segmented
          label="Roster filter"
          value={filter}
          onChange={setFilter}
          items={[
            { id: "all", label: "All", count: counts.all },
            { id: "no-date", label: "No date", count: counts["no-date"] },
            { id: "long", label: "Over 3 months", count: counts.long },
            { id: "blocked", label: "Held up", count: counts.blocked },
            { id: "pulled", label: "Pulled", count: counts.pulled },
          ]}
        />
        <span className={styles.toolbarEnd}>
          <b>{shown.length}</b> of {rows.length}
        </span>
        {csvShared ? null : (
          <Button size="sm" variant="ghost" icon={Download} onClick={exportCsv} disabled={shown.length === 0}>
            CSV
          </Button>
        )}
      </div>
      <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Admission roster, scrollable table">
        <table className={`${tableClasses.table} ${styles.table}`}>
          <caption className={styles.srOnly}>
            Recorded admission roster; numbered bed assignments are not recorded
          </caption>
          <thead>
            <tr>
              <th scope="col">Admission</th>
              <th scope="col">Status</th>
              <th scope="col">Admitted</th>
              <th scope="col" className={styles.num}>
                Length of stay
              </th>
              <th scope="col">Discharge target</th>
              <th scope="col">Held up by</th>
              <th scope="col" className={styles.num}>
                Revised
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr>
                <td colSpan={7} className={styles.muted}>
                  {rows.length === 0 ? "No current admissions recorded" : "No admissions match this search"}
                </td>
              </tr>
            ) : null}
            {visible.map((row) => {
              const { admission } = row;
              return (
                <tr key={admission.id}>
                  <th scope="row">
                    <span className={ward.admissionId}>{admission.id}</span>{" "}
                    <span className={styles.code}>{row.sex}</span>
                  </th>
                  <td>
                    <span className={ward.status}>
                      {admission.state === "pulled" ? <StatusGlyph tone="warning" size={9} /> : null}
                      {row.status === "On leave" ? <StatusGlyph tone="info" size={9} /> : null}
                      {row.status}
                    </span>
                  </td>
                  <td className={admission.arrivedAt === null ? styles.muted : undefined}>
                    {admission.arrivedAt === null ? "Not arrived" : dateOf(admission.arrivedAt, dayZero)}
                  </td>
                  <td className={styles.num}>
                    <span className={styles.occBar}>
                      <span className={styles.occTrack} aria-hidden="true">
                        {row.days === null ? null : (
                          <span className={styles.occFill} style={{ width: `${(row.days / maxDays) * 100}%` }} />
                        )}
                      </span>
                      <span className={row.days === null ? `${styles.occValue} ${styles.muted}` : styles.occValue}>
                        {row.days === null ? "none" : `${row.days}d`}
                      </span>
                    </span>
                  </td>
                  <td>
                    {admission.expectedDischargeAt === null ? (
                      <span className={styles.flagged}>
                        <StatusGlyph tone="warning" size={9} />
                        <span aria-hidden="true">No date</span>
                        <SrOnly>No discharge date set</SrOnly>
                      </span>
                    ) : (
                      <span className={styles.flagged}>
                        {isPastDate(admission.expectedDischargeAt, now) ? (
                          <StatusGlyph tone="warning" size={9} />
                        ) : null}
                        {dateOf(admission.expectedDischargeAt, dayZero)}{" "}
                        <span className={styles.muted}>
                          {fromToday(admission.expectedDischargeAt, now)}
                          {isPastDate(admission.expectedDischargeAt, now) ? ", past date" : ""}
                        </span>
                      </span>
                    )}
                  </td>
                  <td className={admission.blockReason === null ? styles.muted : undefined}>
                    {admission.blockReason ?? "none"}
                  </td>
                  <td className={admission.dischargeDateMoves === 0 ? `${styles.num} ${styles.muted}` : styles.num}>
                    {admission.dischargeDateMoves}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {shown.length > ROSTER_FIRST_ROWS ? (
        <ShowMoreRow expanded={expanded} onClick={() => setExpanded((open) => !open)}>
          {expanded ? "Show fewer" : `Show all ${shown.length}`}
        </ShowMoreRow>
      ) : null}
    </StatCard>
  );
}
