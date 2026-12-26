"use client";

import { bedsPendingPreparation } from "@/components/ward-management/ward-bed-availability";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CalendarClock, ChevronRight, Clock, List, Lock, Map as MapIcon, Stethoscope, X } from "lucide-react";

import {
  BarList,
  Button,
  CardBody,
  ColumnChart,
  Segmented,
  SrOnly,
  StatusGlyph,
  cx,
  durMinutes,
  rememberOpener,
  returnFocusToOpener,
  type ChoiceItem,
  type FocusOpener,
  InfoTip,
} from "@/components/wf";
import {
  edStatisticsHref,
  serviceStatisticsHref,
  wardStatisticsHref,
} from "@/components/ward-management/shell/ward-facade";
import { BED_ALERT_THRESHOLD_PERCENT } from "@/components/ward-management/shell/ward-service-bed-alerts";
import { endedInWardTransfer, type Admission } from "@/components/ward-management/ward-admissions";
import {
  calendarDateOf,
  dayOf,
  formatInstant,
  MINUTES_PER_DAY,
  type Instant,
} from "@/components/ward-management/ward-clock";
import { acceptedReferralsAwaitingPull } from "@/components/ward-management/ward-accepted-awaiting-pull";
import { readyBedsNow } from "@/components/ward-management/ward-bed-states";
import { IN_USE_NOUN } from "@/components/ward-management/ward-occupancy";
import {
  HEALTH_SERVICES,
  type BedRelease,
  type EmergencyDepartment,
  type HealthService,
  type LeaveBed,
  type Movement,
  type Unit,
} from "@/components/ward-management/ward-model";
import { allEmergencyDepartments, siteByCode } from "@/components/ward-management/ward-sites";
import { wardStatistics } from "@/components/ward-management/ward-statistics";

import { blockedDischargesByReason } from "./statistics-derivations";
import { pastAbsenceRows } from "./past-absences";
import { PastAbsencesCard } from "./past-absences-card";
import type { Referral } from "@/components/ward-management/ward-model";
import { LONG_WAIT_HOURS, VERY_LONG_WAIT_HOURS, edStatisticsFigures, type EdWaitingEntry } from "./statistics-ed-waits";
import { StatisticsEdSwarm } from "./statistics-ed-swarm";
import { StatCard, useStatisticsLive } from "./statistics-hero";
import { FlushRow, Follow } from "./statistics-layout";
import { NO_BEDS_TEXT, occupancyPercent, occupancyText, occupiedBeds } from "./statistics-occupancy";
import { StatisticsWaMap, type WaMapNode } from "./statistics-wa-map";
import styles from "./statistics-map-view.module.css";
import { useViewSwitchAction } from "./statistics-view-switch-slot";
import { useExecutiveStatistics, useExecutiveStatisticsControl } from "./executive-statistics-context";
import type { ExecutiveReportingFoundation } from "./executive-statistics-contract";
import {
  ExecutiveStatisticsUnavailable,
  PeopleNotListed,
  exactStatisticsCount,
  statisticsCountText,
  sumStatisticsCounts,
  withheldBar,
  type StatisticsCount,
} from "./statistics-small-numbers";
import { useCanOpenHref } from "../shell/ward-access";
import { useEffectiveWardAccess } from "../shell/ward-access-store";
import { WARD_TIME_ZONE } from "@/lib/ward-time-zone";
import { HELD_UP_ANY_DATE_LABEL } from "@/components/ward-management/ward-held-up";

export type MapLens = "beds" | "ed" | "dis" | "stay";

const SERVICE_COLOUR: Readonly<Record<HealthService, string>> = {
  "North Metro": "var(--wf-svc-north)",
  "South Metro": "var(--wf-svc-south)",
  "East Metro": "var(--wf-svc-east)",
  WACHS: "var(--wf-svc-wachs)",
  CAHS: "var(--wf-svc-cahs)",
  Private: "var(--wf-svc-private)",
};

/** "Royal Perth Hospital" reads "Royal Perth"; "St John of God Midland Public Hospital" reads "St John of God Midland". */
export const shortSite = (name: string) =>
  name.replace(/ (Public |Memorial |General )?(Hospital|Health Campus|Health Service)$/, "");

/** Whole days to one decimal, as "47.3d". */
// W-3 (fresh audit 26 Oct 2026): one unit word for a stay, "days", never "d".
const daysText = (days: number) => `${days.toFixed(1)} days`;

type WardFigures<Count = number> = {
  unit: Pick<Unit, "id" | "name">;
  ready: number;
  /** Beds in use: Occupied + Pulled (`ward-occupancy.ts`). */
  occupied: number;
  pct: number;
  /** What is printed: "85%", or "No beds" (M121). */
  pctText: string;
  dischargedToday: Count;
  dueToday: Count;
  meanStay: number | null;
};

/** One site's figures for every lens. Every number comes from the synthetic state. */
type SiteFigureData<Count> = {
  code: string;
  name: string;
  service: HealthService;
  wards: WardFigures<Count>[];
  ed: (Pick<EmergencyDepartment, "id"> & { openable?: boolean }) | undefined;
  beds: number;
  /** Beds in use: Occupied + Pulled (`ward-occupancy.ts`). */
  occupied: number;
  pct: number;
  /** What is printed: "85%", or "No beds" (M121). */
  pctText: string;
  ready: number;
  wardsOverLine: number;
  edWaiting: Count;
  edLongest: number | null;
  edOver24: Count;
  edOver48: Count;
  edEntries: readonly EdWaitingEntry[];
  /** FLOW-1: of `edWaiting`, those accepted with no bed pulled. */
  edAccepted: number;
  dischargedToday: Count;
  dueToday: Count;
  blocked: Count;
  meanStay: number | null;
  longStays: Count;
};
export type SiteFigures = SiteFigureData<number>;
type PresentedSiteFigures = SiteFigureData<StatisticsCount>;
type MapNetwork = Pick<
  PresentedSiteFigures,
  | "beds"
  | "occupied"
  | "pct"
  | "pctText"
  | "ready"
  | "wardsOverLine"
  | "edWaiting"
  | "edOver24"
  | "dischargedToday"
  | "dueToday"
  | "blocked"
  | "meanStay"
  | "longStays"
