"use client";

import { WARDS_DIFFER_NOTE } from "@/components/ward-management/statistics/ward-case-mix-note";
import type { ExecutiveReportingFoundation } from "./executive-statistics-contract";
import type { StatisticsFigure } from "./statistics-absence";
import type { Unit } from "../ward-model";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, ChevronUp } from "lucide-react";

import {
  BarList,
  FilterChip,
  HeroFigures,
  InfoTip,
  GroupHead,
  Icon,
  PhoneListRow,
  Segmented,
  ShowMoreRow,
  SrOnly,
  StatusGlyph,
  cx,
  tableClasses,
  rowDim,
  useIsPhone,
} from "@/components/wf";
import { SMALL_NUMBER_NOT_SHOWN } from "../ward-access-scope";
import { wardStatisticsHref } from "@/components/ward-management/shell/ward-facade";
import {
  BED_ALERT_THRESHOLD_PERCENT,
  BED_MARKER_TICK_PERCENT,
} from "@/components/ward-management/shell/ward-service-bed-alerts";
import { bedIsOccupied, daysInBed } from "@/components/ward-management/ward-admissions";
import { bedsPendingPreparationToOffer } from "@/components/ward-management/ward-bed-availability";
import { BED_STATE_LABELS, bedStates, networkNamedHolds } from "@/components/ward-management/ward-bed-states";
import {
  IN_USE_CAPTION,
  IN_USE_NOUN,
  OCCUPIED_CAPTION,
  OCCUPIED_NOUN,
  wardBedsInUse,
} from "@/components/ward-management/ward-occupancy";
import { wardServiceOrder } from "@/components/ward-management/ward-derivations";
import type { HealthService } from "@/components/ward-management/ward-model";
import { siteByCode } from "@/components/ward-management/ward-sites";

import { admissionStagePosition } from "./statistics-derivations";
import type { HeldUpContext } from "./statistics-held-up-context";
import { useBrowseAside, useBrowseEmbedded } from "./statistics-browse-slot";
import { StatCard, StatisticsPage, useStatisticsLive } from "./statistics-hero";
import { HeldBackLine, everyCountHeld } from "./statistics-count-list";
import { statisticsSectionById } from "./statistics-sections";
import { ServiceDot } from "./statistics-services-index";
import { PhoneBody, PhoneDotKey, PhoneFullBar, PhoneList, phoneBodyStyles as phone } from "./statistics-phone-parts";
import styles from "./statistics-v6.module.css";
import index from "./statistics-index.module.css";
import list from "./statistics-wards-list.module.css";
import { useExecutiveStatistics, useExecutiveStatisticsControl } from "./executive-statistics-context";
import {
  Bars,
  Foot,
  Grid,
  Occ,
  redesignStyles as redesign,
} from "@/components/ward-management/statistics/redesign/statistics-redesign-parts";
import { useEffectiveWardAccess } from "../shell/ward-access-store";
import {
  ExecutiveStatisticsUnavailable,
  statisticsCountText,
  exactStatisticsCount,
  sumStatisticsCounts,
  withheldBar,
  type StatisticsCount,
} from "./statistics-small-numbers";
import { useShowAll } from "@/components/ward-management/use-printing";

/** A sortable column head: the button inside carries the sort, the cell carries `aria-sort`. */

/** V4-6: the Browse table's occupancy bars draw 60 to 100% (a display window, not a clinical figure). */
const OCC_WINDOW_MIN = 60;

export function SortTh<K extends string>({
  id,
  label,
  sort,
  asc,
  onSort,
  numeric = false,
}: {
  id: K;
  label: string;
  sort: K;
  asc: boolean;
  onSort: (id: K) => void;
  numeric?: boolean;
}) {
  const active = sort === id;
  return (
    <th
      scope="col"
      className={cx(styles.sortTh, numeric && styles.num)}
      aria-sort={active ? (asc ? "ascending" : "descending") : "none"}
    >
      <button type="button" onClick={() => onSort(id)}>
        {label}
        {active ? <Icon icon={asc ? ChevronUp : ChevronDown} size={14} /> : null}
      </button>
    </th>
  );
}

