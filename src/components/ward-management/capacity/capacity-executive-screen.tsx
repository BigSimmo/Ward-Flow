"use client";

/**
 * WF-06 (live test, 4 Nov 2026): the executive's Capacity link always failed. A signed-in executive
 * receives only the aggregate report (`ExecutiveWorkspace`), never the operational board, so the
 * operational Capacity screen had no workspace to read and fell to the error boundary. This view
 * draws Capacity from that report instead: bed counts only, no patient and no action.
 *
 * Role desk check (29 Nov 2026, D-285): the executive's Capacity takes the coordinator's look. The
 * slate hero "Beds right now" with the same figure row, one quiet "as at" line, then the coordinator's
 * Bed map: a card per ward with its ready figure and bed squares, grouped by service. It stays counts
 * only: no Held up, bed meeting, forecast or bed finder, and a ward card opens nothing. The squares
 * and notes are the shared bed-squares kit, from the report's own counts.
 */
import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

import {
  Card,
  CardHead,
  Hero,
  HeroFigures,
  HeroTop,
  LiveChip,
  SrOnly,
  cx,
  durMinutes,
  useIsPhone,
} from "@/components/wf";
import {
  BED_SQUARE_LABELS,
  BedSquare,
  BedSquares,
  bedSquareCounts,
  bedSquaresNotes,
  type BedSquareState,
} from "@/components/ward-management/bed-squares";
import {
  useExecutiveStatistics,
  useExecutiveStatisticsControl,
} from "@/components/ward-management/statistics/executive-statistics-context";
import type { ExecutiveReportingFoundation } from "@/components/ward-management/statistics/executive-statistics-contract";
import { occupancyText } from "@/components/ward-management/statistics/statistics-occupancy";
import { ExecutiveStatisticsUnavailable } from "@/components/ward-management/statistics/statistics-small-numbers";
import { WardPrototypeFooter } from "@/components/ward-management/shell/ward-prototype-footer";
import { formatInstant, formatSheetMoment, type Instant } from "@/components/ward-management/ward-clock";
import { isBedCountStale } from "@/components/ward-management/ward-clinical-values";
import { oldestBedCountMarker } from "@/components/ward-management/ward-bed-count-marker";
import { useClockZoneLabel } from "@/components/ward-management/use-clock-zone-label";
import { wardServiceOrder } from "@/components/ward-management/ward-derivations";
import { SpelledCodes } from "@/components/ward-management/ward-abbreviations";
import pageTop from "@/components/ward-management/page-top-title.module.css";

import cap from "./capacity-page.module.css";
import styles from "./capacity-executive.module.css";

const FOOTER_NOTE = "Synthetic prototype · bed counts only · Not approved for clinical use";

type ExecutiveWard = ExecutiveReportingFoundation["wards"][number];
type ExecutiveService = ExecutiveReportingFoundation["services"][number];

/** The executive's squares say only what the counts say: ready, being made ready, in use, closed. */
const EXECUTIVE_KEY: readonly BedSquareState[] = ["ready", "prep", "use", "closed"];

/** Phone: the first two services open, the rest folded, as the coordinator's bed map. */
const PHONE_OPEN_GROUPS = 2;

/** The neutral cohort and lock tag, from the record ("Adult · Locked"). */
function executiveWardTag(ward: Pick<ExecutiveWard, "cohort" | "lockedBeds" | "beds">): string {
  const lock = ward.lockedBeds <= 0 ? "Open" : ward.lockedBeds >= ward.beds.total ? "Locked" : "Mixed";
  return `${ward.cohort} · ${lock}`;
}

/**
 * The squares from the report's own bed counts. No discharge hatch: the executive report holds no
 * per-ward discharge count it may show (small numbers), so in use is every bed not ready, being
 * made ready or closed.
 */
function wardSquares(ward: ExecutiveWard) {
  return bedSquareCounts({
    beds: ward.beds.total,
    ready: ward.beds.ready,
    beingMadeReady: ward.beds.beingMadeReady,
    closed: ward.beds.closed,
  });
}

type ServiceGroup = { service: ExecutiveService; wards: ExecutiveWard[] };

/** The coordinator's bed map order (`wardServiceOrder`: North, East, South, WACHS, CAHS, Private). */
const serviceRank = (service: ExecutiveService) => {
  const rank = wardServiceOrder.indexOf(service.service);
  return rank === -1 ? wardServiceOrder.length : rank;
};

function serviceGroups(data: ExecutiveReportingFoundation): ServiceGroup[] {
  return [...data.services]
    .sort((a, b) => serviceRank(a) - serviceRank(b))
    .map((service) => ({ service, wards: data.wards.filter((ward) => ward.service === service.service) }));
}