> & {
  preparing: number;
  longest: PresentedSiteFigures | null;
  /** 22a: stays past 21 days, network wide. */
  longStaysOver21: StatisticsCount;
};

/**
 * Gone today: discharged from the ward on today's date. A transfer to another psychiatric ward is a
 * move, not a discharge, so it is left out (M35, Josh, 10 Nov 2026).
 */
const leftToday = (admission: Admission, now: Instant) =>
  admission.leftAt !== null && dayOf(admission.leftAt) === dayOf(now) && !endedInWardTransfer(admission);

/**
 * Due today: still on the ward (not pulled, not departed) with a written discharge date today, by
 * Perth calendar day, so a date earlier today that has not happened yet still counts (time audit
 * T2, 13 Nov 2026). The ward page's Expected discharges uses the same rule for its first day.
 */
const dueToday = (admission: Admission, now: Instant) =>
  admission.state !== "departed" &&
  admission.state !== "pulled" &&
  admission.expectedDischargeAt !== null &&
  Number.isFinite(admission.expectedDischargeAt) &&
  dayOf(admission.expectedDischargeAt) === dayOf(now);

/**
 * Pools a set of wards' admissions under one id so `wardStatistics` gives the set's own mean stay and
 * long-stay count, rather than an average of averages.
 */
function pooledStay(admissions: readonly Admission[], unitIds: ReadonlySet<string>, now: Instant) {
  const pooled = admissions
    .filter((admission) => unitIds.has(admission.unitId))
    .map((admission) => ({ ...admission, unitId: "pooled" }));
  const figures = wardStatistics("pooled", pooled, now);
  return {
    meanStay: figures.averageCompletedStayDays,
    longStays: figures.longStays,
    longStaysOver21: figures.longStaysOver21Days,
  };
}

export function siteFigures({
  units,
  admissions,
  bedReleases,
  leaveBeds,
  movements,
  referrals = [],
  now,
}: {
  units: readonly Unit[];
  admissions: readonly Admission[];
  bedReleases: BedRelease[];
  leaveBeds: readonly LeaveBed[];
  movements: readonly Movement[];
  /** D-115: so a bed named for an accepted referral is not counted as ready. */
  referrals?: readonly Referral[];
  now: Instant;
}): SiteFigures[] {
  const eds = allEmergencyDepartments();
  const acceptedPulls = acceptedReferralsAwaitingPull(referrals, units, movements);
  const codes = [...new Set([...units.map((unit) => unit.siteCode), ...eds.map((ed) => ed.siteCode)])];
  return codes.flatMap((code) => {
    const site = siteByCode(code);
    if (!site) return [];
    const siteUnits = units.filter((unit) => unit.siteCode === code);
    const wards: WardFigures[] = siteUnits.map((unit) => {
      // L1 (site review, 12 Oct 2026): beds in use, Occupied + Pulled — the one occupancy count
      // (`ward-occupancy.ts`), so every percentage and the over-the-line count below agree with Home.
      const occupied = occupiedBeds([unit], admissions, bedReleases, leaveBeds).inUse;
      const onWard = admissions.filter((admission) => admission.unitId === unit.id);
      return {
        unit,
        ready: readyBedsNow(unit, admissions, bedReleases, [...movements, ...referrals]),
        occupied,
        pct: occupancyPercent({ beds: unit.beds, inUse: occupied }),
        pctText: occupancyText({ beds: unit.beds, inUse: occupied }),
        dischargedToday: onWard.filter((admission) => leftToday(admission, now)).length,
        dueToday: onWard.filter((admission) => dueToday(admission, now)).length,
        meanStay: wardStatistics(unit.id, [...admissions], now).averageCompletedStayDays,
      };
    });
    const unitIds = new Set(siteUnits.map((unit) => unit.id));
    const onSite = admissions.filter((admission) => unitIds.has(admission.unitId));
    const beds = siteUnits.reduce((sum, unit) => sum + unit.beds, 0);
    const occupied = wards.reduce((sum, ward) => sum + ward.occupied, 0);
    const ed = eds.find((department) => department.siteCode === code);
    const edFigures = ed ? edStatisticsFigures(movements, ed.id, now, acceptedPulls) : null;
    const stay = siteUnits.length > 0 ? pooledStay(admissions, unitIds, now) : { meanStay: null, longStays: 0 };
    return [
      {
        code,
        name: shortSite(site.name),
        service: site.service,
        wards,
        ed,
        beds,
        occupied,
        pct: occupancyPercent({ beds, inUse: occupied }),
        pctText: occupancyText({ beds, inUse: occupied }),
        ready: wards.reduce((sum, ward) => sum + ward.ready, 0),
        wardsOverLine: wards.filter((ward) => ward.pct >= BED_ALERT_THRESHOLD_PERCENT).length,
        edWaiting: edFigures?.onTheList ?? 0,
        edLongest: edFigures?.longestWait?.waitMinutes ?? null,
        edOver24: edFigures?.over24h ?? 0,
        edOver48: edFigures?.over48h ?? 0,
        edEntries: edFigures?.waitingMovements ?? [],
        edAccepted: edFigures?.acceptedNotPulled ?? 0,
        dischargedToday: wards.reduce((sum, ward) => sum + ward.dischargedToday, 0),
        dueToday: wards.reduce((sum, ward) => sum + ward.dueToday, 0),
        // Still holding a bed and blocked. `blockedDischargesByReason` is the one rule for "still holding".
        blocked: blockedDischargesByReason(onSite).totalCount,
        meanStay: stay.meanStay,
        longStays: stay.longStays,
      },
    ];
  });
}

