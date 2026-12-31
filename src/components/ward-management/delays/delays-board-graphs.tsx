"use client";

// Legal times as typed (Josh, 30 Oct 2026, decision 1; D-93): a dot's tip names the recorded form time as typed, with its warning words, never a countdown.

/**
 * The three graphs under the Delays table. Each one filters the table rather than drilling into
 * a page of its own: a lane label, a matrix cell or a half-hour column narrows the table, and a
 * dot opens that person's row. Every graph draws everyone waiting: the spread dims the dots a
 * filter hides, while the runway and the matrix keep counting everyone so the whole picture stays.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChartScatter, Clock4, Columns3, Grid2x2, Rows3, type LucideIcon } from "lucide-react";

import { type Instant, splitDuration } from "@/components/ward-management/ward-clock";
import { usePatientOf } from "@/components/ward-management/ward-patient-name";
import { StatusGlyph } from "@/components/wf";
import {
  DELAY_CAUSE_ORDER,
  FORM_TIME_PASSED_TITLE,
  SEVERE_CAUSES,
  type DelayCause,
  type DelayOwnerId,
} from "./delays-derivations";
import { rowReason } from "./delays-board-stores";
import type { CatchmentOrigin } from "./delays-view-model";
import {
  BOARD_OWNERS,
  H24,
  H8,
  RUNWAY_WINDOW,
  hoursWord,
  OVER_8H,
  byWait,
  waitText,
  SPREAD_TICKS,
  WAIT_BANDS,
  bandCounts,
  unrecordedCount,
  catchmentName,
  hasFilters,
  isOver8hInEd,
  rowTone,
  spreadX,
  type BoardFilters,
  type BoardRow,
  type RunwayBin,
} from "./delays-board-model";
import { BandBar } from "./delays-board-parts";
import { useWaitingDeskWords } from "./waiting-desk-words";
import styles from "./delays-board.module.css";
import polish from "./waiting-polish.module.css";
import { NextCrossings } from "./waiting-next-crossings";

import { useDueSoonThresholds, useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { standingSuffix, typedTimeStanding } from "@/components/ward-management/legal-forms/legal-forms-view";
import { typedTimePhrase } from "@/components/ward-management/legal-forms/legal-time-as-typed";
import { targetHoursText } from "@/components/ward-management/ward-target-hours";
type Graph = "spread" | "runway" | "matrix";

const SHORT_CAUSE: Record<DelayCause, string> = {
  legal_breached: FORM_TIME_PASSED_TITLE,
  legal_expiring: "Form due",
  no_eligible_bed: "No bed",
  awaiting_ward_answer: "Ward answer",
  bed_pull_expired: "Time passed",
  awaiting_bed_ready: "Bed ready",
  awaiting_transport: "Transport",
  patient_or_family: "Family",
  awaiting_coordinator: "On you",
};

type Props = {
  rows: BoardRow[];
  shown: BoardRow[];
  bins: RunwayBin[];
  now: Instant;
  filters: BoardFilters;
  catchments: CatchmentOrigin[];
  selectedId: string | null;
  onFilters: (patch: Partial<BoardFilters>, toFlat?: boolean) => void;
  onClear: () => void;
  onPick: (id: string) => void;
  onToTable: () => void;
};

type Tip = { x: number; y: number; body: ReactNode } | null;

const hoursOrDuration = (minutes: number) => (minutes % 60 === 0 ? `${minutes / 60} h` : splitDuration(minutes));

/** Assumed plot width for keeping dots apart; the plot itself is fluid. */
/** Width assumed before the plot is measured (and in jsdom); the real width replaces it. */
const ASSUMED_PLOT_WIDTH = 900;
const DOT = 15;
/** Round 4: the most dots stacked at one wait before the pile says "+n". */
const STACK = 5;

function LaneLabel({ label, count, over8 }: { label: string; count: number; over8: number }) {
  return (
    <>
      <b>{label}</b>
      <small>
        <span className={styles.num}>{count}</span> waiting
        {over8 > 0 ? (
          <>
            {" · "}
            <StatusGlyph tone="warning" size={9} />
            <span className={styles.num}>{over8}</span> {`over ${H8}`}
          </>
        ) : null}
      </small>
    </>
  );
}

