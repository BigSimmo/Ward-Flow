"use client";

import { inUseBeds } from "@/components/ward-management/ward-occupancy";
import { useMemo, useState, type ReactNode } from "react";

import { BarList, Donut, Quiet, Segmented, SrOnly, cx, tableClasses } from "@/components/wf";
import { HeldBackLine } from "./statistics-count-list";
import { useStatisticsCounts } from "@/components/ward-management/shell/ward-access";
import {
  admissionStagePosition,
  type AdmissionStagePosition,
} from "@/components/ward-management/statistics/statistics-derivations";
import { bedsPendingPreparationToOffer } from "@/components/ward-management/ward-bed-availability";
import { BED_ALERT_THRESHOLD_PERCENT } from "@/components/ward-management/shell/ward-service-bed-alerts";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { totalReadyBedsNow, type ReservationReferral } from "@/components/ward-management/ward-bed-states";
import { BED_STATE_LABELS, bedStates } from "@/components/ward-management/ward-bed-states";
import type { BedRelease, DeclineReason, HealthService, LeaveBed, Unit } from "@/components/ward-management/ward-model";
import { siteByCode } from "@/components/ward-management/ward-sites";

import { StatCard } from "./statistics-hero";
import { axisMax } from "./statistics-axis";
import type { HeldUpContext } from "./statistics-held-up-context";
import {
  withheldBar,
  statisticsCountText,
  exactStatisticsCount,
  type StatisticsCount,
} from "./statistics-small-numbers";
import type { Instant } from "../ward-clock";
import type { ExecutiveReportingFoundation } from "./executive-statistics-contract";
import { useViewSwitchAction } from "./statistics-view-switch-slot";
import styles from "./statistics-v6.module.css";
import {
  BedStack,
  Facts,
  Foot,
  StatCardR,
  Strip,
  Tile,
  redesignStyles as redesign,
} from "@/components/ward-management/statistics/redesign/statistics-redesign-parts";
import { occupancyShare } from "./statistics-occupancy";
import { ServiceDot } from "./statistics-services-index";

/*
 * The three whole-network cards that only the Overview page used to carry (D-77, change 9, 21 Oct
 * 2026): Occupancy by health service, Empty to ready and Admission stages. Summary and Overview
 * became one Network page, so these cards now sit on the Statistics home above Where the pressure
 * is. Overview's other cards (Beds by ward, Declines by reason, Awaiting a decision) repeated what
 * the home page already shows, so they were not carried across. Every figure here is the same count
 * from the same derivation the Overview page printed; nothing was added or recomputed differently.
 */

/** The five services the network reports, in the order the overview has always shown them. */
const NETWORK_SERVICES = [
  { id: "NMHS", name: "North Metro", service: "North Metro" },
  { id: "SMHS", name: "South Metro", service: "South Metro" },
  { id: "EMHS", name: "East Metro", service: "East Metro" },
  { id: "WACHS", name: "Country (WACHS)", service: "WACHS" },
  { id: "PRIV", name: "Private", service: "Private" },
] as const;

const wardsWord = (n: number) => (n === 1 ? "ward" : "wards");

/** "Sir Charles Gairdner Hospital" reads "Sir Charles Gairdner" in a service's hospital list. */
function shortSite(name: string): string {
  return name.replace(/ (Memorial |General |Public )?(Hospital|Health Campus|Health Service)$/, "");
}

type UnitRow = {
  unit: Unit;
  states: ReturnType<typeof bedStates>;
  /** Beds in use (Occupied + Pulled by a stay), the figure Home's occupancy reads. */
  inUse: number;
  rate: number;
  service: string;
};

/** Each ward's bed states and in-use rate (Occupied + Pulled), with the service it reports to. */
export function networkUnitRows(
  units: Unit[],
  admissions: Admission[],
  bedReleases: BedRelease[],
  leaveBeds: LeaveBed[],
  holds: readonly ReservationReferral[] = [],
): UnitRow[] {
  return units.map((unit) => {
    // D-115: a bed named for an incoming patient is Pulled, not Ready, in the four boxes. The
    // in-use rate stays the beds taken by a stay, as Home's occupancy and the 85% line read it.
    const states = bedStates(unit, admissions, bedReleases, leaveBeds, holds);
    const unheld = holds.length === 0 ? states : bedStates(unit, admissions, bedReleases, leaveBeds, []);
    const inUse = inUseBeds(unheld);
    const rate = unit.beds > 0 ? Math.round((inUse / unit.beds) * 100) : 0;
    return { unit, states, inUse, rate, service: siteByCode(unit.siteCode)?.service ?? "Other" };
  });
}