/** Whether a lens applies to a site: the ED lens needs an ED, the rest need a ward. */
const applies = (site: PresentedSiteFigures, lens: MapLens) =>
  lens === "ed" ? site.ed !== undefined : site.wards.length > 0;

/** The figure a lens ranks and sizes by. */
export function lensValue(site: SiteFigures, lens: MapLens): number {
  if (lens === "ed") return site.edWaiting;
  if (lens === "beds") return site.ready;
  if (lens === "dis") return site.dischargedToday + site.dueToday;
  return site.meanStay ?? 0;
}

const displayedLensValue = (site: PresentedSiteFigures, lens: MapLens): StatisticsCount =>
  lens === "ed"
    ? site.edWaiting
    : lens === "beds"
      ? site.ready
      : lens === "dis"
        ? sumStatisticsCounts([site.dischargedToday, site.dueToday])
        : (site.meanStay ?? 0);
const compareSites = (a: PresentedSiteFigures, b: PresentedSiteFigures, lens: MapLens) => {
  const left = exactStatisticsCount(displayedLensValue(a, lens));
  const right = exactStatisticsCount(displayedLensValue(b, lens));
  return left === null || right === null
    ? a.name.localeCompare(b.name)
    : right - left || (lens === "ed" ? (b.edLongest ?? 0) - (a.edLongest ?? 0) : 0) || a.name.localeCompare(b.name);
};

const lensDisplay = (site: PresentedSiteFigures, lens: MapLens): string =>
  lens === "stay"
    ? site.meanStay === null
      ? "none"
      : site.meanStay.toFixed(0)
    : String(statisticsCountText(displayedLensValue(site, lens)));

const lensSub = (site: PresentedSiteFigures, lens: MapLens): string => {
  if (lens === "beds") return `${site.pctText} · ${site.ready} ready`;
  if (lens === "ed")
    return site.edLongest === null ? "none waiting" : `${durMinutes(Math.round(site.edLongest))} longest`;
  if (lens === "dis")
    return `${statisticsCountText(site.dischargedToday)} left · ${statisticsCountText(site.dueToday)} expected`;
  return `${statisticsCountText(site.longStays)} over 3 mo`;
};

const lensRing = (site: PresentedSiteFigures, lens: MapLens): number => {
  if (lens === "beds") return site.beds > 0 ? site.occupied / site.beds : 0;
  if (lens === "ed") return site.edLongest === null ? 0 : site.edLongest / (48 * 60);
  if (lens === "dis") {
    const gone = exactStatisticsCount(site.dischargedToday);
    const due = exactStatisticsCount(site.dueToday);
    return gone !== null && due !== null && gone + due > 0 ? gone / (gone + due) : 0;
  }
  const long = exactStatisticsCount(site.longStays);
  return site.occupied > 0 && long !== null ? long / site.occupied : 0;
};

/**
 * Shape-coded status. Red only where somebody must act now: an ED wait past 48 hours (`veryLongWait`).
 * A wait past 24 hours is Josh's default, shown neutral with no mark (D-24, restored by D-194).
 */
const lensStatus = (site: PresentedSiteFigures, lens: MapLens): WaMapNode["status"] => {
  // A wait is never coloured (clinical sitting 26 Dec 2026, Q15), so the ED lens has no mark.
  if (lens === "beds") return site.wardsOverLine > 0 ? "warning" : undefined;
  if (lens === "dis") return (exactStatisticsCount(site.blocked) ?? 0) > 0 ? "warning" : undefined;
  return undefined;
};

const lensAria = (site: PresentedSiteFigures, lens: MapLens): string => {
  if (!applies(site, lens)) return `${site.name}, ${lens === "ed" ? "no ED" : "no ward"}`;
  if (lens === "beds")
    return `${site.name}: ${site.ready} ready ${site.ready === 1 ? "bed" : "beds"}, ${site.beds > 0 ? `${site.pctText} in use` : site.pctText.toLowerCase()}${site.wardsOverLine ? `, ${site.wardsOverLine} ${site.wardsOverLine === 1 ? "ward" : "wards"} at or over ${BED_ALERT_THRESHOLD_PERCENT}%` : ""}`;
  if (lens === "ed") {
    // WF-17: times stay exact, but do not pair an exact longest wait with a withheld people count.
    const waitingExact = exactStatisticsCount(site.edWaiting) !== null;
    const longest =
      waitingExact && site.edLongest !== null ? `, longest ${durMinutes(Math.round(site.edLongest))}` : "";
    const over =
      exactStatisticsCount(site.edOver24) !== 0
        ? `, ${statisticsCountText(site.edOver24)} over ${LONG_WAIT_HOURS} hours`
        : "";
    return `${site.name} ED: ${statisticsCountText(site.edWaiting)} open ED movements${longest}${over}`;
  }
  if (lens === "dis")
    return `${site.name}: ${statisticsCountText(site.dischargedToday)} left today, ${statisticsCountText(site.dueToday)} expected to leave today${exactStatisticsCount(site.blocked) !== 0 ? `, ${statisticsCountText(site.blocked)} blocked` : ""}`;
  return `${site.name}: average completed stay ${site.meanStay === null ? "none" : `${site.meanStay.toFixed(1)} days`}, ${statisticsCountText(site.longStays)} over 3 months`;
};

