"use client";

import { splitAbsences } from "@/components/ward-management/ward-absence-words";
import type { Patient } from "@/components/ward-management/ward-patients";
import { bedsPendingPreparationToOffer } from "@/components/ward-management/ward-bed-availability";
import { useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";

import { Button, CardBody, Legend, SrOnly, StatusGlyph, cx, type WfTone } from "@/components/wf";
import type { Admission } from "@/components/ward-management/ward-admissions";
import {
  acceptedNotPulled,
  acceptedReferralsAwaitingPull,
} from "@/components/ward-management/ward-accepted-awaiting-pull";
import { bedStates } from "@/components/ward-management/ward-bed-states";
import { dayOf, type Instant } from "@/components/ward-management/ward-clock";
import { isEdOriginJourney } from "@/components/ward-management/ward-ed-presence";
import { isOpen } from "@/components/ward-management/ward-derivations";
import type {
  BedRelease,
  LeaveBed,
  Movement,
  MovementStage,
  Referral,
  Unit,
} from "@/components/ward-management/ward-model";
import { LONG_WAIT_MINUTES } from "@/components/ward-management/ward-operational-defaults";
import { edWaitPast } from "@/components/ward-management/ward-shared-figures";
import { allEmergencyDepartments, siteByCode } from "@/components/ward-management/ward-sites";
import { stageCopy } from "@/components/ward-management/ward-stage-copy";
import { edStatisticsHref } from "@/components/ward-management/shell/ward-facade";
import {
  BED_ALERT_THRESHOLD_PERCENT,
  BED_MARKER_TICK_PERCENT,
} from "@/components/ward-management/shell/ward-service-bed-alerts";
import { BED_STATE_LABELS } from "@/components/ward-management/ward-bed-states";
import { OCCUPIED_CAPTION, ON_THE_WARD_NOUN } from "@/components/ward-management/ward-occupancy";

import { EdName } from "./statistics-ed-name";
import { StatisticsEdSwarm, type EdSwarmRow } from "./statistics-ed-swarm";
import { occupancyText } from "./statistics-occupancy";
import { LONG_WAIT_HOURS, edStatisticsFigures } from "./statistics-ed-waits";
import { StatCard, useStatisticsLive } from "./statistics-hero";
import { FlushRow, Follow } from "./statistics-layout";
import styles from "./statistics-journey-view.module.css";
import { useViewSwitchAction } from "./statistics-view-switch-slot";
import { useExecutiveStatistics, useExecutiveStatisticsControl } from "./executive-statistics-context";
import type { ExecutiveReportingFoundation, ReleasedCount } from "./executive-statistics-contract";
import {
  ExecutiveStatisticsUnavailable,
  PeopleNotListed,
  exactStatisticsCount,
  statisticsCountText,
  type StatisticsCount,
} from "./statistics-small-numbers";
import { useCanOpenHref } from "../shell/ward-access";
import { useEffectiveWardAccess } from "../shell/ward-access-store";
import { refusalDeclines } from "@/components/ward-management/ward-waitlist";

export type JourneyStageId = "waiting" | "referred" | "accepted" | "moving" | "ward" | "planned" | "discharged";

export type JourneyStage = {
  id: JourneyStageId;
  label: string;
  /** What the figure counts, in a few words. */
  caption: string;
  tone: WfTone;
  count: number;
  breakdown: ReadonlyArray<{ label: string; value: string | number; tone?: WfTone }>;
};

type PresentedJourneyStage = Omit<JourneyStage, "count" | "breakdown"> & {
  count: StatisticsCount | string;
  breakdown: ReadonlyArray<{ label: string; value: string | StatisticsCount; tone?: WfTone }>;
};

const IN_TRANSIT = ["pulled", "handover_ready", "moving"] as const satisfies readonly MovementStage[];

/** Short words, so the breakdown fits a seventh of the row; the stage words are `stageCopy`'s (H-0807). */
const TRANSIT_LABELS: Record<(typeof IN_TRANSIT)[number], string> = {
  pulled: stageCopy.pulled.shortLabel,
  handover_ready: stageCopy.handover_ready.label,
  moving: stageCopy.moving.shortLabel,
};

/** "Royal Perth Hospital" reads "Royal Perth", as the Summary's ED table shortens it. */
const shortSiteName = (name: string) =>
  name
    .replace(/ Emergency Department$/, "")
    .replace(/ (Memorial |General )?(Hospital|Health Campus|Health Service)$/, "");

// Item 2 (30 Nov 2026 rulings): no recorded ED arrival is never past a day.
const waitedPastADay = (movement: Movement, now: Instant) => edWaitPast(movement, now, LONG_WAIT_MINUTES);

/**
 * The patient journey right now, ED to discharge, as seven stages. Each figure is read from the
 * synthetic state with the rules the other statistics screens already use: open movements by stage
 * for the ED side, `bedStates` occupancy for the ward, and the ward page's "Due out, 7 days" and the
 * Summary's "Discharged today" for the way out. The four upstream stages partition all open
 * movements of every origin, including transit. They do not equal the ED-only journey total.
 */
export function journeyStages({
  units,
  admissions,
  bedReleases,
  leaveBeds,
  movements,
  referrals = [],
  patients,
  now,
}: {
  units: readonly Unit[];
  admissions: readonly Admission[];
  bedReleases: BedRelease[];
  leaveBeds: readonly LeaveBed[];
  /** D-115: so a bed named for an accepted referral is not counted as ready. */
  referrals?: readonly Referral[];
  movements: readonly Movement[];
  /** For the recorded legal status that splits the absences (D-493). */
  patients?: readonly Patient[];
  now: Instant;
}): JourneyStage[] {
  const open = movements.filter(isOpen);
  const inStage = (stages: readonly MovementStage[]) => open.filter((movement) => stages.includes(movement.stage));
  const waiting = inStage(["placement_requested"]);
  const referred = inStage(["destination_review"]);
  const accepted = inStage(["accepted_awaiting_bed"]);
  const moving = inStage(IN_TRANSIT);

  const beds = units.reduce(
    (sum, unit) => {
      const states = bedStates(unit, admissions, bedReleases, leaveBeds, [...movements, ...referrals]);
      // D-115 item 6: an absence without leave is a held bed (D-38), counted apart from approved leave.
      // `states.onLeave` already leaves it out (D-332 item 10), so nothing is taken off again.
      // D-493: two counts, on an order (or not known) and voluntary, that add up to everyone absent.
      const split = splitAbsences(
        leaveBeds.filter((bed) => bed.unitId === unit.id),
        { admissions, movements, patients },
      );
      const absent = Math.min(split.absent, states.occupied - states.onLeave);
      const notBack = Math.min(split.notBack, states.occupied - states.onLeave - absent);
      return {
        beds: sum.beds + unit.beds,
        occupied: sum.occupied + states.occupied,
        pulled: sum.pulled + states.pulled,
        ready: sum.ready + states.ready,
        onLeave: sum.onLeave + states.onLeave,
        absent: sum.absent + absent,
        notBack: sum.notBack + notBack,
      };
    },
    { beds: 0, occupied: 0, pulled: 0, ready: 0, onLeave: 0, absent: 0, notBack: 0 },
  );

  const today = dayOf(now);
  // The ward page's "Due out, 7 days": on the ward (not pulled), with a date from today to six days
  // on, by calendar day (time audit T2).
  const planned = admissions.filter(
    (admission) =>
      admission.state !== "departed" &&
      admission.state !== "pulled" &&
      admission.expectedDischargeAt !== null &&
      dayOf(admission.expectedDischargeAt) >= today &&
      dayOf(admission.expectedDischargeAt) - today < 7,
  );
  const plannedOn = (offset: number) =>
    planned.filter((admission) => dayOf(admission.expectedDischargeAt as number) === today + offset).length;
  const left = admissions.filter((admission) => admission.leftAt !== null && dayOf(admission.leftAt) === today);
  const toCommunity = left.filter((admission) => admission.leavingDestination === "discharged-to-the-community");
  const transferred = left.filter((admission) => admission.leavingDestination?.startsWith("transferred-"));

  const pastADay = (list: readonly Movement[]) => list.filter((movement) => waitedPastADay(movement, now)).length;
  const urgent = (list: readonly Movement[]) => list.filter((movement) => movement.flaggedUrgent).length;

  return [
    {
      id: "waiting",
      // Audit 24-4 NA2-05 (Josh, 24 Oct 2026): "Waiting in ED" is the hero's figure; this stage is narrower.
      label: "No ward has answered yet",
      caption: "A bed has been asked for",
      tone: "neutral",
      count: waiting.length,
      breakdown: [
        { label: `Over ${LONG_WAIT_HOURS} h`, value: pastADay(waiting) },
        { label: "Urgent", value: urgent(waiting) },
        { label: "EDs", value: new Set(waiting.filter(isEdOriginJourney).map((movement) => movement.originEdId)).size },
      ],
    },
    {
      id: "referred",
      label: "Referred",
      caption: "A ward is weighing it up",
      tone: "neutral",
      count: referred.length,
      breakdown: [
        { label: `Over ${LONG_WAIT_HOURS} h`, value: pastADay(referred) },
        { label: "Urgent", value: urgent(referred) },
        { label: "Declined", value: referred.filter((movement) => refusalDeclines(movement).length > 0).length },
      ],
    },
    {
      id: "accepted",
      label: "Accepted",
      caption: "No bed pulled yet",
      tone: "success",
      // Clinical sitting 26 Dec 2026, Q14: and those with no movement yet, so the stages split Movements' own total.
      count: accepted.length + acceptedNotPulled(acceptedReferralsAwaitingPull(referrals, units, movements)).length,
      breakdown: [
        { label: `Over ${LONG_WAIT_HOURS} h`, value: pastADay(accepted) },
        { label: "Urgent", value: urgent(accepted) },
        { label: "Wards", value: new Set(accepted.map((movement) => movement.acceptedUnitId)).size },
      ],
    },
    {
      id: "moving",
      label: "Pulled or in transit",
      // WF-17: this count is people (movements), not beds — bed board keeps exact bed counts.
      caption: "People with a bed given, not arrived",
      tone: "info",
      count: moving.length,
      breakdown: IN_TRANSIT.map((stage) => ({
        label: TRANSIT_LABELS[stage],
        value: moving.filter((movement) => movement.stage === stage).length,
      })),
    },
    {
      id: "ward",
      label: ON_THE_WARD_NOUN,
      caption: OCCUPIED_CAPTION,
      tone: "success",
      count: beds.occupied,
      breakdown: [
        // M121 (L1 ruling, D-125): the one occupancy figure, in use (Occupied + Pulled), or "No beds".
        { label: "In use", value: occupancyText({ beds: beds.beds, inUse: beds.occupied + beds.pulled }) },
        { label: "On leave", value: beds.onLeave },
        { label: "Absent without leave", value: beds.absent, tone: beds.absent > 0 ? "danger" : undefined },
        { label: "Not back from leave", value: beds.notBack, tone: beds.notBack > 0 ? "warning" : undefined },
        { label: "Ready beds", value: beds.ready },
      ],
    },
    {
      id: "planned",
      label: "Discharge planned",
      caption: "Date in the next 7 days",
      tone: "info",
      count: planned.length,
      breakdown: [
        { label: "Today", value: plannedOn(0) },
        // D-220: no Held up row of its own; Held up is the by-tomorrow figure, on Capacity.
        { label: "Tomorrow", value: plannedOn(1) },
      ],
    },
    {
      id: "discharged",
      label: "Left since midnight",
      caption: "Stays ended since midnight",
      tone: "success",
      count: left.length,
      breakdown: [
        { label: "Community", value: toCommunity.length },
        { label: "Transferred", value: transferred.length },
        { label: "Other", value: left.length - toCommunity.length - transferred.length },
      ],
    },
  ];
}

/* Ribbon geometry, in viewBox units across and pixels down. */
const VIEW_W = 1000;
const NODE_W = 100;
const RIBBON_H = 210;
const MID = 100;
const NODE_MAX = 112;
const NODE_MIN = 28;

/**
 * Seven stages left to right. Box height grows with the square root of the count, so a ward of 240
 * and a queue of 9 both stay readable, and the bands between them narrow or widen with the flow.
 */
/** The bed bar's axis ticks, in per cent. */
const AXIS_PERCENTS = [0, 50, 100] as const;

const journeyFigureText = (value: string | StatisticsCount) =>
  typeof value === "string" ? value : statisticsCountText(value);
const journeyExactValue = (value: string | StatisticsCount) =>
  typeof value === "string" ? null : exactStatisticsCount(value);

function JourneyRibbon({
  stages,
  selected,
  onSelect,
}: {
  stages: readonly PresentedJourneyStage[];
  selected: JourneyStageId | null;
  onSelect: (id: JourneyStageId) => void;
}) {
  const max = Math.max(1, ...stages.map((stage) => journeyExactValue(stage.count) ?? 0));
  const gap = (VIEW_W - stages.length * NODE_W) / Math.max(1, stages.length - 1);
  const height = (count: string | StatisticsCount) => {
    const exact = journeyExactValue(count);
    return exact === null ? NODE_MIN : Math.max(NODE_MIN, Math.sqrt(exact / max) * NODE_MAX);
  };
  const x = (index: number) => index * (NODE_W + gap);
  const pct = (units: number) => `${(units / VIEW_W) * 100}%`;

  return (
    <div className={styles.ribbonScroll}>
      <div className={styles.ribbon} style={{ height: RIBBON_H }}>
        <svg
          className={styles.bands}
          viewBox={`0 0 ${VIEW_W} ${RIBBON_H}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          {stages.slice(0, -1).map((stage, index) => {
            const a = height(stage.count) * 0.62;
            const b = height(stages[index + 1].count) * 0.62;
            const x1 = x(index) + NODE_W;
            const x2 = x(index + 1);
            const cx = (x1 + x2) / 2;
            return (
              <path
                key={stage.id}
                d={`M${x1} ${MID - a / 2} C${cx} ${MID - a / 2} ${cx} ${MID - b / 2} ${x2} ${MID - b / 2} L${x2} ${MID + b / 2} C${cx} ${MID + b / 2} ${cx} ${MID + a / 2} ${x1} ${MID + a / 2}Z`}
              />
            );
          })}
        </svg>
        <ol className={styles.nodes}>
          {stages.map((stage, index) => {
            const h = height(stage.count);
            const on = selected === stage.id;
            return (
              <li
                key={stage.id}
                className={styles.nodeSlot}
                style={{ left: pct(x(index) - gap * 0.45), width: pct(NODE_W + gap * 0.9) }}
              >
                <button
                  type="button"
                  className={cx(styles.node, on && styles.nodeOn)}
                  aria-pressed={on}
                  aria-label={`${stage.label}: ${journeyFigureText(stage.count)}, ${stage.caption.toLowerCase()}. Show this stage below.`}
                  data-testid={`ward-statistics-journey-node-${stage.id}`}
                  onClick={() => onSelect(stage.id)}
                  style={
                    {
                      "--node-top": `${MID - h / 2}px`,
                      "--node-h": `${h}px`,
                      "--node-w": `${(NODE_W / (NODE_W + gap * 0.9)) * 100}%`,
                    } as CSSProperties
                  }
                >
                  {/* F-55 (A9-36): a worded count ("not shown") is set small on one line, so it is
                      never cut to "not" behind the stage. */}
                  <span className={styles.nodeCount} data-worded={journeyExactValue(stage.count) === null || undefined}>
                    {journeyFigureText(stage.count)}
                  </span>
                  <span className={styles.nodeBox} aria-hidden="true" />
                  <span className={styles.nodeLabel}>
                    <StatusGlyph tone={stage.tone} size={9} />
                    {stage.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

type HospitalRow = {
  code: string;
  name: string;
  wards: number;
  beds: number;
  ready: number;
  pulled: number;
  closed: number;
  occupied: number;
  /** Beds in use for the alert line (Occupied + Pulled by a stay), the figure Home reads. A bed
   *  named for an accepted referral is Pulled in the bar but not yet in use (D-115). */
  inUse: number;
};

type JourneyViewProps = {
  onShowBoard: () => void;
  live?: { state: ReturnType<typeof useStatisticsLive>["state"]; now: Instant };
};

export function StatisticsJourneyView(props: JourneyViewProps) {
  const control = useExecutiveStatisticsControl();
  const data = useExecutiveStatistics();
  const access = useEffectiveWardAccess();
  if (control.executive || access.role === "executive")
    return data ? (
      <ExecutiveJourneyView data={data} onShowBoard={props.onShowBoard} />
    ) : (
      <ExecutiveStatisticsUnavailable />
    );
  return <OperationalJourneyView {...props} />;
}

function OperationalJourneyView({
  onShowBoard,
  live: liveProp,
}: {
  onShowBoard: () => void;
  /** The page's own live state, so pausing the hero holds the journey too. Read here when absent. */
  live?: { state: ReturnType<typeof useStatisticsLive>["state"]; now: Instant };
}) {
  const ownLive = useStatisticsLive();
  const live = liveProp ?? ownLive;
  const { units, admissions, bedReleases, leaveBeds, movements, referrals, patients } = live.state;
  const now = live.now;
  // An ED links to its page only where this desk may open it (access audit, 31 Oct 2026).
  const canOpen = useCanOpenHref();

  const stages = useMemo(
    () => journeyStages({ units, admissions, bedReleases, leaveBeds, movements, referrals, patients, now }),
    [units, admissions, bedReleases, leaveBeds, movements, referrals, patients, now],
  );

  const hospitals = useMemo(() => {
    const bySite = new Map<string, HospitalRow>();
    for (const unit of units) {
      // D-115: a named bed is Pulled, not Ready, in the four boxes; occupancy stays beds in use.
      const states = bedStates(unit, admissions, bedReleases, leaveBeds, [...movements, ...referrals]);
      const row = bySite.get(unit.siteCode) ?? {
        code: unit.siteCode,
        name: shortSiteName(siteByCode(unit.siteCode)?.name ?? unit.siteCode),
        wards: 0,
        beds: 0,
        ready: 0,
        pulled: 0,
        closed: 0,
        occupied: 0,
        inUse: 0,
      };
      const unheld = bedStates(unit, admissions, bedReleases, leaveBeds, []);
      row.inUse += unheld.occupied + unheld.pulled;
      row.wards += 1;
      row.beds += unit.beds;
      row.ready += states.ready;
      row.pulled += states.pulled;
      row.closed += states.closed;
      row.occupied += states.occupied;
      bySite.set(unit.siteCode, row);
    }
    return [...bySite.values()]
      .filter((row) => row.ready > 0)
      .sort((a, b) => b.ready - a.ready || a.name.localeCompare(b.name));
  }, [units, admissions, bedReleases, leaveBeds, movements, referrals]);

  // FLOW-1 (clinical sitting 26 Dec 2026, Q14): accepted, bed not pulled, still in their ED.
  const acceptedPulls = useMemo(
    () => acceptedReferralsAwaitingPull(referrals, units, movements),
    [referrals, units, movements],
  );
  const waitingRows = useMemo<EdSwarmRow[]>(
    () =>
      allEmergencyDepartments()
        .map((ed) => {
          const figures = edStatisticsFigures(movements, ed.id, now, acceptedPulls);
          return {
            id: ed.id,
            href: canOpen(edStatisticsHref(ed.id)) ? edStatisticsHref(ed.id) : undefined,
            entries: figures.waitingMovements,
            acceptedNotPulled: figures.acceptedNotPulled,
            longest: figures.longestWait?.waitMinutes ?? 0,
          };
        })
        .filter((row) => row.entries.length + row.acceptedNotPulled > 0)
        .sort(
          (a, b) =>
            b.entries.length + b.acceptedNotPulled - a.entries.length - a.acceptedNotPulled || b.longest - a.longest,
        )
        .map(({ id, href, entries, acceptedNotPulled }) => ({ id, href, entries, acceptedNotPulled })),
    [movements, now, canOpen, acceptedPulls],
  );
  const totalWaiting = waitingRows.reduce((sum, row) => sum + row.entries.length + (row.acceptedNotPulled ?? 0), 0);
  const totalReady = hospitals.reduce((sum, row) => sum + row.ready, 0);
  const totalPreparing = units.reduce((sum, unit) => sum + bedsPendingPreparationToOffer(unit, bedReleases), 0);

  return (
    <JourneyPresentation
      {...{ onShowBoard, stages, hospitals, waitingRows, totalWaiting, totalReady, totalPreparing }}
    />
  );
}

function ExecutiveJourneyView({ data, onShowBoard }: { data: ExecutiveReportingFoundation; onShowBoard: () => void }) {
  const figure = (value: ExecutiveReportingFoundation["journey"][number]["figure"]): StatisticsCount | string =>
    value.kind === "count" ? value.count : value.kind === "bed" ? value.value : value.text;
  const stages: PresentedJourneyStage[] = data.journey.map((stage) => ({
    ...stage,
    count: figure(stage.figure),
    breakdown: stage.breakdown.map((part) => ({ label: part.label, value: figure(part.figure) })),
  }));
  const hospitals: HospitalRow[] = data.sites
    .filter((site) => site.beds.ready > 0)
    .map((site) => ({
      code: site.code,
      name: shortSiteName(site.name),
      wards: site.wardIds.length,
      beds: site.beds.total,
      ready: site.beds.ready,
      pulled: site.beds.pulled,
      closed: site.beds.closed,
      occupied: site.beds.occupied,
      inUse: site.beds.inUse,
    }))
    .sort((a, b) => b.ready - a.ready || a.name.localeCompare(b.name));
  const waitingSummary = data.emergencyDepartments.map((ed) => ({
    id: ed.id,
    name: ed.name,
    href: data.openableEmergencyDepartmentIds.includes(ed.id) ? edStatisticsHref(ed.id) : null,
    count: ed.onTheList,
  }));
  return (
    <JourneyPresentation
      {...{ onShowBoard, stages, hospitals, waitingSummary }}
      waitingRows={[]}
      // D-220 item 3: under "Waiting in ED", only people still in an ED (open ED movements is its own figure).
      totalWaiting={data.networkDetails.physicalWaiting}
      totalReady={data.network.beds.ready}
      totalPreparing={data.network.beds.beingMadeReady}
    />
  );
}

function JourneyPresentation({
  onShowBoard,
  stages,
  hospitals,
  waitingRows,
  waitingSummary,
  totalWaiting,
  totalReady,
  totalPreparing,
}: {
  onShowBoard: () => void;
  stages: readonly PresentedJourneyStage[];
  hospitals: readonly HospitalRow[];
  waitingRows: readonly EdSwarmRow[];
  waitingSummary?: readonly { id: string; name: string; href: string | null; count: ReleasedCount }[];
  totalWaiting: StatisticsCount;
  totalReady: number;
  totalPreparing: number;
}) {
  const [selected, setSelected] = useState<JourneyStageId | null>(null);
  const viewSwitch = useViewSwitchAction();

  function select(id: JourneyStageId) {
    const next = selected === id ? null : id;
    setSelected(next);
    if (next) document.getElementById(`journey-stage-${next}`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  return (
    <section id="journey" aria-label="Movement" data-testid="ward-statistics-journey-view" className={styles.view}>
      <StatCard
        id="journey-ribbon"
        title="Where people are now"
        aside={<span className={styles.aside}>Choose a stage to see its breakdown</span>}
        action={viewSwitch}
        data-testid="ward-statistics-journey-ribbon"
      >
        <CardBody className={styles.ribbonBody}>
          <JourneyRibbon stages={stages} selected={selected} onSelect={select} />
        </CardBody>
      </StatCard>

      <StatCard
        id="journey-stages"
        title="Each stage"
        aside={<span className={styles.aside}>Whole network</span>}
        data-testid="ward-statistics-journey-stages"
      >
        <CardBody>
          <ol className={styles.band}>
            {stages.map((stage) => (
              <li
                key={stage.id}
                id={`journey-stage-${stage.id}`}
                className={cx(styles.stage, selected === stage.id && styles.stageOn)}
                data-testid={`ward-statistics-journey-stage-${stage.id}`}
                aria-current={selected === stage.id ? "true" : undefined}
              >
                <div className={styles.stageHead}>
                  <h3 className={styles.stageLabel}>
                    <StatusGlyph tone={stage.tone} size={9} />
                    {stage.label}
                  </h3>
                  <p className={styles.stageFigure} data-testid={`ward-statistics-journey-stage-${stage.id}-count`}>
                    {journeyFigureText(stage.count)}
                  </p>
                  <p className={styles.stageCaption}>{stage.caption}</p>
                </div>
                <dl className={styles.breakdown}>
                  {stage.breakdown.map((item) => (
                    <div key={item.label} className={styles.breakdownRow}>
                      <dt>{item.label}</dt>
                      <dd>
                        {item.tone ? <StatusGlyph tone={item.tone} size={9} /> : null}
                        {journeyFigureText(item.value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ol>
        </CardBody>
      </StatCard>

      <FlushRow layout="halves" className={styles.bedsRow}>
        <StatCard
          id="journey-beds"
          title="Where is a bed"
          meta={totalPreparing > 0 ? `${totalReady} ready, ${totalPreparing} being made ready` : `${totalReady} ready`}
          action={
            <Button size="sm" variant="sec" onClick={onShowBoard} data-testid="ward-statistics-journey-open-board">
              Bed board
            </Button>
          }
          data-testid="ward-statistics-journey-beds"
        >
          <CardBody className={styles.bedsBody}>
            <div className={styles.bedsKey}>
              <span role="group" aria-label="Bed status legend">
                <Legend
                  items={[
                    { id: "occupied", label: BED_STATE_LABELS.occupied, fill: "data-1" },
                    { id: "pulled", label: BED_STATE_LABELS.pulled, hatch: true },
                    { id: "closed", label: BED_STATE_LABELS.closed, fill: "closed" },
                    { id: "ready", label: BED_STATE_LABELS.ready, fill: "ready" },
                  ]}
                />
              </span>
              <span className={styles.lineKey}>
                <span className={styles.lineSwatch} aria-hidden="true" />
                {BED_MARKER_TICK_PERCENT}%
              </span>
            </div>
            {hospitals.length === 0 ? (
              <p className={styles.empty}>No ready beds across the network right now.</p>
            ) : (
              <div className={styles.hospitals}>
                <div className={styles.hospitalHead} aria-hidden="true">
                  <span>Hospital</span>
                  <span className={styles.ticks}>
                    {AXIS_PERCENTS.map((percent) => (
                      <span key={percent} style={{ left: `${percent}%` }}>{`${percent}%`}</span>
                    ))}
                  </span>
                  <span className={styles.readyHead}>Ready</span>
                </div>
                <ul className={styles.hospitalList}>
                  {hospitals.map((row) => {
                    const share = (value: number) => `${(value / (row.beds || 1)) * 100}%`;
                    const occupancy = row.beds ? (row.inUse / row.beds) * 100 : 0;
                    const over = occupancy >= BED_ALERT_THRESHOLD_PERCENT;
                    return (
                      <li key={row.code}>
                        <button
                          type="button"
                          className={styles.hospitalRow}
                          onClick={onShowBoard}
                          data-testid={`ward-statistics-journey-hospital-${row.code}`}
                          aria-label={`${row.name}: ${row.ready} ready, ${row.pulled} pulled, ${row.closed} closed, ${row.occupied} occupied of ${row.beds} beds${over ? `, at or over ${BED_ALERT_THRESHOLD_PERCENT}%` : ""}. Open the bed board.`}
                        >
                          <span className={styles.hospitalName}>
                            <strong title={row.name}>{row.name}</strong>
                            <small>
                              {row.wards} {row.wards === 1 ? "ward" : "wards"} · {row.beds} beds
                            </small>
                          </span>
                          <span className={styles.barArea} aria-hidden="true">
                            <i className={cx(styles.guide, styles.guideMid)} />
                            <span className={styles.bar}>
                              {row.occupied > 0 ? (
                                <span className={styles.occupied} style={{ width: share(row.occupied) }} />
                              ) : null}
                              {row.pulled > 0 ? (
                                <span className={styles.pulled} style={{ width: share(row.pulled) }} />
                              ) : null}
                              {row.closed > 0 ? (
                                <span className={styles.closed} style={{ width: share(row.closed) }} />
                              ) : null}
                              <span className={styles.ready} style={{ width: share(row.ready) }} />
                            </span>
                            <i className={styles.alertMark} style={{ left: `${BED_MARKER_TICK_PERCENT}%` }} />
                          </span>
                          <span className={styles.readyCount}>
                            {over ? <StatusGlyph tone="warning" size={9} /> : null}
                            {row.ready}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </CardBody>
        </StatCard>

        <Follow>
          <StatCard
            id="journey-waiting"
            title="Waiting in ED"
            meta={`${statisticsCountText(totalWaiting)} from ${waitingSummary?.length ?? waitingRows.length} ${(waitingSummary?.length ?? waitingRows.length) === 1 ? "ED" : "EDs"}`}
            data-testid="ward-statistics-journey-waiting"
          >
            <CardBody>
              {waitingSummary ? (
                <>
                  <PeopleNotListed />
                  <ul>
                    {waitingSummary.map((row) => (
                      <li key={row.id}>
                        {row.href ? (
                          <Link href={row.href}>
                            <EdName ed={row} />: {statisticsCountText(row.count)}
                          </Link>
                        ) : (
                          <span>
                            <EdName ed={row} />: {statisticsCountText(row.count)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              ) : waitingRows.length === 0 ? (
                <p className={styles.empty}>Nobody waiting in ED.</p>
              ) : (
                <StatisticsEdSwarm
                  rows={waitingRows}
                  labelWidth={128}
                  testId="ward-statistics-journey-swarm"
                  label="Each person waiting in ED, by originating department and time since opening"
                />
              )}
              <SrOnly>
                {waitingSummary
                  ? "Rows link to ED statistics where this desk can open them."
                  : "Each row opens that ED's statistics."}
              </SrOnly>
            </CardBody>
          </StatCard>
        </Follow>
      </FlushRow>
    </section>
  );
}