export type NetworkServiceRow = ReturnType<typeof networkServiceRows>[number];

/** One row per health service: beds, bed states, wards over the alert line and its hospitals. */
export function networkServiceRows(unitRows: UnitRow[]) {
  return NETWORK_SERVICES.map((entry) => {
    const rows = unitRows.filter((row) => row.service === entry.service);
    const sum = (pick: (row: UnitRow) => number) => rows.reduce((total, row) => total + pick(row), 0);
    const beds = sum((row) => row.unit.beds);
    const inUse = sum((row) => row.inUse);
    const ready = sum((row) => row.states.ready);
    const closed = sum((row) => row.states.closed);
    const sites = Array.from(
      new Set(rows.map((row) => shortSite(siteByCode(row.unit.siteCode)?.name ?? row.unit.siteCode))),
    );
    return {
      ...entry,
      beds,
      inUse,
      occupied: sum((row) => row.states.occupied),
      ready,
      pulled: sum((row) => row.states.pulled),
      closed,
      over: rows.filter((row) => row.rate >= BED_ALERT_THRESHOLD_PERCENT).length,
      share: beds > 0 ? inUse / beds : 0,
      hospitals: sites.length > 0 ? sites.join(", ") : "Regional units",
    };
  });
}

const ADMISSION_STAGE_LABELS: Record<AdmissionStagePosition, string> = {
  "no-bed-yet": "Admitted, no bed given yet",
  "bed-given-not-arrived": "Bed given, not yet arrived",
  "in-the-bed": "In the bed",
  ended: "Admission has ended",
};

/**
 * One row per admission stage, always all four — the same "every member of a closed vocabulary gets
 * a row, including nought" discipline `declinesByReason` (`statistics-derivations.ts`) already
 * documents, applied here to a network-wide count of admissions in each. Routed through
 * `admissionStagePosition` rather than a second read of `Admission.state`, so a stage renamed or
 * added there fails `tsc` on THIS file rather than quietly leaving a row uncounted here.
 *
 * `ADMISSION_STAGE_LABELS` is typed `Record<AdmissionStagePosition, string>` rather than a hand-
 * written list of the four members: TypeScript requires every key of the union to be present, so a
 * fifth stage added to that type fails this file to compile rather than silently missing a row.
 */
function admissionStageTallies(
  admissions: Admission[],
): { position: AdmissionStagePosition; label: string; count: number }[] {
  const counts: Record<AdmissionStagePosition, number> = {
    "no-bed-yet": 0,
    "bed-given-not-arrived": 0,
    "in-the-bed": 0,
    ended: 0,
  };
  for (const admission of admissions) {
    counts[admissionStagePosition(admission)] += 1;
  }
  return (Object.keys(ADMISSION_STAGE_LABELS) as AdmissionStagePosition[]).map((position) => ({
    position,
    label: ADMISSION_STAGE_LABELS[position],
    count: counts[position],
  }));
}

/**
 * Ready, physically empty and confirmed-allocatable, summed across every unit in the network — the
 * whole-of-prototype capacity picture. Display Ready uses the shared bed states, including a live
 * pull no longer covered by a reduced observation. Empty and Allocatable remain the recorded boxes;
 * the engine's unitCapacity calculation is unchanged.
 */
export function networkCapacity(
  units: Unit[],
  bedReleases: BedRelease[],
  admissions: readonly Admission[],
  holds: readonly ReservationReferral[] = [],
): { ready: number; empty: number; allocatable: number } {
  // Beds ready now: the dictionary's one sum (`READY_NOW_FIGURE`), which reads a ward outside this
  // desk's records through its count-only partition (`Unit.readyOutOfView`, D-210).
  const ready = totalReadyBedsNow(units, admissions, bedReleases, holds);
  let empty = 0;
  let allocatable = 0;
  for (const unit of units) {
    empty += unit.empty.value;
    allocatable += unit.allocatable.value;
  }
  return { ready, empty, allocatable };
}