const LENSES: ReadonlyArray<{ id: MapLens; label: string; listTitle: string; key: string }> = [
  {
    id: "beds",
    label: "Beds",
    listTitle: "Ready beds by site",
    key: `Ring: occupancy. Centre: ready beds. Amber dot: a ward at or over ${BED_ALERT_THRESHOLD_PERCENT}%.`,
  },
  {
    id: "ed",
    label: "Open ED movements",
    listTitle: "Open ED movements by ED",
    key: `Ring: longest wait in ED, to ${VERY_LONG_WAIT_HOURS}h. Centre: Open ED movements.`,
  },
  {
    id: "dis",
    label: "Discharge",
    listTitle: "Discharges by site",
    key: "Ring: share already left. Centre: left or expected to leave today. Amber dot: a blocked discharge.",
  },
  {
    id: "stay",
    label: "Stay",
    listTitle: "Average completed stay by site",
    key: "Ring: share over 3 months. Centre: average completed stay in days.",
  },
];

/**
 * D-126 (10 Nov 2026): the side list is in a fixed order, health service then site name, so no site
 * is ranked above another by its figure (D-71).
 */
const bySiteOrder = (a: PresentedSiteFigures, b: PresentedSiteFigures) =>
  HEALTH_SERVICES.indexOf(a.service) - HEALTH_SERVICES.indexOf(b.service) || a.name.localeCompare(b.name);

/** The ward a site row names and opens: D-126, the site's first ward A to Z, never one picked by its figures. */
function firstWard(site: PresentedSiteFigures): WardFigures<StatisticsCount> | undefined {
  return [...site.wards].sort((a, b) => a.unit.name.localeCompare(b.unit.name))[0];
}

type Headline = { value: string; label: string; tone?: "warning" | "danger"; tip?: string };

/**
 * Summary, Map view: every site across WA on one map, with lenses for beds, ED waits, discharges and
 * length of stay, and a site list beside it in a fixed order. Reached with the view bar or #map.
 */
type MapViewProps = { live?: { state: ReturnType<typeof useStatisticsLive>["state"]; now: Instant } };

export function StatisticsMapView(props: MapViewProps = {}) {
  const control = useExecutiveStatisticsControl();
  const data = useExecutiveStatistics();
  const access = useEffectiveWardAccess();
  if (control.executive || access.role === "executive")
    return data ? <ExecutiveMapView data={data} /> : <ExecutiveStatisticsUnavailable />;
  return <OperationalMapView {...props} />;
}

function OperationalMapView({
  live: liveProp,
}: {
  /** The page's own live state, so pausing the hero holds the map too. Read here when absent. */
  live?: { state: ReturnType<typeof useStatisticsLive>["state"]; now: Instant };
} = {}) {
  const ownLive = useStatisticsLive();
  const live = liveProp ?? ownLive;
  const { admissions, bedReleases, movements, referrals, leaveBeds, units, dayZero } = live.state;
  const now = live.now;

  const sites = useMemo(
    () => siteFigures({ units, admissions, bedReleases, leaveBeds, movements, referrals, now }),
    [units, admissions, bedReleases, leaveBeds, movements, referrals, now],
  );

  const network = useMemo(() => {
    const beds = sites.reduce((sum, site) => sum + site.beds, 0);
    const occupied = sites.reduce((sum, site) => sum + site.occupied, 0);
    const longest = sites.reduce<SiteFigures | null>(
      (best, site) =>
        site.edLongest !== null && (best === null || (best.edLongest ?? 0) < site.edLongest) ? site : best,
      null,
    );
    const stay = pooledStay(admissions, new Set(units.map((unit) => unit.id)), now);
    return {
      beds,
      occupied,
      pct: occupancyPercent({ beds, inUse: occupied }),
      pctText: occupancyText({ beds, inUse: occupied }),
      ready: sites.reduce((sum, site) => sum + site.ready, 0),
      preparing: units.reduce((sum, unit) => sum + bedsPendingPreparation(unit.id, bedReleases), 0),
      wardsOverLine: sites.reduce((sum, site) => sum + site.wardsOverLine, 0),
      edWaiting: sites.reduce((sum, site) => sum + site.edWaiting, 0),
      edOver24: sites.reduce((sum, site) => sum + site.edOver24, 0),
      longest,
      dischargedToday: sites.reduce((sum, site) => sum + site.dischargedToday, 0),
      dueToday: sites.reduce((sum, site) => sum + site.dueToday, 0),
      blocked: sites.reduce((sum, site) => sum + site.blocked, 0),
      meanStay: stay.meanStay,
      longStays: stay.longStays,
      longStaysOver21: stay.longStaysOver21,
    };
  }, [sites, admissions, bedReleases, units, now]);

  return <MapPresentation {...{ sites, network, admissions, now, dayZero }} />;
}