function Spread({
  rows,
  now,
  shown,
  filters,
  catchments,
  selectedId,
  lanes,
  onFilters,
  onPick,
  onTip,
}: Pick<Props, "rows" | "now" | "shown" | "filters" | "catchments" | "selectedId" | "onFilters" | "onPick"> & {
  lanes: "owner" | "origin";
  onTip: (event: React.MouseEvent | null, body?: ReactNode) => void;
}) {
  const thresholds = useDueSoonThresholds();
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  const patientOf = usePatientOf();
  // Role views (`waiting-desk-words.ts`): "on you" is said from the desk's side.
  const desk = useWaitingDeskWords();
  // Dots are kept apart in real pixels, so measure the plot rather than assume its width.
  const measureRef = useRef<HTMLDivElement>(null);
  const [plotWidth, setPlotWidth] = useState(ASSUMED_PLOT_WIDTH);
  useEffect(() => {
    const plot = measureRef.current;
    if (plot === null || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (plot.clientWidth > 0) setPlotWidth(plot.clientWidth);
    });
    observer.observe(plot);
    return () => {
      observer.disconnect();
    };
  }, []);
  const PLOT_WIDTH = plotWidth;
  const visible = new Set(shown.map((row) => row.movement.id));
  const anyFilter = visible.size !== rows.length;
  const laneList =
    lanes === "owner"
      ? BOARD_OWNERS.map((owner) => ({
          id: owner.id as string,
          label: desk.ownerName(owner.id),
          pressed: filters.owner === owner.id,
          rows: rows.filter((row) => row.owner === owner.id),
          press: () => {
            onFilters({ owner: filters.owner === owner.id ? null : owner.id, cause: null });
          },
        }))
      : catchments.map((origin) => ({
          id: origin as string,
          label: catchmentName(origin),
          pressed: filters.origin === origin,
          rows: rows.filter((row) => row.origin === origin),
          press: () => {
            onFilters({ origin: filters.origin === origin ? null : origin });
          },
        }));
  const grid = (
    <>
      {[240, 720, 960, 1200].map((minutes) => (
        <span key={minutes} className={styles.gGrid} style={{ left: `${spreadX(minutes)}%` }} />
      ))}
      <span className={styles.g8} style={{ left: `${spreadX(OVER_8H)}%` }} />
    </>
  );
  // N-08: the lane counts include people the time line cannot place, so say how many.
  const unplotted = laneList.reduce((sum, lane) => sum + lane.rows.filter((row) => row.arrivalNotRecorded).length, 0);
  const chart = (
    <div className={`${styles.gDots} ${polish.spread}`}>
      {laneList.map((lane, laneIndex) => {
        // N-08: no arrival time means no place on the time line.
        const sorted = lane.rows.filter((row) => !row.arrivalNotRecorded).sort(byWait);
        const placed: { x: number; y: number; row: BoardRow }[] = [];
        const overflow: { x: number; n: number; laneIndex: number }[] = [];
        for (const row of sorted) {
          // Clamped so a dot at 0h or 7d keeps its whole circle inside the lane.
          const x = Math.min(PLOT_WIDTH - DOT / 2, Math.max(DOT / 2, (spreadX(row.waited) / 100) * PLOT_WIDTH));
          // Round 4: dots stack upward from one baseline, at most STACK high; a taller pile ends in
          // a "+n" so a crowd of short waits no longer towers over the lane.
          let y = -1;
          for (let step = 0; step < STACK; step += 1) {
            if (!placed.some((p) => Math.abs(p.x - x) < DOT && p.y === step)) {
              y = step;
              break;
            }
          }
          if (y < 0) {
            const pile = overflow.find((o) => Math.abs(o.x - x) < DOT);
            if (pile) pile.n += 1;
            else overflow.push({ x, n: 1, laneIndex });
            continue;
          }
          placed.push({ x, y, row });
        }
        const rowsUsed = Math.max(1, ...placed.map((p) => p.y + 1));
        const height = rowsUsed * DOT + 26;
        // Item 76: over 8h counts only people still in an ED, as the hero and the tiles do.
        const over8 = lane.rows.filter(isOver8hInEd).length;
        return (
          <div key={lane.id} className={styles.gLane}>
            {/* An empty lane is a label, not a filter that would empty the table. An already pressed
                one stays a button so its filter can still be removed. */}
            {lane.rows.length > 0 || lane.pressed ? (
              <button
                type="button"
                className={styles.gLaneL}
                aria-pressed={lane.pressed}
                aria-label={`${lane.label}, ${lane.rows.length} waiting, ${over8} over ${H8}. Filter the table`}
                onClick={lane.press}
              >
                <LaneLabel label={lane.label} count={lane.rows.length} over8={over8} />
              </button>
            ) : (
              <div className={styles.gLaneL}>
                <LaneLabel label={lane.label} count={0} over8={0} />
              </div>
            )}
            <div className={styles.gPlot} style={{ height }} ref={laneIndex === 0 ? measureRef : undefined}>
              {grid}
              {laneIndex === 0 ? (
                <span className={polish.mark8} style={{ left: `${spreadX(OVER_8H)}%` }} aria-hidden="true">
                  {H8}
                </span>
              ) : null}
              {placed.map(({ x, y, row }) => {
                const name = patientOf(row.movement).formalName;
                const label = `${name}, ${row.arrivalNotRecorded ? waitText(row) : `waited ${waitText(row)}`}, ${rowReason(row, now, desk.causeTitle)}`;
                return (
                  <button
                    key={row.movement.id}
                    type="button"
                    className={styles.gDot}
                    data-dim={anyFilter && !visible.has(row.movement.id) ? "true" : undefined}
                    aria-pressed={selectedId === row.movement.id}
                    aria-label={label}
                    style={{ left: `${(x / PLOT_WIDTH) * 100}%`, top: `calc(100% - ${13 + y * DOT + DOT / 2}px)` }}
                    onClick={() => {
                      onTip(null);
                      onPick(row.movement.id);
                    }}
                    onMouseMove={(event) =>
                      onTip(
                        event,
                        <>
                          <b>{name}</b>
                          <br />
                          <span className={styles.num}>{waitText(row)}</span>
                          {` · ${rowReason(row, now, desk.causeTitle)}`}
                          {row.dueIn !== undefined && row.movement.legalForm ? (
                            <>
                              <br />
                              {`Form ${row.movement.legalForm.code} ${typedTimePhrase(now + row.dueIn, now, dayZero)}${standingSuffix(typedTimeStanding(row.movement, now, thresholds))}`}
                            </>
                          ) : null}
                        </>,
                      )
                    }
                    onMouseLeave={() => {
                      onTip(null);
                    }}
                  >
                    <StatusGlyph tone={rowTone(row, thresholds)} size={10} />
                  </button>
                );
              })}
              {overflow.map((pile) => (
                <span
                  key={pile.x}
                  className={polish.spreadMore}
                  style={{ left: `${(pile.x / PLOT_WIDTH) * 100}%`, bottom: `${13 + STACK * DOT}px` }}
                >
                  {`+${pile.n}`}
                </span>
              ))}
              {lane.rows.length === 0 ? <span className={`${styles.mute} ${styles.gNone}`}>Nobody waiting</span> : null}
            </div>
          </div>
        );
      })}
      <div className={`${styles.gLane} ${styles.gAxis}`} aria-hidden="true">
        <span />
        <div className={styles.gTicks}>
          {SPREAD_TICKS.map(([minutes, label]) => (
            <span key={label} style={{ left: `${spreadX(minutes)}%` }}>
              {label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
  return (
    <>
      {chart}
      {unplotted > 0 ? <p className={polish.unplotted}>{`${unplotted} with no arrival time, not plotted`}</p> : null}
    </>
  );
}

function Matrix({
  rows,
  filters,
  catchments,
  cols,
  onFilters,
  onTip,
}: Pick<Props, "rows" | "filters" | "catchments" | "onFilters"> & {
  cols: "owner" | "cause";
  onTip: (event: React.MouseEvent | null, body?: ReactNode) => void;
}) {
  const patientOf = usePatientOf();
  // Role views (`waiting-desk-words.ts`): the coordinator's move is named, not "On you".
  const desk = useWaitingDeskWords();
  const byOwner = cols === "owner";
  const columns = byOwner
    ? BOARD_OWNERS.map((owner) => ({
        id: owner.id as string,
        label: desk.ownerName(owner.id),
        severe: false,
        match: (row: BoardRow) => row.owner === owner.id,
      }))
    : DELAY_CAUSE_ORDER.filter((cause) => rows.some((row) => row.cause === cause)).map((cause) => ({
        id: cause as string,
        label: desk.shortCause(cause, SHORT_CAUSE[cause]),
        severe: SEVERE_CAUSES.includes(cause),
        match: (row: BoardRow) => row.cause === cause,
      }));
  const isOn = (origin: CatchmentOrigin, id: string) =>
    filters.origin === origin && (byOwner ? filters.owner === id && filters.cause === null : filters.cause === id);
  const press = (origin: CatchmentOrigin, id: string) => {
    if (isOn(origin, id)) onFilters({ origin: null, owner: null, cause: null });
    else if (byOwner) onFilters({ origin, owner: id as DelayOwnerId, cause: null });
    else onFilters({ origin, cause: id as DelayCause, owner: null });
  };
  return (
    <div className={`${styles.gMx} ${polish.mx}`}>
      <div
        className={styles.mxG}
        style={{
          gridTemplateColumns: `minmax(7.5rem, 8rem) repeat(${columns.length}, minmax(4.5rem, 1fr)) minmax(5rem, 6rem)`,
        }}
      >
        <span />
        {columns.map((column) => (
          <span key={column.id} className={styles.mxH}>
            {column.severe ? <StatusGlyph tone="danger" size={9} /> : null}
            {column.label}
          </span>
        ))}
        <span className={styles.mxH}>All</span>
        {catchments.map((origin) => {
          const inOrigin = rows.filter((row) => row.origin === origin);
          return [
            <span key={`${origin}-label`} className={styles.mxR}>
              <b>{catchmentName(origin)}</b>
              <small className={styles.mute}>{`${inOrigin.length} waiting`}</small>
            </span>,
            ...columns.map((column) => {
              const cell = inOrigin.filter(column.match);
              const n = cell.length;
              const over8 = cell.filter(isOver8hInEd).length;
              const on = isOn(origin, column.id);
              return (
                <button
                  key={`${origin}-${column.id}`}
                  type="button"
                  className={`${styles.mxC} ${on ? styles.mxOn : ""} ${n === 0 ? styles.mxZero : ""}`}
                  aria-pressed={on}
                  aria-label={`${catchmentName(origin)}, ${column.label}: ${n} waiting, ${over8} over ${H8}`}
                  disabled={n === 0 && !on}
                  onClick={() => {
                    press(origin, column.id);
                  }}
                  onMouseMove={(event) =>
                    onTip(
                      event,
                      <>
                        <b>{`${catchmentName(origin)} · ${column.label}`}</b>
                        <br />
                        {`${n} waiting`}
                        {cell.slice(0, 3).map((row) => (
                          <span key={row.movement.id}>
                            <br />
                            {`${patientOf(row.movement).formalName} · ${waitText(row)}`}
                          </span>
                        ))}
                      </>,
                    )
                  }
                  onMouseLeave={() => {
                    onTip(null);
                  }}
                >
                  {/* Note 8, issue 6 (Josh, 8 Nov 2026): plain boxes, no shading. Each says its count,
                      an amber tag for how many are over 8h and its wait bands. Items 21, 25 and 48 (30 Nov
                      2026 rulings): the tag never turns red for a wait over 24h (D-24, D-194 item 3). */}
                  {n === 0 ? (
                    <span className={polish.mxNone}>None</span>
                  ) : (
                    <>
                      <span className={polish.mxTop}>
                        <span className={`${styles.mxN} ${styles.num} ${polish.mxN}`}>{n}</span>
                        {over8 > 0 ? (
                          <span className={polish.mxO} data-tone="warning">
                            <span className={styles.num}>{over8}</span>
                            {` over ${H8}`}
                          </span>
                        ) : null}
                      </span>
                      <BandBar bands={bandCounts(cell)} unrecorded={unrecordedCount(cell)} className={polish.mxBar} />
                    </>
                  )}
                </button>
              );
            }),
            <span key={`${origin}-total`} className={styles.mxT}>
              <span className={styles.num}>{inOrigin.length}</span>
              <BandBar bands={bandCounts(inOrigin)} unrecorded={unrecordedCount(inOrigin)} />
            </span>,
          ];
        })}
        <span className={styles.mxR}>
          <b>All</b>
        </span>
        {columns.map((column) => {
          const list = rows.filter(column.match);
          return (
            <span key={`all-${column.id}`} className={styles.mxT}>
              <span className={styles.num}>{list.length}</span>
              <BandBar bands={bandCounts(list)} unrecorded={unrecordedCount(list)} />
            </span>
          );
        })}
        <span className={styles.mxT}>
          <span className={styles.num}>{rows.length}</span>
          <BandBar bands={bandCounts(rows)} unrecorded={unrecordedCount(rows)} />
        </span>
      </div>
    </div>
  );
}

export function DelaysBoardGraphs(props: Props) {
  const thresholds = useDueSoonThresholds();
  const { rows, shown, filters, onFilters, onClear, onToTable } = props;
  // Round 4 (Josh, 31 Oct 2026): the named next four hours open first; it is the one that says who
  // to ring. Where and whose move second, the whole spread last.
  const [graph, setGraph] = useState<Graph>("runway");
  const [lanes, setLanes] = useState<"owner" | "origin">("owner");
  // Role view (as ED clinician): an ED desk's people all come from its own catchment, so the
  // Catchment rows and the "Where and whose move" grid (catchment by owner) say nothing new there.
  const { edDesk } = useWaitingDeskWords();
  // R-HOME-13 (Josh, 14 Nov 2026): the 8h and 24h bands are signed values (D-122) and stay fixed;
  // the ED target is a local setting, so the legend names it beside them rather than moving them.
  const edTarget = useOptionalWardFlowSelect("configuration")?.configuration.edAccessTargetMinutes;
  const [cols, setCols] = useState<"owner" | "cause">("owner");
  const [tip, setTip] = useState<Tip>(null);
  const graphId = useId();
  const onTip = (event: React.MouseEvent | null, body?: ReactNode) => {
    if (event === null || body === undefined) {
      setTip(null);
      return;
    }
    setTip({ x: event.clientX, y: event.clientY, body });
  };
  // Round 6: each tab carries its own icon.
  const tabs: { id: Graph; label: string; Icon: LucideIcon }[] = [
    { id: "runway", label: `Next ${hoursWord(RUNWAY_WINDOW)}`, Icon: Clock4 },
    ...(edDesk ? [] : [{ id: "matrix" as const, label: "Where and whose move", Icon: Grid2x2 }]),
    { id: "spread", label: "Wait spread", Icon: ChartScatter },
  ];
  const onTabKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex((entry) => entry.id === graph);
    const next =
      event.key === "ArrowRight"
        ? (index + 1) % tabs.length
        : event.key === "ArrowLeft"
          ? (index - 1 + tabs.length) % tabs.length
          : -1;
    if (next < 0) return;
    event.preventDefault();
    setGraph(tabs[next].id);
    window.requestAnimationFrame(() => document.getElementById(`${graphId}-tab-${tabs[next].id}`)?.focus());
  };

  const { urgentMinutes, soonMinutes } = thresholds;
  const legend =
    graph === "spread" ? (
      <>
        {/* Items 21, 25 and 48 (30 Nov 2026 rulings): a dot past 24h is neutral (`rowTone`, D-24 and
            D-194 item 3), so the key no longer pairs "Over 24h" with the act-now triangle. */}
        <span className={styles.lg}>
          <StatusGlyph tone="danger" size={9} />
          {`Recorded legal time within ${hoursOrDuration(urgentMinutes)}`}
        </span>
        <span className={styles.lg}>
          <StatusGlyph tone="warning" size={9} />
          {`${H8} to ${H24}, or recorded legal time within ${hoursOrDuration(soonMinutes)}`}
        </span>
        <span className={styles.lg}>
          <StatusGlyph tone="neutral" size={9} />
          {`Waiting, including over ${H24}`}
        </span>
        <span className={styles.lg}>
          <span className={styles.lg8} />
          {`${H8} mark`}
        </span>
        <span className={styles.lg}>
          <span className={styles.lgZ} />
          {`Over ${H24}, compressed to 7d`}
        </span>
      </>
    ) : graph === "runway" ? (
      <>
        <span className={styles.lg}>
          <StatusGlyph tone="warning" size={9} />
          {`Passes ${H8}`}
        </span>
        <span className={styles.lg}>
          <StatusGlyph tone="neutral" size={9} />
          {`Passes ${H24}`}
        </span>
        <span className={styles.lg}>
          <StatusGlyph tone="info" size={9} />
          Recorded legal time
        </span>
        <span className={`${styles.lg} ${polish.lgNote}`}>If nobody moves · choose a person to open their row</span>
      </>
    ) : (
      <>
        <span className={styles.lg}>Waited so far</span>
        {WAIT_BANDS.map((band, index) => (
          <span key={band} className={styles.lg}>
            <i className={styles[`band${index}`]} />
            {band}
          </span>
        ))}
      </>
    );

  const sub =
    graph === "spread" && edDesk ? null : graph === "spread" ? (
      <>
        <span className={`${styles.eyebrow} ${polish.subLabel}`}>
          <Rows3 size={13} aria-hidden="true" />
          Rows
        </span>
        <div className={styles.seg} role="group" aria-label="Spread rows">
          <button
            type="button"
            aria-pressed={lanes === "owner"}
            onClick={() => {
              setLanes("owner");
            }}
          >
            Whose move
          </button>
          <button
            type="button"
            aria-pressed={lanes === "origin"}
            onClick={() => {
              setLanes("origin");
            }}
          >
            Catchment
          </button>
        </div>
      </>
    ) : graph === "matrix" ? (
      <>
        <span className={`${styles.eyebrow} ${polish.subLabel}`}>
          <Columns3 size={13} aria-hidden="true" />
          Columns
        </span>
        <div className={styles.seg} role="group" aria-label="Matrix columns">
          <button
            type="button"
            aria-pressed={cols === "owner"}
            onClick={() => {
              setCols("owner");
              onFilters({ cause: null });
            }}
          >
            Whose move
          </button>
          <button
            type="button"
            aria-pressed={cols === "cause"}
            onClick={() => {
              setCols("cause");
              onFilters({ cause: null, owner: null });
            }}
          >
            Why waiting
          </button>
        </div>
      </>
    ) : null;

  return (
    <section
      className={`${styles.card} ${styles.gCard} ${polish.graphs}`}
      aria-label="Delay graphs"
      data-ward-primitive="panel"
    >
      <div className={styles.chead}>
        {/* eslint-disable-next-line jsx-a11y/interactive-supports-focus -- roving tab stop: arrow keys bubble up from the focused tab, option or item */}
        <div className={`${styles.seg} ${styles.gTabs}`} role="tablist" aria-label="Delay graph" onKeyDown={onTabKey}>
          {tabs.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              id={`${graphId}-tab-${entry.id}`}
              aria-controls={`${graphId}-panel`}
              aria-selected={graph === entry.id}
              tabIndex={graph === entry.id ? 0 : -1}
              onClick={() => {
                setGraph(entry.id);
              }}
            >
              <entry.Icon size={14} aria-hidden="true" className={polish.tabIcon} />
              {entry.label}
            </button>
          ))}
        </div>
        <span className={styles.sp} />
        {sub}
      </div>
      <div className={`${styles.legend} ${styles.gLegend}`}>
        {legend}
        {edTarget === undefined ? null : (
          <span
            className={`${styles.lg} ${polish.lgNote}`}
            data-testid="waiting-bands-fixed"
            title="Bands are fixed. The ED target is set in Settings."
          >
            {`Bands fixed · ED target ${targetHoursText(edTarget)} (Settings)`}
          </span>
        )}
      </div>
      <div
        id={`${graphId}-panel`}
        role="tabpanel"
        aria-labelledby={`${graphId}-tab-${graph}`}
        className={styles.gScroll}
      >
        {graph === "spread" ? (
          <Spread {...props} lanes={lanes} onTip={onTip} />
        ) : graph === "runway" ? (
          <NextCrossings rows={props.rows} now={props.now} selectedId={props.selectedId} onPick={props.onPick} />
        ) : (
          <Matrix {...props} cols={cols} onTip={onTip} />
        )}
      </div>
      {hasFilters(filters) ? (
        <div className={styles.gFoot}>
          <span>
            <b className={styles.num}>{shown.length}</b>
            {` of ${rows.length} shown in the table.`}
          </span>
          <span className={styles.sp} />
          <button type="button" className={styles.lnk} onClick={onToTable}>
            Go to the table
          </button>
          <button type="button" className={styles.lnk} onClick={onClear}>
            Clear
          </button>
        </div>
      ) : null}
      {tip ? (
        <div
          className={styles.tip}
          role="presentation"
          style={{
            left: Math.min(tip.x + 14, (typeof window === "undefined" ? 1440 : window.innerWidth) - 292),
            top: tip.y + 16,
          }}
        >
          {tip.body}
        </div>
      ) : null}
    </section>
  );
}