function inUseText(beds: { total: number; inUse: number }): string {
  return occupancyText({ beds: beds.total, inUse: beds.inUse });
}

export function ExecutiveCapacityScreen() {
  const zone = useClockZoneLabel();
  const data = useExecutiveStatistics();
  const { paused, togglePause } = useExecutiveStatisticsControl();
  const isPhone = useIsPhone();
  // The skip link and the prototype disclosure stay even while the report is absent.
  // A9-17 (PR C): inside the page wrapper, so it never draws unstyled.
  if (!data)
    return (
      <div className={styles.screen} data-ward-design="redesign-2026-10">
        <main id="main-content" className={styles.main} data-testid="ward-capacity-executive-unavailable">
          <ExecutiveStatisticsUnavailable />
          <WardPrototypeFooter testId="ward-capacity-executive-footer" note={FOOTER_NOTE} />
        </main>
      </div>
    );
  const { network } = data;
  // The counts are as at the report's time, which a held report keeps while the board clock moves.
  const asAt = formatInstant(network.asAt.now);
  // PR C's time words (C owns time wording): day, year and the clock's zone label.
  const asAtMoment = formatSheetMoment(network.asAt.now, new Date(network.asAt.dayZero), {
    includeYearAndZone: true,
    zone,
  });
  const beds = network.beds;
  // PR C's scope words: a service-scoped report names its service, as the Capacity hero names a site.
  const scopeService = network.scope.kind === "service" ? network.scope.service : null;
  const groups = serviceGroups(data);
  const prep = beds.beingMadeReady;
  const countAge = oldestBedCountMarker(
    data.wards.map((ward) => ward.confirmedAt),
    network.asAt.now,
  );
  return (
    <div className={styles.screen} data-ward-design="redesign-2026-10" data-testid="ward-capacity-executive-screen">
      <main id="main-content" className={styles.main} data-testid="ward-capacity-executive">
        <Hero
          level={1}
          className={cx(pageTop.hero, styles.hero)}
          eyebrow={scopeService ?? undefined}
          phoneEyebrow={scopeService ? "show" : undefined}
          // The coordinator's title (D-270, pattern A): the bar names the page; the hero says what it shows.
          title={
            <>
              <SrOnly>Capacity, </SrOnly>
              Beds <span className={pageTop.soft}>right now</span>
            </>
          }
          aside={<LiveChip state={paused ? "paused" : "live"} onHero onTogglePause={togglePause ?? undefined} />}
        >
          <HeroTop
            quickBar={false}
            figures={
              <HeroFigures
                label={scopeService ? `${scopeService} beds` : "Network beds"}
                testId="ward-capacity-executive-figures"
                items={[
                  {
                    id: "ready",
                    value: beds.ready,
                    unit: `/ ${beds.total}`,
                    // As the coordinator's Ready: beds being made ready are said beside it, and a
                    // phone sets them as the figure's quiet second line.
                    label: prep && !isPhone ? `Ready, ${prep} being made ready` : "Ready",
                    sub: prep && isPhone ? `${prep} being made ready` : undefined,
                    testId: "ward-capacity-executive-ready",
                  },
                  {
                    id: "in-use",
                    value: inUseText(beds),
                    label: "In use",
                    testId: "ward-capacity-executive-in-use",
                  },
                  {
                    id: "closed",
                    value: beds.closed,
                    label: "Closed",
                    testId: "ward-capacity-executive-closed",
                  },
                ]}
              />
            }
            pill={
              // One quiet line, not a pill: the time the counts were taken.
              <p className={styles.asAt} data-testid="ward-capacity-executive-as-at">
                Report taken {asAtMoment}
                {countAge ? ` · ${countAge}` : null} · bed counts only
                {paused ? " · report paused" : ""}
              </p>
            }
          />
        </Hero>
        <ExecutiveBedMap
          groups={groups}
          now={network.asAt.now}
          asAt={asAt}
          foldLater={isPhone}
          showEmpty={scopeService === null}
        />
        <WardPrototypeFooter testId="ward-capacity-executive-footer" note={FOOTER_NOTE} />
      </main>
    </div>
  );
}

/** The key for the four states the executive squares draw, at the top of the map. */
function ExecutiveKey() {
  return (
    <p className={styles.key} aria-label="Bed map key" data-testid="ward-capacity-executive-key">
      {EXECUTIVE_KEY.map((state) => (
        <span key={state} className={styles.keyItem}>
          <BedSquare state={state} />
          {/* REG-65: the ward notes name pulled beds, and the squares count them as in use. */}
          {state === "use" ? "In use, pulled beds included" : BED_SQUARE_LABELS[state]}
        </span>
      ))}
    </p>
  );
}