function ExecutiveMapView({ data }: { data: ExecutiveReportingFoundation }) {
  const sites: PresentedSiteFigures[] = data.sites.map((site) => ({
    code: site.code,
    name: shortSite(site.name),
    service: site.service,
    wards: data.wards
      .filter((ward) => site.wardIds.includes(ward.id))
      .map((ward) => ({
        unit: { id: ward.id, name: ward.name },
        ready: ward.beds.ready,
        occupied: ward.beds.inUse,
        pct: occupancyPercent({ beds: ward.beds.total, inUse: ward.beds.inUse }),
        pctText: occupancyText({ beds: ward.beds.total, inUse: ward.beds.inUse }),
        dischargedToday: ward.dischargedToday,
        dueToday: ward.dueToday,
        meanStay: ward.statistics.averageCompletedStayDays,
      })),
    ed: site.edId ? { id: site.edId, openable: data.openableEmergencyDepartmentIds.includes(site.edId) } : undefined,
    beds: site.beds.total,
    occupied: site.beds.inUse,
    pct: occupancyPercent({ beds: site.beds.total, inUse: site.beds.inUse }),
    pctText: occupancyText({ beds: site.beds.total, inUse: site.beds.inUse }),
    ready: site.beds.ready,
    wardsOverLine: site.wardsOverLine,
    edWaiting: site.edWaiting,
    edLongest: site.edLongest,
    edOver24: site.edOver24,
    edOver48: site.edOver48,
    edEntries: [],
    // The executive totals above already count accepted people; no split is shown there.
    edAccepted: 0,
    dischargedToday: site.dischargedToday,
    dueToday: site.dueToday,
    blocked: site.blocked,
    meanStay: site.meanStay,
    longStays: site.longStays,
  }));
  const beds = data.network.beds;
  const longest =
    sites.filter((site) => site.edLongest !== null).sort((a, b) => (b.edLongest ?? 0) - (a.edLongest ?? 0))[0] ?? null;
  const network: MapNetwork = {
    beds: beds.total,
    occupied: beds.inUse,
    pct: occupancyPercent({ beds: beds.total, inUse: beds.inUse }),
    pctText: occupancyText({ beds: beds.total, inUse: beds.inUse }),
    ready: beds.ready,
    preparing: beds.beingMadeReady,
    wardsOverLine: sites.reduce((sum, site) => sum + site.wardsOverLine, 0),
    edWaiting: data.networkDetails.listedEdJourneys,
    edOver24: data.networkDetails.listedOver24h,
    longest,
    // Discharges only, as each site counts them; a ward transfer is a move (M35).
    dischargedToday: sumStatisticsCounts(sites.map((site) => site.dischargedToday)),
    dueToday: sumStatisticsCounts(sites.map((site) => site.dueToday)),
    blocked: data.networkDetails.blockedTotal,
    meanStay: data.networkDetails.pooledAverageCompletedStayDays,
    longStays: data.networkDetails.longStayTotal,
    longStaysOver21: data.networkDetails.longStayOver21Total,
  };
  return (
    <MapPresentation
      sites={sites}
      network={network}
      admissions={[]}
      now={data.network.asAt.now}
      dayZero={new Date(data.network.asAt.dayZero)}
      aggregate={data}
    />
  );
}