/**
 * Occupancy by health service. With `onServiceFilter` each service is a button that highlights its
 * wards in the ward table beside it. Without one (the Network page, which has no such table) the
 * services are plain figures and the card does not offer a selection it cannot act on.
 */
function ServiceOccupancyCard({
  className,
  services,
  serviceFilter = null,
  onServiceFilter,
}: {
  className?: string;
  services: NetworkServiceRow[];
  serviceFilter?: string | null;
  onServiceFilter?: (service: string | null) => void;
  /** Beds being made ready, said in the foot of the Network page's strip. */
  preparingCount?: number;
}) {
  // The Network board's first card: Bed board, Journey and Map in its head (owner polish, 3 Nov 2026).
  const viewSwitch = useViewSwitchAction();
  const body = (entry: NetworkServiceRow) => (
    <>
      <span className={styles.serviceTop}>
        <Donut value={entry.share} unknown={entry.beds <= 0} label={`${entry.name} occupancy`} />
        <span className={styles.serviceText}>
          <span className={styles.serviceName}>{entry.name}</span>
          <span className={styles.serviceBeds}>
            {entry.occupied}/{entry.beds} beds
          </span>
          <span className={styles.serviceOver}>
            {entry.over === 0
              ? `No ward at or over ${BED_ALERT_THRESHOLD_PERCENT}%`
              : `${entry.over} ${wardsWord(entry.over)} at or over ${BED_ALERT_THRESHOLD_PERCENT}%`}
          </span>
        </span>
      </span>
      <span className={styles.serviceFigures}>
        <span>
          <b>
            <Quiet>{entry.ready}</Quiet>
          </b>
          {BED_STATE_LABELS.ready}
        </span>
        <span>
          <b>
            <Quiet>{entry.pulled}</Quiet>
          </b>
          {BED_STATE_LABELS.pulled}
        </span>
        <span>
          <b>
            <Quiet>{entry.closed}</Quiet>
          </b>
          {BED_STATE_LABELS.closed}
        </span>
      </span>
      <span className={styles.serviceSites}>{entry.hospitals}</span>
    </>
  );
  if (!onServiceFilter) {
    // The redesign's strip (approved 1 Nov 2026, Q135): one tile per service, its share, the beds in
    // use, pulled, closed and ready as one stacked bar, and the figures under it.
    const beds = services.reduce((sum, entry) => sum + entry.beds, 0);
    return (
      <StatCardR
        id="services"
        className={className}
        title="Occupancy by health service"
        meta={`${beds} beds in ${services.length} ${services.length === 1 ? "service" : "services"} with wards`}
        aside={
          <>
            <span className={redesign.facts} aria-hidden="true">
              In use, pulled, closed, ready and being made ready
            </span>
            {viewSwitch}
          </>
        }
        // Audit four #58: no foot; the hero and the service cards already say ready and closed.
      >
        <Strip label="Occupancy by health service" cols={services.length}>
          {services.map((entry) => {
            // Audit M6: a service with no beds counted reads "—", never 0% in use.
            const percent = entry.beds > 0 ? Math.round(entry.share * 100) : null;
            const hot = percent !== null && percent >= BED_ALERT_THRESHOLD_PERCENT;
            return (
              <Tile
                key={entry.id}
                testId={`ward-statistics-service-tile-${entry.id}`}
                title={
                  <>
                    <ServiceDot service={entry.service as HealthService} />
                    {entry.name}
                  </>
                }
                fig={occupancyShare(percent)}
                slimFig
                unit={`${entry.inUse} of ${entry.beds} beds`}
              >
                <BedStack
                  label={`${entry.name} beds`}
                  used={inUseBeds(entry)}
                  pulled={entry.pulled}
                  closed={entry.closed}
                  ready={entry.ready}
                  beds={entry.beds}
                />
                <Facts
                  items={[
                    // Second visual review (13 Dec 2026): shown only when a ward is at or over the line,
                    // so the five cards never repeat "0 wards at 95%+".
                    ...(entry.over > 0
                      ? [
                          {
                            value: entry.over,
                            label: `${wardsWord(entry.over)} at ${BED_ALERT_THRESHOLD_PERCENT}%+`,
                            tone: hot ? ("warning" as const) : undefined,
                            warn: hot,
                          },
                        ]
                      : []),
                    { value: entry.ready, label: BED_STATE_LABELS.ready.toLowerCase() },
                    { value: entry.pulled, label: BED_STATE_LABELS.pulled.toLowerCase() },
                    { value: entry.closed, label: BED_STATE_LABELS.closed.toLowerCase() },
                    // REG-65: the beds in none of the other states, so the line adds up to the total.
                    ...(entry.beds - entry.inUse - entry.closed - entry.ready > 0
                      ? [{ value: entry.beds - entry.inUse - entry.closed - entry.ready, label: "being made ready" }]
                      : []),
                  ]}
                />
              </Tile>
            );
          })}
        </Strip>
      </StatCardR>
    );
  }
  return (
    <StatCard
      id="services"
      className={className}
      title="Occupancy by health service"
      // "85% line" named nothing; each tile already says how many wards are at or over it.
      aside={<span className={styles.muted}>Select one to highlight its wards</span>}
      action={viewSwitch}
    >
      <div className={styles.serviceGrid} data-testid="ward-statistics-overview-gauges">
        {services.map((entry) => {
          const pressed = serviceFilter === entry.service;
          return (
            <button
              key={entry.id}
              type="button"
              className={styles.serviceTile}
              aria-pressed={pressed}
              onClick={() => onServiceFilter(pressed ? null : entry.service)}
            >
              {body(entry)}
            </button>
          );
        })}
      </div>
    </StatCard>
  );
}

