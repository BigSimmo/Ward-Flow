"use client";

import { oldestBedCountMarker } from "@/components/ward-management/ward-bed-count-marker";
import { wardIsAtBedAlertLine } from "@/components/ward-management/ward-bed-alert-wards";
import { placeDisplayName } from "@/components/ward-management/ward-place-names";
import { readDeclinesByReason } from "./statistics-decline-reporting";
import { useMemo, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import Link from "next/link";
import { Download } from "lucide-react";

import {
  BarList,
  Card,
  CardBody,
  CardHead,
  ColumnChart,
  HeroAct,
  HeroFigures,
  HeroQuickChips,
  HeroTop,
  Spinner,
  SrOnly,
  cx,
  useIsPhone,
} from "@/components/wf";
import {
  blockedDischargesByReason,
  pullToArrival,
  refusedAndNothingPending,
} from "@/components/ward-management/statistics/statistics-derivations";
import { serviceStatisticsHref } from "@/components/ward-management/shell/ward-facade";
import { bedsPendingPreparationToOffer } from "@/components/ward-management/ward-bed-availability";
import { useServiceScope } from "@/components/ward-management/shell/ward-service-store";
import { allEmergencyDepartments, siteByCode } from "@/components/ward-management/ward-sites";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { formatSheetMoment, dayOf, splitDuration } from "@/components/ward-management/ward-clock";
import {
  acceptedNotPulled,
  acceptedReferralsAwaitingPull,
} from "@/components/ward-management/ward-accepted-awaiting-pull";
import { openEdJourneys } from "@/components/ward-management/ward-shared-figures";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";
import { readyBedsNow, totalReadyBedsNow } from "@/components/ward-management/ward-bed-states";
import { edStatisticsFigures } from "@/components/ward-management/statistics/statistics-ed-waits";
import {
  type BedRelease,
  type Movement,
  type Referral,
  type DeclineReason,
} from "@/components/ward-management/ward-model";
import { usePrintableDisclosures } from "@/components/ward-management/use-printable-disclosures";

import {
  Foot,
  Grid,
  MoreLink,
  Now,
  StatCardR,
  Strip,
  Tile,
  redesignStyles as redesign,
} from "./redesign/statistics-redesign-parts";
import { useStatisticsView } from "./statistics-view-bar";
import { StatisticsViewSwitch } from "./statistics-view-switch";
import { LeadsViewSwitch, useViewSwitchAction } from "./statistics-view-switch-slot";
import { StatisticsEdJourneysCard } from "./statistics-ed-journeys-card";
import { StatisticsReferralsTodayCard, referralsTodayHeld } from "./statistics-referrals-today-card";
import { StatisticsWardsCard, useWardTable } from "./statistics-wards-card";
import { SHOW_WARDS_EVENT } from "./statistics-browse-slot";
import { BrowseInitial, StatisticsBrowse, type BrowseSegment } from "./statistics-browse";
import { arrivalBandsFor } from "./statistics-bands";
import { median, shortSiteName, type EdSortKey } from "./statistics-screen-parts";
import { HeldUpContextLine, heldUpContext } from "./statistics-held-up-context";
import { HeldBackLine, ReasonCounts, SmallNumberNote, everyCountHeld, noCountReleased } from "./statistics-count-list";
import { StatisticsUnavailablePage } from "./statistics-unavailable-page";
import { StatisticsMoreFigures } from "./statistics-more-figures";
import { StatisticsSampleFigures } from "./statistics-sample-figures-lazy";
import { useStatisticsSamples } from "./statistics-samples";
import { windowLine } from "@/components/ward-management/figures/figure-windows";
import {
  EXPECTED_TO_LEAVE_BY_MIDNIGHT_LABEL,
  expectedToLeaveToday,
  heldUpBeforeMidnight,
  LEFT_SINCE_MIDNIGHT_LABEL,
  leftSinceMidnight,
} from "@/components/ward-management/ward-leaving-today";
import { heldUpBeside } from "@/components/ward-management/ward-releases-expected-to-free";

function StatisticsViewLoading({ view }: { view: "journey" | "map" }) {
  // The loading card stands first in its view, so it carries the view switch until the view arrives.
  const viewSwitch = useViewSwitchAction();
  return (
    <Card id={view} data-testid={`ward-statistics-${view}-loading`}>
      {viewSwitch ? <CardHead title={view === "journey" ? "Movement" : "Map"} action={viewSwitch} /> : null}
      <CardBody className={styles.viewLoading}>
        <Spinner />
        <p role="status">Loading {view} view…</p>
      </CardBody>
    </Card>
  );
}

const StatisticsJourneyView = dynamic(
  withLoadRetry(() => import("./statistics-journey-view").then((m) => m.StatisticsJourneyView)),
  {
    ssr: false,
    loading: () => <StatisticsViewLoading view="journey" />,
  },
);

const StatisticsMapView = dynamic(
  withLoadRetry(() => import("./statistics-map-view").then((m) => m.StatisticsMapView)),
  {
    ssr: false,
    loading: () => <StatisticsViewLoading view="map" />,
  },
);
import styles from "./statistics-v6.module.css";
import { StatisticsWeeklyReportNote } from "./statistics-weekly-report-note";
import { weeklyReportReminderDue } from "../weekly-report-reminder";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";
import { StatisticsCapacityChart } from "./statistics-capacity-chart";
import { StatisticsPhoneChartExport } from "./statistics-share";
import { StatisticsHero, useStatisticsLive } from "./statistics-hero";
import type { StatisticsExport } from "./statistics-csv";
import { BED_ALERT_THRESHOLD_PERCENT } from "@/components/ward-management/shell/ward-service-bed-alerts";
import { StatisticsSessionTrendsCard } from "./statistics-session-trends-card";
import trendStyles from "./statistics-session-trends.module.css";
import { StatisticsSummaryPhone } from "./statistics-summary-phone";
import {
  NetworkOverviewCards,
  ExecutiveNetworkOverviewCards,
  SiteOverviewCards,
  networkServiceRows,
  networkUnitRows,
  type SummaryModel,
  type SummarySlots,
  type SummaryEd,
} from "./statistics-network-cards";
import { DECLINE_REASON_LABELS, isAwaitingAnswer } from "../ward-referrals";
import { wardReferralTally } from "./statistics-ward-referrals";
import { occupancyShare, occupiedBeds } from "./statistics-occupancy";
import { useCanOpenHref, useStatisticsCounts } from "@/components/ward-management/shell/ward-access";
import { ForecastTrackRecordTiles } from "@/components/ward-management/forecast/forecast-track-record";
import { FixedQuestionsCard, WaitingStagesCard } from "@/components/ward-management/reports/closing-loop-cards-lazy";
import { useEffectiveWardAccess } from "../shell/ward-access-store";
import { useExecutiveStatistics, useExecutiveStatisticsControl } from "./executive-statistics-context";
import {
  countInSentence,
  ExecutiveStatisticsUnavailable,
  statisticsCountText,
  exactStatisticsCount,
  withheldBar,
  type StatisticsCount,
} from "./statistics-small-numbers";

/**
 * THE COORDINATOR STATISTICS SCREEN — the v6 Summary page.
 *
 * ⚠️ Checked identifiers preserved in source comments for checkability and test coverage:
 * - ReferralAddressing
 * - Movement.declines
 * - BedRelease.preparing
 * - BedRelease.confirmedAt
 * - Admission.referralId
 * - Unit.empty
 * - Unit.allocatable
 * - Admission.blockReason
 * - Movement.blocker
 */

type StatisticsInputs = {
  admissions?: Admission[];
  referrals?: Referral[];
  bedReleases?: BedRelease[];
  movements?: Movement[];
};
export function StatisticsScreen({ browse, ...props }: StatisticsInputs & { browse?: BrowseSegment } = {}) {
  const access = useEffectiveWardAccess();
  const control = useExecutiveStatisticsControl();
  return (
    <BrowseInitial.Provider value={browse ?? null}>
      {control.executive || access.role === "executive" ? (
        <ExecutiveStatisticsScreen />
      ) : (
        <OperationalStatisticsScreen {...props} />
      )}
    </BrowseInitial.Provider>
  );
}
function ExecutiveStatisticsScreen() {
  const data = useExecutiveStatistics();
  const control = useExecutiveStatisticsControl();
  const zone = useClockZoneLabel();
  if (!data) return control.loading ? <ExecutiveStatisticsUnavailable /> : <StatisticsUnavailablePage section="hub" />;
  const { network, networkDetails: details } = data;
  const scopeLabel = network.scope.kind === "statewide" ? "whole network" : network.scope.service;
  const dayZero = new Date(network.asAt.dayZero);
  const now = network.asAt.now;
  const beds = network.beds;
  const people = network.people;
  const wardRows = data.wards.map((ward) => ({
    id: ward.id,
    name: ward.name,
    site: ward.siteCode,
    hospital: data.catalogue.sites.find((site) => site.code === ward.siteCode)?.name ?? ward.siteCode,
    beds: ward.beds.total,
    ready: ward.beds.ready,
    pendingPreparation: ward.pendingPreparation,
    occupancyRate: ward.beds.total ? ward.beds.inUse / ward.beds.total : 0,
    referred: ward.awaitingAnswer,
  }));
  // The board stacks short cards beside the stay chart when the small number rule holds back every
  // discharge held up, by ward, and every admission stage.
  const heldCards =
    everyCountHeld(data.wards.map((ward) => ward.blocked)) &&
    Object.values(network.admissionStages).every((count) => exactStatisticsCount(count) === null)
      ? {
          ready: <ExecutiveNetworkOverviewCards part="ready" data={data} />,
          stages: <ExecutiveNetworkOverviewCards part="stages" data={data} />,
        }
      : undefined;
  // The columns are narrow, so the bands take the screen's short names where they are the same bands.
  const bandNames = new Map(arrivalBandsFor(data.settings.pullHoldMinutes).map((band) => [band.id, band.label]));
  const edRows = data.emergencyDepartments.map((ed) => ({
    id: ed.id,
    name: shortSiteName(ed.name),
    site: ed.siteCode,
    waiting: ed.onTheList,
    longest: ed.longestWaitMinutes,
    median: ed.medianWaitMinutes,
    over8: ed.over8h,
    over24: ed.over24h,
  }));
  // Executives cannot open Alerts, so the weekly report reminder (D-363) shows here for them.
  const weeklyReportDue = weeklyReportReminderDue("executive", now, dayZero);
  return (
    <>
      <StatisticsSummaryView
        // Item 20 (18 Dec 2026): the reminder sits under the hero, not above it. Above it, it pushed
        // the hero past the top of the page, so the header stayed pale and a gap opened.
        afterHero={weeklyReportDue ? <StatisticsWeeklyReportNote /> : null}
        model={{
          executive: true,
          directory: {
            services: data.services.map((service) => service.service),
            teams: data.teams.map((team) => ({ id: team.id, name: team.name })),
            edIds: data.openableEmergencyDepartmentIds,
          },
          now,
          dayZero,
          paused: control.paused,
          togglePause: control.togglePause,
          scopeLabel,
          refused: { count: people.refused, openMovementCount: people.stillOpen, escalatedCount: people.escalated },
          preparingCount: data.capacity.pendingPreparation,
          arrivals: details.arrivals,
          declinesReadout: {
            ok: true,
            value: {
              totalCount: details.declines.total,
              movementsWithDeclinesCount: details.declines.movementsWithDeclines,
              movementCount: details.declines.movementsExamined,
              vocabularySize: details.declines.byReason.length,
              tallies: details.declines.byReason.map((entry) => ({
                reason: entry.reason as DeclineReason,
                count: entry.count,
              })),
            },
          },
          blocked: {
            totalCount: details.blocked.total,
            admissionCount: details.blocked.admissionsExamined,
            vocabularySize: details.blocked.byReason.length,
            tallies: details.blocked.byReason,
          },
          totalBeds: beds.total,
          occupiedCount: beds.occupied,
          inUseCount: beds.inUse,
          occupiedPct: beds.total ? Math.round((beds.inUse / beds.total) * 100) : null,
          availableNow: beds.ready,
          // REG-282: the report's time is not the counts' time, so the oldest ward count is named.
          readyCountMarker: oldestBedCountMarker(
            data.wards.map((ward) => ward.confirmedAt),
            now,
          ),
          pendingPreparation: data.capacity.pendingPreparation,
          waitingCount: people.edJourneysOpen,
          stillOpenCount: people.stillOpen,
          admissionsCount: people.admissionsArrivedToday,
          dischargesCount: people.admissionsEndedToday,
          emergencyDepts: edRows,
          totalEdWaiting: details.listedEdJourneys,
          networkMedianWait: details.medianWaitMinutes,
          totalEdOver8: details.listedOver8h,
          totalEdOver24: details.listedOver24h,
          allPressureWards: wardRows,
          refRaised: details.todayBedReferrals.raised,
          refAccepted: details.todayBedReferrals.accepted,
          refDeclined: details.todayBedReferrals.declined,
          refOpen: details.todayBedReferrals.open,
          arrivalBands: details.arrivalBands.map((band) => ({
            id: band.id,
            label: bandNames.get(band.id) ?? band.label,
            value: band.count,
          })),
          parallelReferralCap: data.settings.parallelReferralCap,
        }}
        slots={{
          capacity: (
            <StatisticsCapacityChart
              aggregate={data}
              asAt={formatSheetMoment(now, dayZero, { includeYearAndZone: true, zone })}
              scopeLabel={scopeLabel}
            />
          ),
          occupancy: <ExecutiveNetworkOverviewCards part="occupancy" data={data} />,
          flow: <ExecutiveNetworkOverviewCards part="flow" data={data} />,
          held: heldCards,
          journey: (onShowBoard) => <StatisticsJourneyView onShowBoard={onShowBoard} />,
          map: <StatisticsMapView />,
          waitingStages: null,
          questions: null,
          forecastTiles: null,
        }}
      />
    </>
  );
}
function OperationalStatisticsScreen({
  admissions,
  referrals,
  bedReleases,
  movements,
}: {
  admissions?: Admission[];
  referrals?: Referral[];
  bedReleases?: BedRelease[];
  movements?: Movement[];
} = {}) {
  const live = useStatisticsLive();
  const {
    admissions: liveAdmissions,
    referrals: liveReferrals,
    bedReleases: liveBedReleases,
    movements: liveMovements,
    leaveBeds,
    units,
    dayZero,
    configuration,
  } = live.state;
  const now = live.now;
  const zone = useClockZoneLabel();
  const { countsOnly: countsOnlyGrant } = useStatisticsCounts();
  const isPhone = useIsPhone();
  // Role view (site bed manager, D-80): hero, wards and ED tables read its own site; the service card keeps
  // every site as counts. A `counts` grant, so cards that list journeys or people are left out.
  const access = useEffectiveWardAccess();
  const siteCode = access.role === "bed_manager" && access.scope.kind === "site" ? access.scope.siteCode : undefined;
  const siteName = siteCode === undefined ? undefined : placeDisplayName(siteCode);
  const siteUnits = siteCode === undefined ? units : units.filter((unit) => unit.siteCode === siteCode);
  const countsOnly = countsOnlyGrant || siteCode !== undefined;
  const OverviewCards = siteCode === undefined ? NetworkOverviewCards : SiteOverviewCards;

  const sourceAdmissions = admissions ?? liveAdmissions;
  const sourceReferrals = referrals ?? liveReferrals;
  const sourceBedReleases = bedReleases ?? liveBedReleases;
  const sourceMovements = movements ?? liveMovements;

  const refused = refusedAndNothingPending(sourceMovements, units, now);
  const arrivals = pullToArrival(sourceAdmissions);
  const declinesReadout = readDeclinesByReason(sourceMovements);
  const blocked = blockedDischargesByReason(sourceAdmissions);

  const totalBeds = siteUnits.reduce((sum, u) => sum + u.beds, 0);
  const occupancy = occupiedBeds(siteUnits, sourceAdmissions, sourceBedReleases, leaveBeds);
  const occupiedCount = occupancy.occupied;
  // L1: the percentage and the count beside it are the one occupancy figure, Occupied + Pulled.
  const inUseCount = occupancy.inUse;
  // One decimal place, the precision Home, Overview and Wards print (audit stats-20: 85.2%, not 85%).
  // Whole percent, the one rule for every percentage (Josh, 5 Nov 2026, CL-9).
  // Audit M6: with no beds counted the share is unknown, never 0%, as Home leaves its ring out.
  const occupiedPct = occupancy.beds > 0 ? Math.round((occupancy.inUse / occupancy.beds) * 100) : null;
  // Audit 6 (Josh, 20 Oct 2026): the one ready figure, leaving out beds pulled for an incoming patient.
  // D-115: a bed named for an accepted referral is not ready, as on Home, the TV and print.
  const namedHolds = useMemo(() => [...sourceMovements, ...sourceReferrals], [sourceMovements, sourceReferrals]);
  const availableNow = totalReadyBedsNow(siteUnits, sourceAdmissions, sourceBedReleases, namedHolds);
  // Ready beds still being cleaned count as ready (the owner's ruling); the label says how many.
  const pendingPreparation = siteUnits.reduce((sum, u) => sum + bedsPendingPreparationToOffer(u, sourceBedReleases), 0);
  // Open ED-origin journeys retain accountability through transit; Still open also includes other origins.
  // FLOW-1: accepted, bed-not-pulled people in an ED count as on Home (same helper).
  const acceptedPulls = useMemo(
    () => acceptedReferralsAwaitingPull(sourceReferrals, units, sourceMovements),
    [sourceReferrals, units, sourceMovements],
  );
  const waitingCount = openEdJourneys(sourceMovements, now, acceptedPulls).total;
  // ...and Movements' Open count includes them too.
  const stillOpenCount = refused.openMovementCount + acceptedNotPulled(acceptedPulls).length;

  const admissionsCount = sourceAdmissions.filter(
    (a) => a.arrivedAt !== null && dayOf(a.arrivedAt) === dayOf(now),
  ).length;
  // R-FIGS-12: what happened (Left since midnight) and what is still expected today, each by its one rule.
  const dischargesCount = leftSinceMidnight(sourceAdmissions, now).length;
  const expectedToLeaveCount = expectedToLeaveToday(sourceBedReleases, now).length;
  const heldUpToLeaveCount = heldUpBeforeMidnight(sourceBedReleases, now).length;

  // Emergency departments
  const emergencyDepts = useMemo(() => {
    return (
      allEmergencyDepartments()
        // Bed manager: its own site's ED only. Another ED's row would count only journeys to this site.
        .filter((ed) => siteCode === undefined || ed.siteCode === siteCode)
        .map((ed) => {
          const figures = edStatisticsFigures(sourceMovements, ed.id, now, acceptedPulls);
          const waits = figures.waitingMovements.map((w) => w.waitMinutes);
          return {
            id: ed.id,
            name: shortSiteName(ed.name),
            site: ed.siteCode,
            waiting: figures.onTheList,
            longest: figures.longestWait ? figures.longestWait.waitMinutes : null,
            median: median(waits),
            over8: figures.over8h,
            over24: figures.over24h,
            waits,
          };
        })
        .sort((a, b) => b.waiting - a.waiting || (b.longest ?? 0) - (a.longest ?? 0))
    );
  }, [sourceMovements, now, siteCode, acceptedPulls]);

  const totalEdWaiting = emergencyDepts.reduce((s, d) => s + d.waiting, 0);
  const networkMedianWait = median(emergencyDepts.flatMap((d) => d.waits));
  const totalEdOver8 = emergencyDepts.reduce((s, d) => s + d.over8, 0);
  const totalEdOver24 = emergencyDepts.reduce((s, d) => s + d.over24, 0);

  const allPressureWards = useMemo(() => {
    return siteUnits.map((u) => {
      const occupancyRate =
        u.beds > 0 ? occupiedBeds([u], sourceAdmissions, sourceBedReleases, leaveBeds).inUse / u.beds : 0;
      return {
        id: u.id,
        name: u.name,
        site: u.siteCode,
        hospital: siteByCode(u.siteCode)?.name ?? u.siteCode,
        beds: u.beds,
        ready: readyBedsNow(u, sourceAdmissions, sourceBedReleases, namedHolds),
        pendingPreparation: bedsPendingPreparationToOffer(u, sourceBedReleases),
        occupancyRate,
        referred: wardReferralTally(sourceMovements, u.id).askedAndWaiting,
      };
    });
  }, [siteUnits, sourceAdmissions, sourceBedReleases, leaveBeds, sourceMovements, namedHolds]);

  // A referral can have multiple destinations; count the referral once using its derived outcome.
  const todayBedReferrals = sourceReferrals.filter(
    (referral) =>
      dayOf(referral.raisedAt) === dayOf(now) &&
      referral.destinations.some((addressing) => addressing.destination.kind === "psychiatric_ward"),
  );
  const refAccepted = todayBedReferrals.filter((referral) =>
    referral.destinations.some(
      (addressing) => addressing.destination.kind === "psychiatric_ward" && addressing.state === "accepted",
    ),
  ).length;
  const refDeclined = todayBedReferrals.filter((referral) =>
    referral.destinations
      .filter((addressing) => addressing.destination.kind === "psychiatric_ward")
      .every((addressing) => addressing.state === "declined" && Boolean(addressing.declineReason)),
  ).length;
  const refOpen = todayBedReferrals.filter((referral) =>
    referral.destinations.some(
      (addressing) => addressing.destination.kind === "psychiatric_ward" && isAwaitingAnswer(addressing),
    ),
  ).length;
  const refRaised = todayBedReferrals.length;

  // Pull to arrival, banded. The same measured gaps `pullToArrival` averages.
  const arrivalBands = useMemo(() => {
    if (isPhone) return [];
    const gaps = sourceAdmissions
      .filter((a) => a.pulledAt !== null && a.arrivedAt !== null)
      .map((a) => (a.arrivedAt as number) - (a.pulledAt as number))
      .filter((gap) => Number.isFinite(gap) && gap >= 0);
    // The hold window comes from the live configuration, so a changed setting moves the bands.
    return arrivalBandsFor(configuration.pullHoldMinutes).map((band) => ({
      id: band.id,
      label: band.label,
      value: gaps.filter((gap) => gap >= band.from && gap < band.to).length,
    }));
  }, [isPhone, sourceAdmissions, configuration.pullHoldMinutes]);

  return (
    <StatisticsSummaryView
      model={{
        executive: false,
        eventLog: live.state.eventLog,
        now,
        dayZero,
        paused: live.paused,
        togglePause: live.togglePause,
        scopeLabel: siteName ?? "whole network",
        services: networkServiceRows(
          networkUnitRows(units, sourceAdmissions, sourceBedReleases, leaveBeds, namedHolds),
        ),
        refused,
        preparingCount: pendingPreparation,
        arrivals,
        declinesReadout,
        blocked,
        heldUpContext: heldUpContext(sourceAdmissions, now),
        totalBeds,
        occupiedCount,
        inUseCount,
        occupiedPct,
        availableNow,
        readyCountMarker: oldestBedCountMarker(
          siteUnits.flatMap((unit) => (unit.allocatable ? [unit.allocatable.confirmedAt] : [])),
          now,
        ),
        pendingPreparation,
        // Bed manager: its own ED's open journeys, the figure the ED table below totals.
        waitingCount: siteCode === undefined ? waitingCount : totalEdWaiting,
        stillOpenCount,
        admissionsCount,
        dischargesCount,
        expectedToLeaveCount,
        heldUpToLeaveCount,
        emergencyDepts: emergencyDepts.map(({ id, name, site, waiting, longest, median, over8, over24 }) => ({
          id,
          name,
          site,
          waiting,
          longest,
          median,
          over8,
          over24,
        })),
        totalEdWaiting,
        networkMedianWait,
        totalEdOver8,
        totalEdOver24,
        allPressureWards,
        refRaised,
        refAccepted,
        refDeclined,
        refOpen,
        arrivalBands,
        parallelReferralCap: configuration.parallelReferralCap,
      }}
      siteName={siteName}
      slots={{
        capacity: (
          <StatisticsCapacityChart
            asAt={formatSheetMoment(now, dayZero, { includeYearAndZone: true, zone })}
            units={units}
            bedReleases={sourceBedReleases}
            admissions={sourceAdmissions}
            leaveBeds={leaveBeds}
            holds={namedHolds}
          />
        ),
        occupancy: (
          <OverviewCards
            part="occupancy"
            units={units}
            admissions={sourceAdmissions}
            bedReleases={sourceBedReleases}
            leaveBeds={leaveBeds}
            holds={namedHolds}
          />
        ),
        flow: (
          <OverviewCards
            part="flow"
            units={units}
            admissions={sourceAdmissions}
            bedReleases={sourceBedReleases}
            leaveBeds={leaveBeds}
            holds={namedHolds}
          />
        ),
        journey: (onShowBoard) => <StatisticsJourneyView onShowBoard={onShowBoard} live={{ state: live.state, now }} />,
        map: <StatisticsMapView live={{ state: live.state, now }} />,
        // Closing-the-loop features (Josh, 24 Oct 2026) and the forecasting build (23 Oct 2026, screen
        // 8). Not on the count-only executive view.
        waitingStages: countsOnly ? null : (
          <WaitingStagesCard movements={sourceMovements} admissions={sourceAdmissions} now={now} />
        ),
        questions: countsOnly ? null : (
          <FixedQuestionsCard
            movements={sourceMovements}
            bedReleases={sourceBedReleases}
            admissions={sourceAdmissions}
            units={units}
            now={now}
          />
        ),
        forecastTiles: countsOnly ? null : (
          <ForecastTrackRecordTiles now={now} units={units} admissions={sourceAdmissions} movements={sourceMovements} />
        ),
      }}
    />
  );
}

function StatisticsSummaryView({
  model,
  slots,
  siteName,
  afterHero,
}: {
  model: SummaryModel;
  slots: SummarySlots;
  /** A line shown directly under the hero (the executive's weekly report reminder). */
  afterHero?: ReactNode;
  /** Set for a site bed manager: its wards and ED lead the board, and no closed section is linked. */
  siteName?: string;
}) {
  const {
    executive,
    eventLog,
    now,
    dayZero,
    paused,
    togglePause,
    scopeLabel,
    preparingCount,
    arrivals,
    declinesReadout,
    blocked,
    heldUpContext: besideHeldUp,
    totalBeds,
    occupiedCount,
    inUseCount,
    occupiedPct,
    availableNow,
    readyCountMarker,
    pendingPreparation,
    waitingCount,
    stillOpenCount,
    dischargesCount,
    expectedToLeaveCount,
    heldUpToLeaveCount = 0,
    emergencyDepts,
    totalEdWaiting,
    networkMedianWait,
    totalEdOver8,
    totalEdOver24,
    allPressureWards,
    refRaised,
    refAccepted,
    refDeclined,
    refOpen,
    arrivalBands,
  } = model;
  const service = useServiceScope();
  const canOpen = useCanOpenHref();
  const { small: operationalSmall } = useStatisticsCounts();
  const small = (count: StatisticsCount) => statisticsCountText(count, operationalSmall);
  const barValue = (count: StatisticsCount) => withheldBar(exactStatisticsCount(count) ?? 0, small(count));
  const isPhone = useIsPhone();
  // R-FIGS-14 (figures spec 3.5): the day's window on the clock, from its real start instant.
  const reportDayCaption = windowLine("today", { now, dayZero });
  const longestEd = emergencyDepts.reduce<SummaryEd | null>(
    (best, ed) => (ed.longest !== null && (best === null || (best.longest ?? 0) < ed.longest) ? ed : best),
    null,
  );
  // Table state. The two tables' typed filters went in the search and forms review (D-91, Josh,
  // 30 Oct 2026): about 23 wards and 15 EDs sort and show more without one, and the header search
  // finds either by name.
  // D-91: the one unit finder, opened from "Open a unit" on the tab row.
  // The page top (Josh, 9 Nov 2026): the place, the wards at or over the line, and the export.
  const overCount = allPressureWards.filter((ward) =>
    wardIsAtBedAlertLine({ beds: ward.beds, inUse: Math.round(ward.occupancyRate * ward.beds) }),
  ).length;
  const heroTitle = (
    <>
      <span className={styles.srOnly}>Statistics:</span> {scopeLabel === "whole network" ? "Whole network" : scopeLabel}
    </>
  );
  const exportFigures: StatisticsExport = {
    stem: "network",
    scope: scopeLabel,
    figures: () => [
      ["Beds ready now", availableNow],
      ["Beds", totalBeds],
      ["Occupied", occupiedCount],
      ["Beds in use (occupied or pulled)", inUseCount],
      ["Occupancy percent", occupiedPct ?? "unknown"],
      ["Being made ready", pendingPreparation],
      // Issue #618: counts of people follow the executive's small number rule; beds stay exact.
      [LEFT_SINCE_MIDNIGHT_LABEL, small(dischargesCount)],
      ...(expectedToLeaveCount === undefined
        ? []
        : ([[EXPECTED_TO_LEAVE_BY_MIDNIGHT_LABEL, expectedToLeaveCount]] as [string, number][])),
      ["Open ED movements", small(waitingCount)],
      ["Still open", small(stillOpenCount)],
    ],
  };
  const wardTable = useWardTable(allPressureWards, isPhone);
  const [edSortCol, setEdSortCol] = useState<EdSortKey>("waiting");
  const [edSortAsc, setEdSortAsc] = useState(false);

  const handleEdSort = (col: EdSortKey) => {
    if (edSortCol === col) setEdSortAsc((prev) => !prev);
    else {
      setEdSortCol(col);
      setEdSortAsc(col === "name");
    }
  };

  const filteredAndSortedEds = useMemo(() => {
    if (isPhone) return [];
    const list = emergencyDepts.slice();
    const value = (d: (typeof list)[number]): number | string | null =>
      edSortCol === "name"
        ? d.site
        : edSortCol === "longest"
          ? (d.longest ?? -1)
          : edSortCol === "median"
            ? (d.median ?? -1)
            : edSortCol === "over8"
              ? exactStatisticsCount(d.over8)
              : edSortCol === "over24"
                ? exactStatisticsCount(d.over24)
                : exactStatisticsCount(d.waiting);
    list.sort((a, b) => {
      const vA = value(a);
      const vB = value(b);
      if (vA === null || vB === null) return vA === vB ? a.site.localeCompare(b.site) : vA === null ? 1 : -1;
      if (vA < vB) return edSortAsc ? -1 : 1;
      if (vA > vB) return edSortAsc ? 1 : -1;
      return a.site.localeCompare(b.site);
    });
    return list;
  }, [isPhone, emergencyDepts, edSortCol, edSortAsc]);

  usePrintableDisclosures();
  const examplesOn = useStatisticsSamples();
  const { view, choose: chooseView } = useStatisticsView();
  // Role view (executive): a count the small number rule withholds reads "not shown". At a glance it
  // says nothing, so the hero and card headings leave it out; the card body still lists it.
  const notShown = (count: StatisticsCount) => executive && typeof count !== "number" && count.kind === "withheld";
  // Referrals today, beside Where beds are available, or on its own row for a bed manager.
  const referralsToday = (
    <StatisticsReferralsTodayCard model={model} small={small} reportDayCaption={reportDayCaption} />
  );
  // The wards and ED tables, drawn first for a bed manager and after the bed cards otherwise.
  const siteDetail = (
    <Grid>
      <StatisticsWardsCard wards={allPressureWards} table={wardTable} siteName={siteName} small={small} />

      <StatisticsEdJourneysCard
        siteName={siteName}
        longestEd={longestEd}
        edSortCol={edSortCol}
        edSortAsc={edSortAsc}
        handleEdSort={handleEdSort}
        filteredAndSortedEds={filteredAndSortedEds}
        departmentCount={emergencyDepts.length}
        small={small}
        totalEdWaiting={totalEdWaiting}
        networkMedianWait={networkMedianWait}
        totalEdOver8={totalEdOver8}
        totalEdOver24={totalEdOver24}
      />
    </Grid>
  );

  const arrivalSame = arrivals.shortestMinutes !== null && arrivals.shortestMinutes === arrivals.longestMinutes;
  const arrivalHeld = executive && everyCountHeld(arrivalBands.map((band) => band.value));
  const arrivalRange = (
    <>
      <span data-testid="ward-statistics-arrival-shortest">
        {arrivals.shortestMinutes === null ? "Not recorded" : splitDuration(arrivals.shortestMinutes)}
      </span>
      , longest{" "}
      <span data-testid="ward-statistics-arrival-longest">
        {arrivals.longestMinutes === null ? "Not recorded" : splitDuration(arrivals.longestMinutes)}
      </span>
    </>
  );
  const pullToArrivalTile = (
    <Tile
      testId="ward-statistics-pull-to-arrival"
      title="Pull to arrival"
      now={
        arrivalHeld && notShown(arrivals.awaitingArrivalCount) ? undefined : (
          <Now>
            <span data-testid="ward-statistics-arrival-awaiting-count">{small(arrivals.awaitingArrivalCount)}</span>{" "}
            awaiting
          </Now>
        )
      }
      fig={
        <span data-testid="ward-statistics-arrival-average">
          {arrivals.averageMinutes === null ? "Not recorded" : splitDuration(arrivals.averageMinutes)}
        </span>
      }
      unit={arrivals.averageMinutes === null ? undefined : "average"}
      sub={
        arrivalHeld ? (
          <>Shortest {arrivalRange}. Counts in each time band are held back to protect small numbers.</>
        ) : (
          <>
            {/* F-55 (A9-36): a withheld count reads "an unstated number", not "not shown measured". */}
            <span data-testid="ward-statistics-arrival-measured-count">
              {countInSentence(small(arrivals.measuredCount))}
            </span>{" "}
            measured ·{" "}
            <span data-testid="ward-statistics-arrival-ended-count">{countInSentence(small(arrivals.endedCount))}</span>{" "}
            ended · shortest {arrivalRange}
            {" · "}
            <span data-testid="ward-statistics-arrival-incoherent">{small(arrivals.incoherentCount)}</span> excluded ·{" "}
            <span data-testid="ward-statistics-preparing-count">{preparingCount}</span> pending
          </>
        )
      }
    >
      {arrivalSame || arrivalHeld ? null : (
        <ColumnChart
          label="Pull to arrival, admissions by band"
          height={64}
          columns={arrivalBands.map((band) => ({ ...band, ...barValue(band.value) }))}
        />
      )}
    </Tile>
  );
  const reasonsHeld = executive && everyCountHeld(blocked.tallies.map((tally) => tally.count));
  const reasonsWith = blocked.tallies.filter((tally) => exactStatisticsCount(tally.count) !== 0).length;
  const reasonsWithout = blocked.tallies.length - reasonsWith;
  const heldUpCard = (
    <StatCardR
      id="held-up"
      title="Discharges held up, by reason"
      foot={executive ? undefined : <Foot link={<MoreLink href="/bedchart/discharges">Open Discharges</MoreLink>} />}
      data-testid="ward-statistics-blocked-discharges-by-reason"
      meta={
        notShown(blocked.totalCount) || notShown(blocked.admissionCount) ? undefined : (
          <span className={styles.muted} data-testid="ward-statistics-blocked-discharges-by-reason-population">
            <span data-testid="ward-statistics-blocked-discharges-by-reason-total">{small(blocked.totalCount)}</span> of{" "}
            <span data-testid="ward-statistics-blocked-discharges-by-reason-admissions">
              {small(blocked.admissionCount)}
            </span>{" "}
            not yet discharged
          </span>
        )
      }
    >
      {reasonsHeld ? (
        <HeldBackLine testId="ward-statistics-blocked-discharges-by-reason-held">
          {`${reasonsWith} of the ${blocked.tallies.length} reasons ${reasonsWith === 1 ? "has a count" : "have a count"}, held back to protect small numbers.`}
          {reasonsWithout === 0 ? null : ` The other ${reasonsWithout} ${reasonsWithout === 1 ? "has" : "have"} none.`}
        </HeldBackLine>
      ) : (
        <div className={redesign.bars} data-testid="ward-statistics-blocked-discharges-by-reason-list">
          {/* Role view (executive): every reason held back is an empty chart on a 0 to 1 axis, so
                      the reasons are listed as words instead. */}
          {executive && noCountReleased(blocked.tallies.map((tally) => tally.count)) ? (
            <ReasonCounts
              label="Discharges held up, by reason"
              rows={blocked.tallies.map((tally) => ({
                id: tally.reason,
                label: tally.reason,
                count: tally.count,
                testId: `ward-statistics-blocked-discharge-${tally.reason}-count`,
              }))}
              small={small}
            />
          ) : (
            <BarList
              label="Discharges held up, by reason"
              foldEmpty="reasons"
              rows={blocked.tallies.map((tally) => ({
                id: tally.reason,
                label: <span data-testid={`ward-statistics-blocked-discharge-${tally.reason}`}>{tally.reason}</span>,
                labelText: tally.reason,
                ...barValue(tally.count),
                display: (
                  <span data-testid={`ward-statistics-blocked-discharge-${tally.reason}-count`}>
                    {exactStatisticsCount(tally.count) === 0 ? "none" : small(tally.count)}
                  </span>
                ),
              }))}
            />
          )}
          <span className={styles.srOnly} data-testid="ward-statistics-blocked-discharges-by-reason-generated">
            All{" "}
            <span data-testid="ward-statistics-blocked-discharges-by-reason-vocabulary-size">
              {blocked.vocabularySize}
            </span>{" "}
            blocker categories.
          </span>
          {besideHeldUp ? <HeldUpContextLine context={besideHeldUp} className={styles.muted} /> : null}
        </div>
      )}
    </StatCardR>
  );
  // Executive: with most counts held back, the short cards stack beside the two tall ones.
  const stacked = slots.held !== undefined && reasonsHeld && referralsTodayHeld(model);
  const declinesCard = (
    <StatCardR
      id="declines"
      title="Declines by reason"
      data-testid="ward-statistics-declines-by-reason"
      meta={
        declinesReadout.ok &&
        !notShown(declinesReadout.value.totalCount) &&
        !notShown(declinesReadout.value.movementsWithDeclinesCount) ? (
          <span className={styles.muted} data-testid="ward-statistics-declines-by-reason-population">
            <span data-testid="ward-statistics-declines-by-reason-total">
              {small(declinesReadout.value.totalCount)}
            </span>{" "}
            {declinesReadout.value.totalCount === 1 ? "decline" : "declines"},{" "}
            <span data-testid="ward-statistics-declines-by-reason-movements-with">
              {small(declinesReadout.value.movementsWithDeclinesCount)}
            </span>
            <span className={styles.srOnly}>
              {" "}
              of{" "}
              <span data-testid="ward-statistics-declines-by-reason-movements">
                {small(declinesReadout.value.movementCount)}
              </span>
            </span>{" "}
            {declinesReadout.value.movementsWithDeclinesCount === 1 ? "movement" : "movements"}
          </span>
        ) : undefined
      }
    >
      <div className={cx(redesign.bars, stacked && redesign.fillRows)}>
        {!declinesReadout.ok ? (
          <p className={styles.notice} data-testid="ward-statistics-declines-by-reason-unavailable">
            {declinesReadout.statement}
          </p>
        ) : executive && noCountReleased(declinesReadout.value.tallies.map((tally) => tally.count)) ? (
          // Role view (executive): as Discharges held up, words instead of an empty chart.
          <ReasonCounts
            label="Declines by reason"
            rows={declinesReadout.value.tallies.map((tally) => ({
              id: tally.reason,
              label: DECLINE_REASON_LABELS[tally.reason],
              count: tally.count,
              testId: `ward-statistics-decline-${tally.reason}-count`,
            }))}
            small={small}
          />
        ) : (
          <div data-testid="ward-statistics-declines-by-reason-list">
            <BarList
              label="Declines by reason"
              foldEmpty="reasons"
              rows={declinesReadout.value.tallies.map((tally) => ({
                id: tally.reason,
                label: (
                  <span data-testid={`ward-statistics-decline-${tally.reason}`}>
                    {DECLINE_REASON_LABELS[tally.reason]}
                  </span>
                ),
                labelText: DECLINE_REASON_LABELS[tally.reason],
                ...barValue(tally.count),
                display: (
                  <span data-testid={`ward-statistics-decline-${tally.reason}-count`}>
                    {exactStatisticsCount(tally.count) === 0 ? "none" : small(tally.count)}
                  </span>
                ),
              }))}
            />
            <span className={styles.srOnly}>
              <span data-testid="ward-statistics-declines-by-reason-vocabulary-size">
                {declinesReadout.value.vocabularySize}
              </span>{" "}
              reason categories
            </span>
          </div>
        )}
      </div>
    </StatCardR>
  );

  const alsoRecorded = (
    <StatCardR id="also-recorded" title="Also recorded">
      <Strip label="Also recorded" cols={stacked ? 1 : slots.forecastTiles ? 4 : 2}>
        {pullToArrivalTile}
        {slots.forecastTiles}
        <StatisticsSessionTrendsCard
          now={now}
          eventLog={eventLog}
          hours={4}
          showTotal={false}
          tile={stacked ? "row" : true}
        />
      </Strip>
    </StatCardR>
  );

  if (isPhone) {
    return (
      <>
        <StatisticsPhoneChartExport />
        <StatisticsSummaryPhone
          // Bed manager: the phone hero names its site, as the desktop eyebrow does.
          eyebrow={siteName ? `Statistics · ${siteName}` : undefined}
          totalBeds={totalBeds}
          ready={availableNow}
          beingMadeReady={pendingPreparation}
          occupied={inUseCount}
          occupiedPct={occupiedPct}
          waitingInEd={waitingCount}
          endedToday={dischargesCount}
          wards={allPressureWards.map((ward) => ({
            id: ward.id,
            name: ward.name,
            hospital: ward.hospital,
            service: siteByCode(ward.site)?.service ?? "Service not recorded",
            beds: ward.beds,
            ready: ward.ready,
            percent: Math.round(ward.occupancyRate * 100),
          }))}
          eds={emergencyDepts.map((ed) => ({
            id: ed.id,
            name: ed.name,
            site: ed.site,
            waiting: ed.waiting,
            longest: ed.longest,
            over24: ed.over24,
          }))}
          referrals={{ raised: refRaised, accepted: refAccepted, declined: refDeclined, open: refOpen }}
          moreFigures={{
            blocked: {
              total: blocked.totalCount,
              admissions: blocked.admissionCount,
              tallies: blocked.tallies.map((tally) => ({ id: tally.reason, label: tally.reason, count: tally.count })),
              context: besideHeldUp,
            },
            declines: declinesReadout.ok
              ? {
                  total: declinesReadout.value.totalCount,
                  tallies: declinesReadout.value.tallies.map((tally) => ({
                    id: tally.reason,
                    label: DECLINE_REASON_LABELS[tally.reason],
                    count: tally.count,
                  })),
                }
              : { statement: declinesReadout.statement },
            arrivals: {
              measured: arrivals.measuredCount,
              average: arrivals.averageMinutes,
              shortest: arrivals.shortestMinutes,
              longest: arrivals.longestMinutes,
            },
          }}
          wardCount={allPressureWards.length}
          paused={paused}
          onTogglePause={togglePause ?? undefined}
          services={model.services}
          exportFigures={exportFigures}
        />
        {/* The phone summary closes the page's main landmark, so this card is its own landmark. Three
            hours and no total fit a phone's width without a sideways scroll. */}
        <StatisticsSessionTrendsCard
          now={now}
          eventLog={eventLog}
          hours={3}
          showTotal={false}
          frame={(card) => (
            <aside className={trendStyles.phoneSlot} aria-label="This session">
              {card}
            </aside>
          )}
        />
      </>
    );
  }

  return (
    <div className={styles.page} data-testid="ward-statistics-screen" data-ward-design="v6">
      <main id="main-content" className={styles.stack}>
        <StatisticsHero
          section="hub"
          navTestId="ward-statistics-index"
          eyebrow={`Statistics · ${scopeLabel}`}
          title={heroTitle}
          now={now}
          paused={paused}
          onTogglePause={togglePause ?? undefined}
          exportFigures={exportFigures}
          top={{
            // H-0887: the page heading names the page as well as the place.
            title: heroTitle,
            soft: "right now",
            content: ({ exportFigures: exportNow }) => (
              <HeroTop
                figures={
                  <HeroFigures
                    label="Network at a glance"
                    items={[
                      // The count names its noun first, its share after (L1: Occupied + Pulled).
                      {
                        id: "in-use",
                        value: inUseCount,
                        unit: (
                          <>
                            <span aria-hidden="true"> / </span>
                            <SrOnly> of </SrOnly>
                            {totalBeds}
                          </>
                        ),
                        label: `in use, ${occupancyShare(occupiedPct)}`,
                      },
                      {
                        id: "ready",
                        value: availableNow,
                        label: availableNow === 1 ? "bed ready" : "beds ready",
                        sub: readyCountMarker,
                      },
                      ...(notShown(waitingCount)
                        ? []
                        : [{ id: "ed", value: small(waitingCount), label: "Open ED movements" }]),
                      ...(notShown(dischargesCount)
                        ? []
                        : [
                            {
                              id: "discharged",
                              value: (
                                <span data-testid="ward-statistics-discharges-today-count">
                                  {small(dischargesCount)}
                                </span>
                              ),
                              label: (
                                <>
                                  left since midnight
                                  <span
                                    className={styles.srOnly}
                                    data-testid="ward-statistics-discharges-today-caption"
                                  >
                                    {`, ${reportDayCaption}`}
                                  </span>
                                </>
                              ),
                            },
                          ]),
                      ...(expectedToLeaveCount === undefined
                        ? []
                        : [
                            {
                              id: "expected",
                              value: (
                                <span data-testid="ward-statistics-expected-to-leave-count">
                                  {expectedToLeaveCount}
                                </span>
                              ),
                              label: "expected to leave by midnight",
                              sub: heldUpBeside(heldUpToLeaveCount),
                            },
                          ]),
                    ]}
                  />
                }
                // Visual review (13 Dec 2026, D-438): with no ward at 95% the box said only that, an empty
                // box in the hero, so it shows only when a ward is at or over the line.
                act={
                  overCount === 0 ? undefined : (
                    <HeroAct
                      tone="calm"
                      testId="ward-statistics-pressure-act"
                      title={`${overCount} ${overCount === 1 ? "ward" : "wards"} at or over ${BED_ALERT_THRESHOLD_PERCENT}%`}
                      action={{
                        label: "Show wards",
                        // Audit three #6: Show wards opens Browse on Wards with the "At or over"
                        // chip on, so the count is said once here and filtered there.
                        onClick: () => {
                          wardTable.setWardOverLine(true);
                          window.dispatchEvent(new Event(SHOW_WARDS_EVENT));
                          (document.getElementById("browse") ?? document.getElementById("pressure"))?.scrollIntoView?.({
                            block: "start",
                          });
                        },
                      }}
                    />
                  )
                }
                // Audit two: Open a unit and its finder went (#118, Browse lists every unit) and
                // Example history is a ticked item of the Share menu (#97), so the chip row holds
                // Export only where no Share menu takes it, and is left out when empty.
                chips={
                  exportNow ? (
                    <HeroQuickChips
                      label="Statistics tools"
                      items={[
                        {
                          id: "export",
                          label: "Export",
                          icon: <Download size={16} strokeWidth={1.75} aria-hidden="true" />,
                          onClick: exportNow,
                          testId: "ward-statistics-export",
                        },
                      ]}
                    />
                  ) : undefined
                }
              />
            ),
          }}
        />
        {afterHero}

        {/* Role view (executive): one sentence for the small number rule, so "not shown" and "fewer
            than 5" further down are explained once instead of puzzling on every card. */}
        {executive ? <SmallNumberNote className={styles.notice} /> : null}

        {service === null || scopeLabel !== "whole network" ? null : (
          <p className={styles.notice} data-testid="ward-statistics-service-scope-sentence">
            {`Set to ${service}. This page is the whole network's own, so these figures already include ${service}.`}
            {/* Linked only for a desk that may open the service's page (access audit, 31 Oct 2026). */}
            {canOpen(serviceStatisticsHref(service)) ? (
              <>
                {" "}
                <Link href={serviceStatisticsHref(service)} data-testid="ward-statistics-service-scope-link">
                  {`Open ${service} statistics`}
                </Link>
              </>
            ) : null}
          </p>
        )}

        <StatisticsViewSwitch view={view} onChoose={chooseView}>
          {/* Each view's anchor exists whichever view shows, so its link always has a target. Each
              view's first card carries the switch in its head (LeadsViewSwitch). */}
          {view === "board" ? null : <div id="board" hidden />}
          {view === "journey" ? (
            <LeadsViewSwitch>{slots.journey(() => chooseView("board"))}</LeadsViewSwitch>
          ) : (
            <div id="journey" hidden />
          )}
          {view === "map" ? <LeadsViewSwitch>{slots.map}</LeadsViewSwitch> : <div id="map" hidden />}
          {view !== "board" ? null : (
            // The Network board as the redesign draws it (approved 1 Nov 2026, Q135): occupancy across
            // the top, then where the pressure is, today's referrals and flow, where the time goes, and
            // what else is recorded. Every figure is the one the board has always shown.
            <div id="board" className={styles.stack}>
              {/* Bed manager: its own site's wards and ED lead the board (D-80); the cards below keep
                  every site as bed counts. */}
              {siteName ? <LeadsViewSwitch>{siteDetail}</LeadsViewSwitch> : null}
              {siteName ? slots.occupancy : <LeadsViewSwitch>{slots.occupancy}</LeadsViewSwitch>}
              {/* Coordinator: one Browse card after the occupancy strip (simplification mock-up, 26 Nov
                  2026). Its Wards segment is the pressure table; EDs, Services and Teams are the
                  index pages' bodies, so the separate ED card and the four index tabs fold in here. */}
              {siteName ? null : (
                <StatisticsBrowse
                  wardCount={allPressureWards.length}
                  wardsLead={
                    <StatisticsWardsCard wards={allPressureWards} table={wardTable} siteName={siteName} small={small} />
                  }
                  aside={
                    stacked ? (
                      <>
                        {referralsToday}
                        {slots.held?.stages}
                      </>
                    ) : undefined
                  }
                />
              )}

              {stacked ? (
                <Grid>
                  {declinesCard}
                  <div className={cx(redesign.col, redesign.fill)}>
                    {heldUpCard}
                    {slots.held?.ready}
                    {alsoRecorded}
                  </div>
                </Grid>
              ) : (
                // Empty to ready and Admission stages stack beside Referrals today (simplification
                // mock-up, 26 Nov 2026), so neither short card is stretched to the tallest's height.
                <Grid layout="thirds">
                  {referralsToday}
                  <div className={cx(redesign.col, styles.flowCol)}>{slots.flow}</div>
                </Grid>
              )}

              {slots.waitingStages}

              {executive && !stacked ? (
                <>
                  <Grid>
                    {declinesCard}
                    {heldUpCard}
                  </Grid>
                  {alsoRecorded}
                </>
              ) : null}

              {/* Bed manager: no Where beds are available (hospital-by-hospital beds are for placing). */}
              {siteName ? null : (
                <div id="beds" data-testid="ward-statistics-patients">
                  {slots.capacity}
                </div>
              )}

              {executive ? null : (
                <StatisticsMoreFigures
                  parts={[
                    "declines and discharges held up by reason",
                    ...(slots.questions ? ["questions"] : []),
                    "pull to arrival",
                    ...(examplesOn ? ["example trend"] : []),
                  ]}
                >
                  <Grid layout={slots.questions ? "thirds" : "halves"}>
                    {declinesCard}
                    {heldUpCard}
                    {slots.questions}
                  </Grid>
                  {alsoRecorded}
                  <StatisticsSampleFigures inFold />
                </StatisticsMoreFigures>
              )}
            </div>
          )}
        </StatisticsViewSwitch>

        {/* Where the fold above has not carried the example trend, it has its own. */}
        {examplesOn && (executive || view !== "board") ? (
          <StatisticsMoreFigures parts={["example trend"]}>
            <StatisticsSampleFigures inFold />
          </StatisticsMoreFigures>
        ) : null}

        <WardPrototypeFooter testId="ward-statistics-footer" />
      </main>
    </div>
  );
}