function MapPresentation({
  sites,
  network,
  admissions,
  now,
  dayZero,
  aggregate,
}: {
  sites: readonly PresentedSiteFigures[];
  network: MapNetwork;
  admissions: readonly Admission[];
  now: Instant;
  dayZero: Date;
  aggregate?: ExecutiveReportingFoundation;
}) {
  const [lens, setLens] = useState<MapLens>("beds");
  // Every row links only where this desk may open the page (access audit, 31 Oct 2026).
  const canOpen = useCanOpenHref();
  const [selected, setSelected] = useState<string | null>(null);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  // F-57 (C17): closing the site card gives focus back to the map site that opened it.
  const siteOpener = useRef<FocusOpener | null>(null);
  const closeSite = () => {
    const opener = siteOpener.current;
    setSelected(null);
    if (!returnFocusToOpener(opener) && selected !== null)
      document.querySelector<SVGGElement>(`[data-site="${selected}"]`)?.focus({ preventScroll: true });
  };

  const lensInfo = LENSES.find((item) => item.id === lens) ?? LENSES[0]!;
  const lensItems: ChoiceItem<MapLens>[] = [
    { id: "beds", label: "Beds", count: network.ready },
    { id: "ed", label: "Open ED movements", count: statisticsCountText(network.edWaiting) },
    {
      id: "dis",
      label: "Discharge",
      count: statisticsCountText(sumStatisticsCounts([network.dischargedToday, network.dueToday])),
    },
    { id: "stay", label: "Stay", count: network.meanStay === null ? "none" : daysText(network.meanStay) },
  ];

  const headline: Headline[] =
    lens === "beds"
      ? [
          {
            value: String(network.ready),
            label: network.preparing > 0 ? `Ready beds, ${network.preparing} being made ready` : "Ready beds",
          },
          { value: network.pctText, label: IN_USE_NOUN },
          {
            value: String(network.wardsOverLine),
            label: `Wards at or over ${BED_ALERT_THRESHOLD_PERCENT}%`,
            tone: network.wardsOverLine ? "warning" : undefined,
          },
        ]
      : lens === "ed"
        ? [
            {
              value: String(statisticsCountText(network.edWaiting)),
              label: "Open ED movements",
              // R-FIGS-15: what it counts and who, so it is not read against the rail's Waiting figure.
              tip: "Every ED movement still open, including people placed and waiting to leave. Waiting counts only people still in the ED.",
            },
            {
              // WF-17: keep longest beside an exact open-ED count only.
              value:
                exactStatisticsCount(network.edWaiting) === null
                  ? "not shown"
                  : network.longest?.edLongest == null
                    ? "none"
                    : durMinutes(Math.round(network.longest.edLongest)),
              label: network.longest ? `Longest, ${network.longest.name}` : "Longest",
            },
            {
              value: String(statisticsCountText(network.edOver24)),
              label: `Over ${LONG_WAIT_HOURS} h`,
            },
          ]
        : lens === "dis"
          ? [
              { value: String(statisticsCountText(network.dischargedToday)), label: "Left since midnight" },
              { value: String(statisticsCountText(network.dueToday)), label: "Expected to leave today" },
              {
                value: String(statisticsCountText(network.blocked)),
                // D-220: any date; "Held up" alone is the by-tomorrow figure.
                label: HELD_UP_ANY_DATE_LABEL,
                tone: (exactStatisticsCount(network.blocked) ?? 0) > 0 ? "warning" : undefined,
              },
            ]
          : [
              {
                value: network.meanStay === null ? "none" : daysText(network.meanStay),
                label: "Average completed stay",
              },
              { value: String(statisticsCountText(network.longStaysOver21)), label: "21 days or more" },
              { value: String(statisticsCountText(network.longStays)), label: "Over 3 months" },
              { value: String(network.occupied), label: "Beds in use" },
            ];

  const nodes: WaMapNode[] = sites.map((site) => ({
    code: site.code,
    name: site.name,
    colour: SERVICE_COLOUR[site.service],
    applies: applies(site, lens),
    value: applies(site, lens) ? (exactStatisticsCount(displayedLensValue(site, lens)) ?? 0) : 0,
    display: lensDisplay(site, lens),
    sub: lensSub(site, lens),
    ring: lensRing(site, lens),
    status: applies(site, lens) ? lensStatus(site, lens) : undefined,
    ariaLabel: lensAria(site, lens),
  }));

  const listed = sites.filter((site) => applies(site, lens)).sort(bySiteOrder);

  const chosen = selected ? sites.find((site) => site.code === selected) : undefined;
  const asAt = formatInstant(now);
  const viewSwitch = useViewSwitchAction();

  return (
    <section id="map" aria-label="Map" data-testid="ward-statistics-map-view" className={styles.view}>
      <FlushRow layout="lead3">
        <StatCard
          id="map-canvas"
          icon={MapIcon}
          title="Network map"
          meta="Choose a site for its wards and ED"
          action={viewSwitch}
          className={styles.mapCard}
          data-testid="ward-statistics-map-canvas"
        >
          <CardBody className={styles.mapBody}>
            <div className={styles.lensRow}>
              <Segmented
                items={lensItems}
                value={lens}
                onChange={(next) => {
                  setLens(next);
                  setHighlighted(null);
                }}
                label="Map lens"
                className={styles.lenses}
              />
              <span className={styles.key}>{lensInfo.key}</span>
            </div>
            <div className={styles.headline} data-testid="ward-statistics-map-headline">
              <span className={styles.eyebrow}>
                {lensInfo.label} · as at {asAt}
              </span>
              <dl className={styles.figures}>
                {headline.map((item) => (
                  <div key={item.label} className={styles.figure}>
                    <dt className={styles.figureLabel}>
                      {item.tone ? <StatusGlyph tone={item.tone} size={9} /> : null}
                      {item.label}
                      {item.tip ? <InfoTip about={item.label}>{item.tip}</InfoTip> : null}
                    </dt>
                    <dd className={styles.figureValue}>{item.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <StatisticsWaMap
              nodes={nodes}
              selected={selected}
              highlighted={highlighted}
              onSelect={(code) => {
                // The map's site or Country chip pressed; a pointer press may leave focus on the page.
                const active = document.activeElement;
                siteOpener.current = active && active !== document.body ? rememberOpener(active as HTMLElement) : null;
                setSelected((current) => (current === code ? null : code));
              }}
              label={`${lensInfo.label} by site`}
            />
          </CardBody>
        </StatCard>

        <Follow stack={chosen !== undefined} className={styles.side}>
          {chosen ? <SiteCard site={chosen} lens={lens} onClose={closeSite} /> : null}
          <StatCard
            id="map-rank"
            icon={List}
            title={lensInfo.listTitle}
            meta={`${listed.length} ${lens === "ed" ? "EDs" : "sites"}`}
            data-testid="ward-statistics-map-rank"
          >
            <CardBody flush>
              <ul className={styles.rank}>
                {listed.map((site) => {
                  const ward = lens === "ed" ? undefined : firstWard(site);
                  const targetHref =
                    lens === "ed" && site.ed && site.ed.openable !== false
                      ? edStatisticsHref(site.ed.id)
                      : ward
                        ? wardStatisticsHref(ward.unit.id)
                        : null;
                  const href = targetHref !== null && canOpen(targetHref) ? targetHref : null;
                  const target = lens === "ed" ? `${site.name} ED` : ward ? ward.unit.name : site.name;
                  const more = lens === "ed" ? 0 : site.wards.length - 1;
                  const status = lensStatus(site, lens);
                  const content = (
                    <>
                      <span
                        className={styles.rankDot}
                        style={{ background: SERVICE_COLOUR[site.service] }}
                        aria-hidden="true"
                      />
                      <span className={styles.rankWho}>
                        <span className={styles.rankName}>{site.name}</span>
                        <span className={styles.rankSub}>
                          {lens === "ed" ? lensSub(site, lens) : `${target}${more > 0 ? ` and ${more} more` : ""}`}
                        </span>
                      </span>
                      <span className={styles.rankValue}>
                        {status ? <StatusGlyph tone={status} size={9} /> : null}
                        {lens === "stay"
                          ? site.meanStay === null
                            ? "none"
                            : daysText(site.meanStay)
                          : statisticsCountText(displayedLensValue(site, lens))}
                      </span>
                      {href ? <ChevronRight size={14} aria-hidden="true" className={styles.rankChev} /> : null}
                    </>
                  );
                  return (
                    <li key={site.code}>
                      {href ? (
                        <Link
                          href={href}
                          className={cx(
                            styles.rankRow,
                            (selected === site.code || highlighted === site.code) && styles.rankOn,
                          )}
                          onMouseEnter={() => setHighlighted(site.code)}
                          onMouseLeave={() => setHighlighted(null)}
                          onFocus={() => setHighlighted(site.code)}
                          onBlur={() => setHighlighted(null)}
                          data-testid={`ward-statistics-map-rank-${site.code}`}
                        >
                          {content}
                          <SrOnly>{`. ${lensAria(site, lens)}. Opens ${target} statistics.`}</SrOnly>
                        </Link>
                      ) : (
                        <span className={styles.rankRow}>{content}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </CardBody>
          </StatCard>
        </Follow>
      </FlushRow>

      <BelowMap lens={lens} sites={sites} admissions={admissions} now={now} dayZero={dayZero} aggregate={aggregate} />
    </section>
  );
}

/** The chosen site: its wards and ED, each a link to its statistics page. */
function SiteCard({ site, lens, onClose }: { site: PresentedSiteFigures; lens: MapLens; onClose: () => void }) {
  const canOpen = useCanOpenHref();
  const edLinked = site.ed !== undefined && site.ed.openable !== false && canOpen(edStatisticsHref(site.ed.id));
  const edContent = (
    <>
      <span className={styles.siteName}>{statisticsCountText(site.edWaiting)} open ED movements</span>
      <span className={styles.siteFig}>
        {exactStatisticsCount(site.edWaiting) === null
          ? "longest held back (small numbers)"
          : site.edLongest === null
            ? "none"
            : `${durMinutes(Math.round(site.edLongest))} longest`}
      </span>
      {edLinked ? <ChevronRight size={14} aria-hidden="true" /> : null}
    </>
  );
  return (
    <StatCard
      icon={Stethoscope}
      title={site.name}
      meta={`${site.service}${site.beds ? ` · ${site.beds} beds` : ""}`}
      data-testid="ward-statistics-map-site"
      action={
        <Button variant="ghost" size="sm" iconOnly icon={X} onClick={onClose} aria-label={`Close ${site.name}`} />
      }
    >
      <CardBody className={styles.siteBody}>
        <SrOnly>{lensAria(site, lens)}</SrOnly>
        {site.wards.length > 0 ? (
          <div className={styles.siteGroup}>
            <span className={styles.siteLabel}>Wards</span>
            {site.wards.map((ward) => {
              const href = wardStatisticsHref(ward.unit.id);
              const figures = (
                <>
                  <span className={styles.siteName}>{ward.unit.name}</span>
                  <span className={styles.siteFig}>
                    {ward.pct >= BED_ALERT_THRESHOLD_PERCENT ? <StatusGlyph tone="warning" size={9} /> : null}
                    {ward.pctText} · {ward.ready} ready
                  </span>
                </>
              );
              return canOpen(href) ? (
                <Link key={ward.unit.id} href={href} className={styles.siteRow}>
                  {figures}
                  <ChevronRight size={14} aria-hidden="true" />
                </Link>
              ) : (
                <div key={ward.unit.id} className={styles.siteRow}>
                  {figures}
                </div>
              );
            })}
          </div>
        ) : null}
        {site.ed ? (
          <div className={styles.siteGroup}>
            <span className={styles.siteLabel}>Emergency department</span>
            {!edLinked ? (
              <div className={styles.siteRow}>{edContent}</div>
            ) : (
              <Link href={edStatisticsHref(site.ed.id)} className={styles.siteRow}>
                {edContent}
              </Link>
            )}
          </div>
        ) : null}
        {site.wards.length > 0 && canOpen(serviceStatisticsHref(site.service)) ? (
          <Link href={serviceStatisticsHref(site.service)} className={styles.siteService}>
            {site.service} statistics
            <ChevronRight size={14} aria-hidden="true" />
          </Link>
        ) : null}
      </CardBody>
    </StatCard>
  );
}

/** What sits under the map changes with the lens, so the lens reads end to end. */
function BelowMap({
  lens,
  sites,
  admissions,
  now,
  dayZero,
  aggregate,
}: {
  lens: MapLens;
  sites: readonly PresentedSiteFigures[];
  admissions: readonly Admission[];
  now: Instant;
  dayZero: Date;
  aggregate?: ExecutiveReportingFoundation;
}) {
  const canOpen = useCanOpenHref();
  if (lens === "ed") {
    if (aggregate)
      return (
        <StatCard
          id="map-below"
          icon={Clock}
          title="Waiting in ED, by ED"
          aside={`${aggregate.emergencyDepartments.length} EDs`}
          data-testid="ward-statistics-map-below"
        >
          <CardBody>
            <PeopleNotListed />
            <ul>
              {aggregate.emergencyDepartments.map((ed) => (
                <li key={ed.id}>
                  {aggregate.openableEmergencyDepartmentIds.includes(ed.id) && canOpen(edStatisticsHref(ed.id)) ? (
                    <Link href={edStatisticsHref(ed.id)}>
                      {ed.name}: {statisticsCountText(ed.physicalWaiting)}
                    </Link>
                  ) : (
                    <span>
                      {ed.name}: {statisticsCountText(ed.physicalWaiting)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </CardBody>
        </StatCard>
      );
    const rows = sites
      .filter((site) => site.ed !== undefined)
      .sort((a, b) => compareSites(a, b, "ed"))
      .map((site) => ({
        id: site.ed!.id,
        name: site.name,
        href: canOpen(edStatisticsHref(site.ed!.id)) ? edStatisticsHref(site.ed!.id) : undefined,
        entries: site.edEntries,
        acceptedNotPulled: site.edAccepted,
      }));
    return (
      <StatCard
        id="map-below"
        icon={Clock}
        title="Waiting in ED, by ED"
        aside={`${rows.length} EDs`}
        data-testid="ward-statistics-map-below"
      >
        <CardBody>
          <StatisticsEdSwarm rows={rows} testId="ward-statistics-map-ed-swarm" />
        </CardBody>
      </StatCard>
    );
  }

  if (lens === "dis") {
    if (aggregate) {
      const columns = Array.from({ length: 7 }, (_, offset) => {
        const date = calendarDateOf(now + offset * MINUTES_PER_DAY, dayZero);
        const count = sumStatisticsCounts(
          aggregate.wards.map((ward) => ward.dueByDay.find((day) => day.offset === offset)!.count),
        );
        const shown = statisticsCountText(count);
        return {
          id: `day-${offset}`,
          label:
            offset === 0 ? "Today" : date.toLocaleDateString("en-AU", { weekday: "short", timeZone: WARD_TIME_ZONE }),
          ...withheldBar(exactStatisticsCount(count) ?? 0, shown),
        };
      });
      const blocked = aggregate.networkDetails.blocked;
      return (
        <FlushRow layout="halves" id="map-below" data-testid="ward-statistics-map-below">
          <StatCard icon={CalendarClock} title="Expected discharges" aside="Next 7 days">
            <CardBody>
              <ColumnChart columns={columns} gridlines label="Expected discharges across the network, next 7 days" />
            </CardBody>
          </StatCard>
          <StatCard
            icon={Lock}
            title="Discharges held up"
            aside={`${statisticsCountText(blocked.total)} not yet discharged`}
          >
            <CardBody>
              <BarList
                label="Discharges held up, by reason"
                labelWidth="min(15rem, 42%)"
                rows={blocked.byReason.map((tally) => ({
                  id: tally.reason,
                  label: tally.reason,
                  ...withheldBar(exactStatisticsCount(tally.count) ?? 0, statisticsCountText(tally.count)),
                }))}
              />
            </CardBody>
          </StatCard>
        </FlushRow>
      );
    }
    const today = dayOf(now);
    const current = admissions.filter((admission) => admission.state !== "departed" && admission.state !== "pulled");
    const columns = Array.from({ length: 7 }, (_, offset) => {
      const date = calendarDateOf(now + offset * MINUTES_PER_DAY, dayZero);
      return {
        id: `day-${offset}`,
        label:
          offset === 0 ? "Today" : date.toLocaleDateString("en-AU", { weekday: "short", timeZone: WARD_TIME_ZONE }),
        value: current.filter(
          (admission) =>
            admission.expectedDischargeAt !== null &&
            Number.isFinite(admission.expectedDischargeAt) &&
            dayOf(admission.expectedDischargeAt) === today + offset,
        ).length,
      };
    });
    const blocked = blockedDischargesByReason([...admissions]);
    return (
      <FlushRow layout="halves" id="map-below" data-testid="ward-statistics-map-below">
        <StatCard icon={CalendarClock} title="Expected discharges" aside="Next 7 days">
          <CardBody>
            <ColumnChart columns={columns} gridlines label="Expected discharges across the network, next 7 days" />
          </CardBody>
        </StatCard>
        <StatCard icon={Lock} title="Discharges held up" aside={`${blocked.totalCount} not yet discharged`}>
          <CardBody>
            <BarList
              label="Discharges held up, by reason"
              labelWidth="min(15rem, 42%)"
              rows={blocked.tallies.map((tally) => ({ id: tally.reason, label: tally.reason, value: tally.count }))}
            />
          </CardBody>
        </StatCard>
      </FlushRow>
    );
  }

  if (lens === "stay") {
    const wards = sites
      .flatMap((site) => site.wards.map((ward) => ({ ward, site })))
      .filter(({ ward }) => ward.meanStay !== null)
      .sort((a, b) => (b.ward.meanStay ?? 0) - (a.ward.meanStay ?? 0))
      .slice(0, 10);
    const absences = aggregate
      ? aggregate.sites.flatMap((site) =>
          site.pastAbsences === undefined || exactStatisticsCount(site.pastAbsences) === 0
            ? []
            : [{ code: site.code, name: site.name, text: String(statisticsCountText(site.pastAbsences)) }],
        )
      : pastAbsenceRows(
          sites.map((site) => ({ code: site.code, name: site.name, unitIds: site.wards.map((ward) => ward.unit.id) })),
          admissions,
          now,
        );
    return (
      <>
        <StatCard
          id="map-below"
          icon={Clock}
          title="Average completed stay by ward"
          aside="Top 10, days"
          data-testid="ward-statistics-map-below"
        >
          <CardBody>
            <BarList
              label="Average completed stay by ward, top 10"
              labelWidth="min(14rem, 42%)"
              axis
              rows={wards.map(({ ward, site }) => ({
                id: ward.unit.id,
                label: canOpen(wardStatisticsHref(ward.unit.id)) ? (
                  <Link href={wardStatisticsHref(ward.unit.id)}>{ward.unit.name}</Link>
                ) : (
                  ward.unit.name
                ),
                labelText: ward.unit.name,
                sub: site.name,
                value: ward.meanStay ?? 0,
                display: daysText(ward.meanStay ?? 0),
              }))}
            />
          </CardBody>
        </StatCard>
        <PastAbsencesCard rows={absences} />
      </>
    );
  }

  // Beds: ready beds by health service, every service with a ward.
  const services = [...new Set(sites.filter((site) => site.wards.length > 0).map((site) => site.service))].map(
    (service) => {
      const own = sites.filter((site) => site.service === service);
      const beds = own.reduce((sum, site) => sum + site.beds, 0);
      const occupied = own.reduce((sum, site) => sum + site.occupied, 0);
      return {
        service,
        ready: own.reduce((sum, site) => sum + site.ready, 0),
        pct: occupancyPercent({ beds, inUse: occupied }),
        pctText: occupancyText({ beds, inUse: occupied }),
        wards: own.reduce((sum, site) => sum + site.wards.length, 0),
      };
    },
  );
  return (
    <StatCard
      id="map-below"
      icon={MapIcon}
      title="Ready beds by health service"
      aside={`as at ${formatInstant(now)}`}
      data-testid="ward-statistics-map-below"
    >
      <CardBody>
        <BarList
          label="Ready beds by health service"
          labelWidth="min(12rem, 42%)"
          rows={services
            .sort((a, b) => b.ready - a.ready || a.service.localeCompare(b.service))
            .map((row) => ({
              id: row.service,
              label: canOpen(serviceStatisticsHref(row.service)) ? (
                <Link href={serviceStatisticsHref(row.service)}>{row.service}</Link>
              ) : (
                row.service
              ),
              labelText: row.service,
              sub: `${row.pctText === NO_BEDS_TEXT ? NO_BEDS_TEXT : `${row.pctText} in use`} · ${row.wards} ${row.wards === 1 ? "ward" : "wards"}`,
              value: row.ready,
              fill: "ready",
            }))}
        />
      </CardBody>
    </StatCard>
  );
}