/** Physically empty and allocatable across the network, with the ready split (D-337: no "open for placement"). */
function EmptyToReadyCard({
  capacity,
  closedTotal,
  preparingCount,
}: {
  capacity: { ready: number; empty: number; allocatable: number };
  closedTotal: number;
  preparingCount: number;
  /** Item 2: the age of the ready-bed count, in the shared marker's words. Undefined when no ward has a count time. */
  readyCountMarker?: string;
}) {
  return (
    <StatCardR
      id="empty-to-ready"
      title="Empty to ready"
      data-testid="ward-statistics-overview-capacity-disclosure"
      foot={
        // The bars are one colour, so the split is one plain line, in the hero's own words.
        <Foot>
          <b data-testid="ward-statistics-overview-capacity-ready">{capacity.ready}</b> ready · <b>{closedTotal}</b>{" "}
          closed · <b>{preparingCount}</b> being made ready · Ready is empty, confirmed and not pulled or named
        </Foot>
      }
    >
      <div className={redesign.bars} data-testid="ward-statistics-overview-capacity">
        <BarList
          label="Empty to ready, across the network"
          max={Math.max(1, capacity.empty, capacity.allocatable)}
          rows={[
            {
              id: "empty",
              label: "Physically empty",
              value: capacity.empty,
              display: <span data-testid="ward-statistics-overview-capacity-empty">{capacity.empty}</span>,
            },
            {
              id: "allocatable",
              // Plain words for the ward's own confirmed figure, so "Feed vs ward" can go.
              label: "Confirmed by ward",
              value: capacity.allocatable,
              display: <span data-testid="ward-statistics-overview-capacity-allocatable">{capacity.allocatable}</span>,
            },
          ]}
        />
      </div>
    </StatCardR>
  );
}

/** Admissions in each of the four stages, as a chart or a table. Small counts follow executive mode. */
function AdmissionStagesCard({ admissions }: { admissions: Admission[] }) {
  const stageTallies = useMemo(() => admissionStageTallies(admissions), [admissions]);
  return <AdmissionStagesCardView stageTallies={stageTallies} total={admissions.length} />;
}