/**
 * The coordinator's Bed map, counts only: services as folding heads with their ready, in use and
 * closed figures, and a card per ward with its ready figure, squares, tag and note line. A ward card
 * is not a button: the executive opens no ward drawer.
 */
function ExecutiveBedMap({
  groups,
  now,
  asAt,
  foldLater,
  showEmpty,
}: {
  groups: readonly ServiceGroup[];
  /** The report's time, which each ward count's age is measured to. */
  now: Instant;
  asAt: string;
  /** Phone: only the first two services with wards start open. A tablet or desktop opens every one. */
  foldLater: boolean;
  /** A service-scoped report holds its own service only, so it names no empty service. */
  showEmpty: boolean;
}) {
  const withWards = groups.filter((group) => group.wards.length > 0);
  const firstOpen = new Set<string>(withWards.slice(0, PHONE_OPEN_GROUPS).map((group) => group.service.service));
  // Only the reader's own folds are kept; the starting state follows the layout.
  const [chosen, setChosen] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const startsOpen = (service: string) => !foldLater || firstOpen.has(service);
  const isOpen = (service: string) => chosen.get(service) ?? startsOpen(service);
  const toggle = (service: string) => setChosen((current) => new Map([...current, [service, !isOpen(service)]]));
  const wardCount = withWards.reduce((sum, group) => sum + group.wards.length, 0);
  return (
    <Card aria-labelledby="ward-capacity-executive-beds" className={cx(cap.mapCard, styles.card)}>
      <CardHead
        id="ward-capacity-executive-beds"
        title="Bed map"
        meta={`${wardCount} ${wardCount === 1 ? "ward" : "wards"} · report taken ${asAt}`}
      />
      <ExecutiveKey />
      <div className={cap.mapBody} data-testid="ward-capacity-executive-list">
        {withWards.map(({ service, wards }) => {
          const name = service.service;
          const open = isOpen(name);
          const panelId = `ward-capacity-executive-map-${name.replace(/\W+/gu, "-").toLowerCase()}`;
          const Chevron = open ? ChevronDown : ChevronRight;
          return (
            <section
              key={name}
              className={cap.mapGroup}
              aria-label={`${name} bed map`}
              data-testid={`ward-capacity-executive-group-${name}`}
            >
              <h3 className={cap.mapGroupHead}>
                <button
                  type="button"
                  className={cap.mapGroupToggle}
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={() => toggle(name)}
                >
                  <Chevron strokeWidth={1.75} size={14} aria-hidden="true" />
                  <span className={cap.mapGroupName}>
                    <SpelledCodes text={name} />
                  </span>
                  <span className={cap.muted}>
                    {wards.length} {wards.length === 1 ? "ward" : "wards"}
                  </span>
                  <span className={cap.mapGroupFigures} data-testid={`ward-capacity-executive-service-${name}`}>
                    <b>{service.beds.ready}</b> ready · <b>{inUseText(service.beds)}</b> in use · {service.beds.closed}{" "}
                    closed
                    {service.beds.beingMadeReady > 0 ? ` · ${service.beds.beingMadeReady} being made ready` : null}
                  </span>
                </button>
              </h3>
              <ul id={panelId} hidden={!open} className={styles.grid}>
                {wards.map((ward) => (
                  <li key={ward.id} className={styles.ward}>
                    <span className={cap.wardName}>
                      <SpelledCodes text={ward.name} />
                    </span>
                    <BedSquares
                      figure="lg"
                      counts={wardSquares(ward)}
                      tag={executiveWardTag(ward)}
                      // Counts only: no admit windows, staff requests, held up or review dates.
                      // REG-282: a count past the shared limit says its age, as the coordinator's map does.
                      notes={bedSquaresNotes({
                        staleFor: isBedCountStale(ward.confirmedAt, now)
                          ? durMinutes(Math.max(0, now - ward.confirmedAt))
                          : undefined,
                        pulled: ward.beds.pulled,
                        prep: ward.beds.beingMadeReady,
                        closed: ward.beds.closed,
                        onLeave: ward.beds.onLeave,
                      })}
                      testId={`ward-capacity-executive-ward-${ward.id}`}
                    />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {/* An empty service is said in words, never dropped, at the map's foot (the coordinator's rule). */}
        {showEmpty
          ? groups
              .filter((group) => group.wards.length === 0)
              .map(({ service }) => (
                <p key={service.service} className={cap.mapEmpty}>
                  <SpelledCodes text={`${service.service} has no inpatient unit reporting to this board.`} />
                </p>
              ))
          : null}
      </div>
    </Card>
  );
}