type WardChip = "over" | "none-ready" | "pending" | "pulled" | "blocked";

const plural = (count: StatisticsCount, one: string, many: string) => (count === 1 ? one : many);

/** How much of the list shows before Show more. */
const FIRST_SERVICES = 2;
const FIRST_ROWS = 8;

/**
 * ALL WARDS — the Wards index page (Statistics A, 9 Oct 2026).
 *
 * Every ward on one table, each row the way into that ward's own page. The bed figures are the
 * ruled boxes from `bedStates`, so Ready, Pulled, Closed and Occupied add up to the ward's beds.
 * Being made ready comes from `bedsPendingPreparation` and is already counted inside Ready. A
 * blocked discharge is a current admission carrying a block reason. Stays are measured from the
 * recorded arrival to the board time, for people in a bed now.
 *
 * ⚠️ **The filter chips HIGHLIGHT matching rows and never hide one** (owner rule): a ward that is
 * not shown cannot be seen to be fine.
 */

type WardIndexRow = {
  id: string;
  name: string;
  hospital: string;
  code: string;
  service: HealthService | undefined;
  beds: number;
  occupied: number;
  inUse: number;
  rate: number;
  ready: number;
  pending: number;
  pulled: number;
  closed: number;
  blocked: StatisticsCount;
  longest: number | null;
  mean: number | null;
};
export function StatisticsWardsIndexScreen() {
  const control = useExecutiveStatisticsControl();
  const access = useEffectiveWardAccess();
  return control.executive || access.role === "executive" ? <ExecutiveWardsIndex /> : <OperationalWardsIndex />;
}
function ExecutiveWardsIndex() {
  const data = useExecutiveStatistics();
  const control = useExecutiveStatisticsControl();
  if (!data) return <ExecutiveStatisticsUnavailable />;
  const rows: WardIndexRow[] = data.wards.map((ward) => ({
    id: ward.id,
    name: ward.name,
    hospital: data.catalogue.sites.find((site) => site.code === ward.siteCode)?.name ?? ward.siteCode,
    code: ward.siteCode,
    service: ward.service,
    beds: ward.beds.total,
    occupied: ward.beds.occupied,
    inUse: ward.beds.inUse,
    rate: ward.beds.total > 0 ? Math.round((ward.beds.inUse / ward.beds.total) * 100) : 0,
    ready: ward.beds.ready,
    pending: ward.pendingPreparation,
    pulled: ward.beds.pulled,
    closed: ward.beds.closed,
    blocked: ward.blocked,
    longest: ward.longestStayDays,
    mean: ward.meanCurrentStayDays,
  }));
  return (
    <WardsIndexView
      rows={rows}
      now={data.network.asAt.now}
      paused={control.paused}
      togglePause={control.togglePause}
      scopeLabel={data.network.scope.kind === "service" ? data.network.scope.service : undefined}
      releasedBlockedTotal={data.networkDetails.blockedTotal}
    />
  );
}
function OperationalWardsIndex() {
  const live = useStatisticsLive();
  const { units, admissions, bedReleases, leaveBeds, movements, referrals } = live.state;
  const now = live.now;
  // A16-25 (3.4): a bed named for an incoming patient is held, as on Capacity.
  const namedHolds = useMemo(() => networkNamedHolds(movements, referrals), [movements, referrals]);
  const rows = useMemo(
    () =>
      units.map((unit) => {
        const site = siteByCode(unit.siteCode);
        const states = bedStates(unit, admissions, bedReleases, leaveBeds, namedHolds);
        const current = admissions.filter(
          (admission) => admission.unitId === unit.id && admissionStagePosition(admission) !== "ended",
        );
        const stays = current
          .filter((admission) => bedIsOccupied(admission))
          .map((admission) => daysInBed(admission, now))
          .filter((days): days is number => days !== null);
        return {
          id: unit.id,
          name: unit.name,
          hospital: site?.name ?? unit.siteCode,
          code: unit.siteCode,
          service: site?.service as HealthService | undefined,
          beds: unit.beds,
          occupied: states.occupied,
          // L1: the rate is the one occupancy count, Occupied + Pulled (`ward-occupancy.ts`).
          inUse: wardBedsInUse(unit, admissions, bedReleases),
          rate: unit.beds > 0 ? Math.round((wardBedsInUse(unit, admissions, bedReleases) / unit.beds) * 100) : 0,
          ready: states.ready,
          pending: bedsPendingPreparationToOffer(unit, bedReleases),
          pulled: states.pulled,
          closed: states.closed,
          blocked: current.filter((admission) => admission.blockReason !== null).length,
          longest: stays.length > 0 ? Math.max(...stays) : null,
          mean: stays.length > 0 ? stays.reduce((total, days) => total + days, 0) / stays.length : null,
        };
      }),
    [units, admissions, bedReleases, leaveBeds, namedHolds, now],
  );

  return <WardsIndexView rows={rows} now={now} paused={live.paused} togglePause={live.togglePause} />;
}
function WardsIndexView({
  rows,
  now,
  paused,
  togglePause,
  scopeLabel,
  releasedBlockedTotal,
}: {
  rows: WardIndexRow[];
  now: number;
  paused: boolean;
  togglePause: (() => void) | null;
  scopeLabel?: string;
  releasedBlockedTotal?: StatisticsCount;
}) {
  // Compare is offered only to a desk that may open it (access audit, 31 Oct 2026).
  const section = statisticsSectionById("units");
  if (!section) throw new Error("statistics-sections.ts no longer defines the units section");
  const shown = (count: StatisticsCount) => statisticsCountText(count);
  const positive = (count: StatisticsCount) => {
    const exact = exactStatisticsCount(count);
    return exact === null || exact > 0;
  };
  const [group, setGroup] = useState<"service" | "none">("service");
  const [chips, setChips] = useState<ReadonlySet<WardChip>>(new Set());
  const [showMore, setShowMore] = useState(false);
  const [blockedAll, setBlockedAll] = useShowAll();
  const [stayAll, setStayAll] = useShowAll();
  const isPhone = useIsPhone();
  // Network's Browse card, Wards segment: Network's pressure table leads; only the two charts follow.
  const embedded = useBrowseEmbedded();
  const aside = useBrowseAside();

  type Row = WardIndexRow;

  const matches = (row: Row) =>
    chips.size > 0 &&
    [...chips].every((chip) =>
      chip === "over"
        ? row.rate >= BED_ALERT_THRESHOLD_PERCENT
        : chip === "none-ready"
          ? row.ready === 0
          : chip === "pending"
            ? row.pending > 0
            : chip === "pulled"
              ? row.pulled > 0
              : positive(row.blocked),
    );

  // The redesign's one order (approved 1 Nov 2026, Q135): fullest first, then by name.
  const sorted = useMemo(() => [...rows].sort((a, b) => b.rate - a.rate || a.name.localeCompare(b.name)), [rows]);

  const groups =
    group === "service"
      ? [
          ...wardServiceOrder.map((service) => ({
            service: service as HealthService | undefined,
            rows: sorted.filter((row) => row.service === service),
          })),
          { service: undefined, rows: sorted.filter((row) => row.service === undefined) },
        ].filter((entry) => entry.rows.length > 0)
      : [{ service: undefined, rows: sorted }];

  // a long list opens on its first rows. By service shows the first two services and One
  // list its first eight wards, the rest behind Show more. A pressed chip shows every ward, because
  // highlighting never hides one.
  const everything = showMore || chips.size > 0;
  const visibleGroups = everything
    ? groups
    : group === "service"
      ? groups.slice(0, FIRST_SERVICES)
      : groups.map((entry) => ({ ...entry, rows: entry.rows.slice(0, FIRST_ROWS) }));
  const visibleCount = visibleGroups.reduce((total, entry) => total + entry.rows.length, 0);
  const hiddenServices = groups.length - visibleGroups.length;
  const moreLabel = showMore
    ? "Show fewer"
    : group === "service"
      ? `Show ${hiddenServices} more ${plural(hiddenServices, "service", "services")}, ${rows.length - visibleCount} ${plural(rows.length - visibleCount, "ward", "wards")}`
      : `Show all ${rows.length} wards`;
  const canShowMore = !(
    chips.size > 0 || (group === "service" ? groups.length <= FIRST_SERVICES : rows.length <= FIRST_ROWS)
  );
  const moreButton = canShowMore ? (
    <ShowMoreRow expanded={showMore} onClick={() => setShowMore((more) => !more)}>
      {moreLabel}
    </ShowMoreRow>
  ) : null;

  const toggleChip = (chip: WardChip, pressed: boolean) =>
    setChips((current) => {
      const next = new Set(current);
      if (pressed) next.add(chip);
      else next.delete(chip);
      return next;
    });

  const count = (test: (row: Row) => boolean) => rows.filter(test).length;
  const overLine = count((row) => row.rate >= BED_ALERT_THRESHOLD_PERCENT);
  const noneReady = count((row) => row.ready === 0);
  const readyBeds = rows.reduce((total, row) => total + row.ready, 0);
  const pendingBeds = rows.reduce((total, row) => total + row.pending, 0);
  const pulledBeds = rows.reduce((total, row) => total + row.pulled, 0);
  const blockedTotal = releasedBlockedTotal ?? sumStatisticsCounts(rows.map((row) => row.blocked));
  const matched = count(matches);

  const byMean = rows
    .filter((row): row is Row & { mean: number } => row.mean !== null)
    .sort((a, b) => b.mean - a.mean)
    .slice(0, 10);
  const blockedRows = rows
    .filter((row) => positive(row.blocked))
    .sort((a, b) => (exactStatisticsCount(b.blocked) ?? -1) - (exactStatisticsCount(a.blocked) ?? -1));

  const chipItems: Array<{ id: WardChip; label: string; count: number; tone?: "warning" }> = [
    { id: "over", label: `At or over ${BED_ALERT_THRESHOLD_PERCENT}%`, count: overLine, tone: "warning" },
    { id: "none-ready", label: "None ready", count: noneReady },
    // The redesign's words (Q135); each chip's count is of wards, as the card's meta says.
    { id: "pending", label: "Bed being made ready", count: count((row) => row.pending > 0) },
    { id: "pulled", label: "Pulled bed", count: count((row) => row.pulled > 0) },
    { id: "blocked", label: "Discharge held up", count: count((row) => positive(row.blocked)) },
  ];

  const blockedHeld = everyCountHeld(rows.map((row) => row.blocked));
  const blockedCard = (
    <StatCard
      id="blocked"
      className={index.anchorTarget}
      title={embedded ? "Discharges held up, by ward" : "Discharges held up"}
      meta={
        blockedHeld
          ? undefined
          : `${shown(blockedTotal)} · any date, across ${blockedRows.length} ${plural(blockedRows.length, "ward", "wards")}`
      }
      data-testid="ward-statistics-wards-blocked"
    >
      {blockedRows.length === 0 ? (
        <p className={redesign.empty}>No current admission has a block reason.</p>
      ) : blockedHeld ? (
        <HeldBackLine testId="ward-statistics-wards-blocked-held">
          {blockedRows.length === 1
            ? "1 ward. Its count is held back to protect small numbers."
            : `${blockedRows.length} wards. Each count is held back to protect small numbers.`}
        </HeldBackLine>
      ) : (
        <div className={redesign.bars}>
          <BarList
            label="Current admissions with a block reason, by ward"
            rows={(blockedAll ? blockedRows : blockedRows.slice(0, FIRST_ROWS)).map((row) => ({
              id: row.id,
              label: row.name,
              ...withheldBar(exactStatisticsCount(row.blocked) ?? 0, shown(row.blocked)),
            }))}
          />
        </div>
      )}
      {!blockedHeld && blockedRows.length > 0 ? (
        <Foot
          link={
            blockedRows.length > FIRST_ROWS ? (
              <button
                type="button"
                className={redesign.link}
                aria-expanded={blockedAll}
                onClick={() => setBlockedAll((all) => !all)}
              >
                {blockedAll ? "Show fewer" : `Show all ${blockedRows.length}`}
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            ) : null
          }
        >
          {blockedRows.length > FIRST_ROWS
            ? `Showing ${blockedAll ? blockedRows.length : FIRST_ROWS} of ${blockedRows.length} wards · ${WARDS_DIFFER_NOTE}`
            : WARDS_DIFFER_NOTE}
        </Foot>
      ) : null}
    </StatCard>
  );

  return (
    <StatisticsPage
      section={section}
      navSection="ward"
      testId="ward-statistics-wards-index"
      eyebrowLabel={`Statistics · ${rows.length} ${plural(rows.length, "ward", "wards")}`}
      title="All wards"
      eyebrowDetail={scopeLabel}
      now={now}
      paused={paused}
      onTogglePause={togglePause ?? undefined}
      phone={{
        // the title names the page, as on desktop. It said "14 wards over 85%", the same
        // fact as the Over 85% figure under it, which stays because it is the phone's highlight toggle.
        title: "All wards",
        // Audit 60: a withheld count is said last, never "not shown discharges held up".
        sub: `${readyBeds} ready ${plural(readyBeds, "bed", "beds")} · ${
          shown(blockedTotal) === SMALL_NUMBER_NOT_SHOWN
            ? "discharges held up not shown"
            : `${shown(blockedTotal)} ${plural(blockedTotal, "discharge", "discharges")} held up`
        }`,
        stats: (
          <HeroFigures
            label="Ward figures"
            items={[
              {
                id: "over",
                value: overLine,
                label: `at or over ${BED_ALERT_THRESHOLD_PERCENT}%`,
                tone: overLine > 0 ? "warning" : undefined,
                onClick: () => toggleChip("over", !chips.has("over")),
                pressed: chips.has("over"),
              },
              {
                id: "none-ready",
                value: noneReady,
                label: "none ready",
                onClick: () => toggleChip("none-ready", !chips.has("none-ready")),
                pressed: chips.has("none-ready"),
              },
              // Phone review F-24: "Pulled" alone is shorthand; the desktop label says what it means.
              { id: "pulled", value: pulledBeds, label: "pulled, not arrived" },
            ]}
          />
        ),
      }}
      stats={
        <HeroFigures
          label="Ward figures"
          items={[
            {
              id: "over",
              value: overLine,
              label: `at or over ${BED_ALERT_THRESHOLD_PERCENT}%`,
              tone: overLine > 0 ? "warning" : undefined,
            },
            { id: "none-ready", value: noneReady, label: "none ready" },
            {
              id: "ready",
              value: readyBeds,
              label: pendingBeds > 0 ? `ready beds, ${pendingBeds} being made ready` : "ready beds",
            },
            { id: "pulled", value: pulledBeds, label: "pulled, not arrived" },
            { id: "held-up", value: shown(blockedTotal), label: "discharges held up" },
          ]}
        />
      }
    >
      {isPhone && !embedded ? (
        <PhoneBody testId="ward-statistics-wards-phone">
          <div className={phone.chips} role="group" aria-label="Highlight wards">
            {chipItems
              .filter((chip) => chip.id === "pulled" || chip.id === "blocked")
              .map((chip) => (
                <FilterChip
                  key={chip.id}
                  pressed={chips.has(chip.id)}
                  onPressedChange={(pressed) => toggleChip(chip.id, pressed)}
                >
                  {chip.label}
                </FilterChip>
              ))}
          </div>
          {chips.size > 0 ? (
            <p className={phone.highlightLine} data-testid="ward-statistics-wards-match-count">
              {`${matched} of ${rows.length} highlighted, all rows stay`}
              <button type="button" className={phone.clear} onClick={() => setChips(new Set())}>
                Clear
              </button>
            </p>
          ) : null}
          <Segmented<"service" | "none">
            className={phone.seg}
            size="md"
            label="Group wards"
            value={group}
            onChange={setGroup}
            items={[
              { id: "service", label: "By service" },
              // the desktop switch's own words, so one control has one name.
              { id: "none", label: "One list" },
            ]}
          />
          <PhoneList label="Every ward">
            {visibleGroups.map((entry) => (
              <Fragment key={entry.service ?? "all"}>
                {group === "service" ? (
                  <li className={phone.listHead}>
                    <GroupHead
                      title={
                        // no service colour dot beside the service's own name (calm colour).
                        <span className={phone.dotName}>{entry.service ?? "Service not recorded"}</span>
                      }
                      aside={<b className={phone.mono}>{entry.rows.length}</b>}
                    />
                  </li>
                ) : null}
                {entry.rows.map((row) => {
                  const hit = matches(row);
                  return (
                    <PhoneListRow
                      key={row.id}
                      as="li"
                      className={cx(chips.size > 0 && !hit && phone.dim)}
                      name={row.name}
                      // "held up", the hero's word, and only the parts that are not nought.
                      meta={
                        <>
                          {[
                            row.hospital.replace(
                              / (Memorial |General |Public )?(Hospital|Health Campus|Health Service)$/u,
                              "",
                            ),
                            row.ready > 0 ? `${row.ready} ready` : null,
                            positive(row.blocked)
                              ? shown(row.blocked) === SMALL_NUMBER_NOT_SHOWN
                                ? "held up not shown"
                                : `${shown(row.blocked)} held up`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                          <PhoneFullBar percent={row.rate} />
                        </>
                      }
                      value={
                        <span className={phone.flagged}>
                          {row.rate >= BED_ALERT_THRESHOLD_PERCENT ? <StatusGlyph tone="warning" size={9} /> : null}
                          {row.rate}%
                        </span>
                      }
                      time={<span className={list.beds}>{`${row.inUse} of ${row.beds}`}</span>}
                      href={wardStatisticsHref(row.id)}
                    />
                  );
                })}
              </Fragment>
            ))}
          </PhoneList>
          {moreButton}
          <PhoneDotKey testId="ward-statistics-wards-dot-key">
            {`Amber dot: ${BED_ALERT_THRESHOLD_PERCENT}% or more of beds in use. ${WARDS_DIFFER_NOTE}`}
          </PhoneDotKey>
        </PhoneBody>
      ) : (
        <>
          {embedded ? null : (
            <StatCard
              id="every-ward"
              className={index.anchorTarget}
              title="Every ward"
              meta={
                <span data-testid="ward-statistics-wards-match-count">
                  {chips.size > 0
                    ? `${matched} of ${rows.length} highlighted`
                    : `${rows.length} ${plural(rows.length, "ward", "wards")}`}
                </span>
              }
              action={
                <Segmented
                  label="Group wards"
                  value={group}
                  onChange={setGroup}
                  items={[
                    { id: "service", label: "By service" },
                    { id: "none", label: "One list" },
                  ]}
                />
              }
              data-testid="ward-statistics-wards-table-card"
            >
              <div className={redesign.chips} role="group" aria-label="Highlight wards">
                {chipItems.map((chip) => (
                  <FilterChip
                    key={chip.id}
                    pressed={chips.has(chip.id)}
                    onPressedChange={(pressed) => toggleChip(chip.id, pressed)}
                    count={chip.count}
                    tone={chip.tone}
                  >
                    {chip.label}
                  </FilterChip>
                ))}
              </div>
              <div className={redesign.tableWrap} tabIndex={0} role="region" aria-label="Every ward, scrollable">
                <table className={cx(tableClasses.table, redesign.table)} data-testid="ward-statistics-wards-table">
                  <caption className={styles.srOnly}>
                    Every inpatient ward: in-use percent (occupied or pulled), occupied (in a bed, leave included),
                    ready, being made ready, pulled, closed, blocked, and the longest current stay
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Ward</th>
                      {/* Audit two (#113, D-224): the two definitions were hover-only; one info mark
                        at the list head says both. */}
                      <th scope="col">
                        {IN_USE_NOUN} % {/* V4-6: the bars start at the window's floor so 88% and 94% read apart. */}
                        <small className={redesign.nameSub}>{`bars ${OCC_WINDOW_MIN} to 100%`}</small>{" "}
                        <InfoTip about={`${IN_USE_NOUN} and ${OCCUPIED_NOUN.toLowerCase()}`}>
                          {`${IN_USE_NOUN}: ${IN_USE_CAPTION.toLowerCase()}. ${OCCUPIED_NOUN}: ${OCCUPIED_CAPTION.toLowerCase()}.`}
                        </InfoTip>
                      </th>
                      <th scope="col" className={redesign.r}>
                        {OCCUPIED_NOUN}
                      </th>
                      {[
                        BED_STATE_LABELS.ready,
                        "Making ready",
                        BED_STATE_LABELS.pulled,
                        BED_STATE_LABELS.closed,
                        "Blocked",
                        "Longest stay",
                      ].map((label) => (
                        <th key={label} scope="col" className={redesign.r}>
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleGroups.map((entry) => (
                      <Fragment key={entry.service ?? "all"}>
                        {group === "service" ? (
                          <tr className={redesign.group}>
                            <th scope="colgroup" colSpan={9}>
                              <span>
                                <ServiceDot service={entry.service} />
                                {entry.service ?? "Service not recorded"}
                                <small>{`${entry.rows.length} ${plural(entry.rows.length, "ward", "wards")}`}</small>
                              </span>
                            </th>
                          </tr>
                        ) : null}
                        {entry.rows.map((row) => {
                          const hit = matches(row);
                          const num = (zero: boolean) => cx(redesign.r, tableClasses.num, zero && redesign.zero);
                          return (
                            <tr key={row.id} data-match={hit || undefined} {...rowDim(chips.size > 0 && !hit)}>
                              <th scope="row">
                                <span className={redesign.name}>
                                  <Link href={wardStatisticsHref(row.id)} className={redesign.nameLink}>
                                    {row.name}
                                  </Link>
                                  <small className={redesign.nameSub}>
                                    {group === "none" ? <ServiceDot service={row.service} /> : null}
                                    {row.hospital}
                                  </small>
                                  {hit ? <SrOnly>Highlighted by the chosen filters.</SrOnly> : null}
                                </span>
                              </th>
                              <td>
                                <Occ
                                  pct={row.rate}
                                  threshold={BED_ALERT_THRESHOLD_PERCENT}
                                  marker={BED_MARKER_TICK_PERCENT}
                                  min={OCC_WINDOW_MIN}
                                  label={`${row.name} beds in use`}
                                />
                              </td>
                              <td className={num(false)}>{`${row.occupied} of ${row.beds}`}</td>
                              <td className={num(row.ready === 0)}>{row.ready}</td>
                              <td className={num(row.pending === 0)}>{row.pending}</td>
                              <td className={num(row.pulled === 0)}>{row.pulled}</td>
                              <td className={num(row.closed === 0)}>{row.closed}</td>
                              <td className={num(exactStatisticsCount(row.blocked) === 0)}>{shown(row.blocked)}</td>
                              <td className={num(row.longest === null)}>
                                {row.longest === null ? "none" : `${row.longest} d`}
                              </td>
                            </tr>
                          );
                        })}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              <Foot
                link={
                  canShowMore ? (
                    <button
                      type="button"
                      className={redesign.link}
                      aria-expanded={showMore}
                      onClick={() => setShowMore((more) => !more)}
                    >
                      {moreLabel}
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  ) : null
                }
              >
                Ready leaves out beds being made ready · stays count whole days since arrival · {WARDS_DIFFER_NOTE}
              </Foot>
            </StatCard>
          )}

          <Grid>
            <StatCard
              id="mean-stay"
              className={index.anchorTarget}
              title="Stay so far, people in a bed now"
              meta={`Average days, top ${stayAll ? byMean.length : Math.min(FIRST_ROWS, byMean.length)}`}
              data-testid="ward-statistics-wards-mean-stay"
            >
              {byMean.length === 0 ? (
                <p className={redesign.empty}>Nobody with a recorded arrival is in a bed.</p>
              ) : (
                <Bars
                  label={`Mean stay so far of the people in a bed now, by ward, top ${stayAll ? byMean.length : Math.min(FIRST_ROWS, byMean.length)}`}
                  rows={(stayAll ? byMean : byMean.slice(0, FIRST_ROWS)).map((row) => ({
                    name: row.name,
                    value: row.mean,
                    display: row.mean.toFixed(1),
                  }))}
                />
              )}
              <Foot
                link={
                  byMean.length > FIRST_ROWS ? (
                    <button
                      type="button"
                      className={redesign.link}
                      aria-expanded={stayAll}
                      onClick={() => setStayAll((all) => !all)}
                    >
                      {stayAll ? "Show fewer" : `Show all ${byMean.length}`}
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  ) : null
                }
              >
                From each person’s recorded arrival · {WARDS_DIFFER_NOTE}
              </Foot>
            </StatCard>

            {aside ? (
              <div className={cx(redesign.col, redesign.fill)}>
                {blockedCard}
                {aside}
              </div>
            ) : (
              blockedCard
            )}
          </Grid>
        </>
      )}
    </StatisticsPage>
  );
}

// Shared scalar models for ward detail; these contain public metadata and released counts only.
type PublicWard = ExecutiveReportingFoundation["wards"][number];
export type WardMetadata = Pick<Unit, "id" | "name" | "siteCode" | "beds" | "lockedBeds" | "authorised"> & {
  cohort: string;
};
type CountStatistics =
  | "readyToLeaveCannot"
  | "longStays"
  | "lengthOfStayIncoherentCount"
  | "emptyBedIncoherentCount"
  | "dischargeDateOutcomes";
type WardMeasures = Omit<PublicWard["statistics"], CountStatistics> & {
  readyToLeaveCannot: StatisticsCount;
  longStays: StatisticsCount;
  lengthOfStayIncoherentCount: StatisticsCount;
  emptyBedIncoherentCount: StatisticsCount;
  dischargeDateOutcomes: {
    met: StatisticsCount;
    missed: StatisticsCount;
    moved: StatisticsCount;
    consideredCount: StatisticsCount;
    /** R2-42-03: left by the date, but when it moved is not recorded. Operational desks only. */
    moveTimeUnknown?: number;
  };
};
export type ReadyView = {
  tallies: readonly { reason: string; count: StatisticsCount }[];
  total: StatisticsCount;
  population: StatisticsCount;
  vocabularySize: number;
  shareOfWard: StatisticsFigure;
  /** Left out for the executive view, whose small counts are held back. */
  context?: HeldUpContext;
};
export type WardDetailModel = {
  canOpen: (href: string) => boolean;
  unit: WardMetadata;
  openUnits: WardMetadata[];
  site?: { name: string };
  statistics: WardMeasures;
  capacity: { available: number };
  pendingPreparation: number;
  openBeds: number;
  emptyBeds: number;
  allocatableBeds: number;
  wardOccupancy: { occupied: number; inUse: number; pulled: number };
  occupancyPct: number;
  referrals: { askedAndWaiting: StatisticsCount; everAccepted: StatisticsCount; everDeclined: StatisticsCount };
  ready: ReadyView | null;
  blockedByReasonError: string | null;
  dischargeDates: {
    recorded: StatisticsCount;
    notRecorded: StatisticsCount;
    population: StatisticsCount;
    shareRecorded: StatisticsFigure;
  };
  dueByDay: { offset: number; count: StatisticsCount }[];
  dueThisWeek: StatisticsCount;
  oldestPulled: number | null;
  now: number;
  dayZero: Date;
  paused: boolean;
  togglePause: (() => void) | null;
  countsOnly: boolean;
};