function AdmissionStagesCardView({
  stageTallies,
  total,
}: {
  stageTallies: { position: AdmissionStagePosition; label: string; count: StatisticsCount }[];
  total: StatisticsCount;
}) {
  const { small, parts } = useStatisticsCounts();
  const [stagesView, setStagesView] = useState<"chart" | "data">("chart");
  // Executive: the stage parts add up to the total in the table's foot, so they hide together.
  const stagesShown = stageTallies.every((stage) => typeof stage.count === "number")
    ? parts(stageTallies.map((stage) => stage.count as number))
    : stageTallies.map((stage) => statisticsCountText(stage.count, small));
  // Role view (executive): when the small number rule holds back every stage, a chart is four empty
  // bars and a table four "not shown" rows. The card is one sentence, and the switch and total go;
  // the stages stay in the spoken label.
  const allHeld = stageTallies.every((stage) => exactStatisticsCount(stage.count) === null);
  return (
    <StatCardR
      id="admission-stages"
      title="Admission stages"
      aside={
        allHeld ? undefined : (
          <Segmented
            size="sm"
            label="Admission stages view"
            value={stagesView}
            onChange={setStagesView}
            items={[
              { id: "chart", label: "Graph" },
              { id: "data", label: "Table" },
            ]}
          />
        )
      }
      foot={allHeld ? undefined : <Foot>{`${statisticsCountText(total, small)} admissions on record`}</Foot>}
      data-testid="statistics-overview-stages-chart"
    >
      {allHeld ? (
        <HeldBackLine testId="ward-statistics-overview-stages-held">
          {`All ${stageTallies.length} stage counts are held back to protect small numbers.`}
          <SrOnly>{`: ${stageTallies.map((stage) => stage.label).join(", ")}`}</SrOnly>
        </HeldBackLine>
      ) : stagesView === "chart" ? (
        <div className={redesign.bars}>
          <BarList
            label="Admissions by stage"
            max={axisMax(
              stageTallies.map(
                (stage, index) => withheldBar(exactStatisticsCount(stage.count) ?? 0, stagesShown[index]!).value,
              ),
            )}
            rows={stageTallies.map((stage, index) => ({
              id: stage.position,
              label: stage.label,
              ...withheldBar(exactStatisticsCount(stage.count) ?? 0, stagesShown[index]!),
            }))}
          />
        </div>
      ) : (
        <div
          className={redesign.tableWrap}
          tabIndex={0}
          role="region"
          aria-label="Admissions by stage, scrollable table"
        >
          <table className={cx(tableClasses.table, redesign.table)} data-testid="ward-statistics-overview-stage-table">
            <caption className="sr-only">Admissions by stage, synthetic</caption>
            <thead>
              <tr>
                <th scope="col">Stage</th>
                <th scope="col" className={redesign.r}>
                  Admissions
                </th>
              </tr>
            </thead>
            <tbody>
              {stageTallies.map((tally, index) => (
                <tr key={tally.position}>
                  <th scope="row">{tally.label}</th>
                  <td
                    className={cx(redesign.r, tableClasses.num)}
                    data-testid={`ward-statistics-overview-stage-${tally.position}`}
                  >
                    {stagesShown[index]}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className={redesign.total}>
                <th scope="row">All stages</th>
                <td className={cx(redesign.r, tableClasses.num)}>{statisticsCountText(total, small)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </StatCardR>
  );
}

/**
 * Which of the Network page's overview cards to draw: the occupancy strip across the top, or the
 * flow cards (Empty to ready and Admission stages) that sit beside Referrals today (redesign
 * approved 1 Nov 2026, Q135).
 */
export type NetworkOverviewPart = "occupancy" | "flow";
/** The executive board can place the two flow cards apart. */
type ExecutiveOverviewPart = NetworkOverviewPart | "ready" | "stages";

/**
 * The Network page's share of the old Overview, each figure computed from the same live state the
 * rest of the Statistics home reads.
 */
export function NetworkOverviewCards({
  part,
  units,
  admissions,
  bedReleases,
  leaveBeds,
  holds = [],
}: {
  part: NetworkOverviewPart;
  units: Unit[];
  admissions: Admission[];
  bedReleases: BedRelease[];
  leaveBeds: LeaveBed[];
  /** D-115: open journeys and referrals, so a bed named for an incoming patient is not Ready. */
  holds?: readonly ReservationReferral[];
}) {
  const unitRows = useMemo(
    () => networkUnitRows(units, admissions, bedReleases, leaveBeds, holds),
    [units, admissions, bedReleases, leaveBeds, holds],
  );
  const services = useMemo(() => networkServiceRows(unitRows), [unitRows]);
  const capacity = useMemo(
    () => networkCapacity(units, bedReleases, admissions, holds),
    [units, bedReleases, admissions, holds],
  );
  const preparingCount = useMemo(
    () => units.reduce((sum, unit) => sum + bedsPendingPreparationToOffer(unit, bedReleases), 0),
    [units, bedReleases],
  );
  const closedTotal = unitRows.reduce((sum, row) => sum + row.states.closed, 0);
  if (part === "occupancy") {
    return (
      <div data-testid="ward-statistics-network-cards">
        <ServiceOccupancyCard services={services} preparingCount={preparingCount} />
      </div>
    );
  }
  return (
    <>
      <EmptyToReadyCard capacity={capacity} closedTotal={closedTotal} preparingCount={preparingCount} />
      <AdmissionStagesCard admissions={admissions} />
    </>
  );
}

/**
 * Role view (site bed manager, D-80): the Network cards for a site desk. Occupancy by health service
 * keeps every site as bed counts; Admission stages reads its own site's stays. Empty to ready is left
 * out: it is the network's placement funnel, the coordinator's job.
 */
export function SiteOverviewCards({
  part,
  units,
  admissions,
  bedReleases,
  leaveBeds,
  holds = [],
}: {
  part: NetworkOverviewPart;
  units: Unit[];
  admissions: Admission[];
  bedReleases: BedRelease[];
  leaveBeds: LeaveBed[];
  /** D-115: open journeys and referrals, so a bed named for an incoming patient is not Ready. */
  holds?: readonly ReservationReferral[];
}) {
  const services = useMemo(
    () => networkServiceRows(networkUnitRows(units, admissions, bedReleases, leaveBeds, holds)),
    [units, admissions, bedReleases, leaveBeds, holds],
  );
  return part === "occupancy" ? (
    <div data-testid="ward-statistics-network-cards">
      <ServiceOccupancyCard services={services} />
    </div>
  ) : (
    <AdmissionStagesCard admissions={admissions} />
  );
}

/** Public bed aggregates and already-released admission counts use the same cards. */
export function ExecutiveNetworkOverviewCards({
  part,
  data,
}: {
  part: ExecutiveOverviewPart;
  data: ExecutiveReportingFoundation;
}) {
  const services: NetworkServiceRow[] = NETWORK_SERVICES.flatMap((entry) => {
    const service = data.services.find((candidate) => candidate.service === entry.service);
    if (!service) return [];
    const beds = service.beds;
    const sites = data.catalogue.sites
      .filter((site) => site.service === entry.service)
      .map((site) => shortSite(site.name));
    return [
      {
        ...entry,
        beds: beds.total,
        inUse: beds.inUse,
        occupied: beds.occupied,
        ready: beds.ready,
        pulled: beds.pulled,
        closed: beds.closed,
        over: service.wardsOverOccupancyLine,
        share: beds.total > 0 ? beds.inUse / beds.total : 0,
        hospitals: sites.length ? sites.join(", ") : "Regional units",
      },
    ];
  });
  const stageTallies = (Object.keys(ADMISSION_STAGE_LABELS) as AdmissionStagePosition[]).map((position) => ({
    position,
    label: ADMISSION_STAGE_LABELS[position],
    count: data.network.admissionStages[position],
  }));
  if (part === "occupancy") {
    return (
      <div data-testid="ward-statistics-network-cards">
        <ServiceOccupancyCard services={services} preparingCount={data.capacity.pendingPreparation} />
      </div>
    );
  }
  return (
    <>
      {part === "stages" ? null : (
        <EmptyToReadyCard
          capacity={{
            ready: data.capacity.ready,
            empty: data.capacity.empty,
            allocatable: data.capacity.allocatable,
          }}
          closedTotal={data.network.beds.closed}
          preparingCount={data.capacity.pendingPreparation}
        />
      )}
      {part === "ready" ? null : (
        <AdmissionStagesCardView stageTallies={stageTallies} total={data.network.people.admissionsRecorded} />
      )}
    </>
  );
}

type Counted<T, K extends keyof T> = Omit<T, K> & { [P in K]: StatisticsCount };
export type SummaryWard = {
  id: string;
  name: string;
  site: string;
  hospital: string;
  beds: number;
  ready: number;
  /** Ready beds still being made ready after a discharge, said beside Ready so it is never read bare. */
  pendingPreparation: number;
  occupancyRate: number;
  referred: StatisticsCount;
};
export type SummaryEd = {
  id: string;
  name: string;
  site: string;
  waiting: StatisticsCount;
  longest: number | null;
  median: number | null;
  over8: StatisticsCount;
  over24: StatisticsCount;
};
type SummaryDeclines = Omit<
  ReturnType<typeof import("@/components/ward-management/statistics/statistics-derivations").declinesByReason>,
  "totalCount" | "movementsWithDeclinesCount" | "movementCount" | "tallies"
> & {
  totalCount: StatisticsCount;
  movementsWithDeclinesCount: StatisticsCount;
  movementCount: StatisticsCount;
  tallies: { reason: DeclineReason; count: StatisticsCount }[];
};
export type SummaryModel = {
  executive: boolean;
  /** Each health service's beds, for the phone's page-top band (9 Nov 2026). Left out, no band. */
  services?: NetworkServiceRow[];
  eventLog?: readonly import("../ward-event-log").EventLogEntry[];
  directory?: { services: string[]; teams: { id: string; name: string }[]; edIds: string[] };
  now: Instant;
  dayZero: Date;
  paused: boolean;
  togglePause: (() => void) | null;
  scopeLabel: string;
  refused: { count: StatisticsCount; openMovementCount: StatisticsCount; escalatedCount: StatisticsCount };
  preparingCount: number;
  /** Item 2: the age of the ready-bed count, in the shared marker's words. Undefined when no ward has a count time. */
  readyCountMarker?: string;
  totalBeds: number;
  occupiedCount: number;
  inUseCount: number;
  occupiedPct: number | null;
  availableNow: number;
  pendingPreparation: number;
  waitingCount: StatisticsCount;
  stillOpenCount: StatisticsCount;
  admissionsCount: StatisticsCount;
  /** Left today (R-FIGS-12). */
  dischargesCount: StatisticsCount;
  /** Expected to leave today (R-FIGS-12); left out of the executive report, which carries no releases. */
  expectedToLeaveCount?: number;
  /** Due out before midnight but held up, said beside it (N-18). */
  heldUpToLeaveCount?: number;
  arrivals: Counted<
    ReturnType<typeof import("@/components/ward-management/statistics/statistics-derivations").pullToArrival>,
    "measuredCount" | "endedCount" | "awaitingArrivalCount" | "incoherentCount"
  >;
  declinesReadout: { ok: true; value: SummaryDeclines } | { ok: false; statement: string };
  blocked: Omit<
    ReturnType<
      typeof import("@/components/ward-management/statistics/statistics-derivations").blockedDischargesByReason
    >,
    "totalCount" | "admissionCount" | "tallies"
  > & {
    totalCount: StatisticsCount;
    admissionCount: StatisticsCount;
    tallies: { reason: string; count: StatisticsCount }[];
  };
  /** Beside "held up"; left out for the executive view, whose small counts are held back. */
  heldUpContext?: HeldUpContext;
  emergencyDepts: SummaryEd[];
  totalEdWaiting: StatisticsCount;
  networkMedianWait: number | null;
  totalEdOver8: StatisticsCount;
  totalEdOver24: StatisticsCount;
  allPressureWards: SummaryWard[];
  refRaised: StatisticsCount;
  refAccepted: StatisticsCount;
  refDeclined: StatisticsCount;
  refOpen: StatisticsCount;
  arrivalBands: { id: string; label: string; value: StatisticsCount }[];
  parallelReferralCap: number;
};
export type SummarySlots = {
  capacity: ReactNode;
  /** Occupancy by health service, across the top of the board. */
  occupancy: ReactNode;
  /** Empty to ready and Admission stages, beside Referrals today. */
  flow: ReactNode;
  /** The same two cards apart, given only when the small number rule leaves the board short cards to stack. */
  held?: { ready: ReactNode; stages: ReactNode };
  journey: (onShowBoard: () => void) => ReactNode;
  map: ReactNode;
  /** Cards a counts-only desk leaves out: null there. */
  waitingStages: ReactNode;
  questions: ReactNode;
  /** The Forecast track record and ED referrals by hour tiles of Also recorded. */
  forecastTiles: ReactNode;
};
