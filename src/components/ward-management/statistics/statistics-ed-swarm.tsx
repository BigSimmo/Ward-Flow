"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

import { LONG_WAIT_MINUTES, VERY_LONG_WAIT_MINUTES } from "@/components/ward-management/ward-operational-defaults";

import { acceptedNotPulledLead } from "../ward-accepted-awaiting-pull";
import { LONG_WAIT_HOURS, VERY_LONG_WAIT_HOURS, type EdWaitingEntry } from "./statistics-ed-waits";
import styles from "./statistics-ed-swarm.module.css";

/** The axis runs half as far again past the very long wait line; anyone past it sits on the last line. */
const AXIS_MAX_MINUTES = VERY_LONG_WAIT_MINUTES * 1.5;
const TICKS_HOURS = Array.from({ length: 7 }, (_, index) => (index * AXIS_MAX_MINUTES) / 60 / 6);
const RADIUS = 5;
/** Centre to centre, so two marks never touch (Josh, 9 Oct 2026: the old field was messy). */
const SPACING = RADIUS * 2 + 3;
const LANE = RADIUS * 2 + 2;
const MIN_ROW = 44;
/** A row never grows past eleven lanes: a crowded row packs its lanes closer instead. Review 5 Nov
 *  2026: at seven, Armadale's 23 waits near 0h shrank to 2px dots and read as one smear. */
const MAX_LANES = 11;
const ROW_PAD = 10;
const AXIS_H = 24;
/** The strip above the plot that names the 24 and 48 hour lines. */
const HEAD_H = 24;
const NONE_LINE = 16;
const MIN_WIDTH = 280;

export type EdSwarmRow = {
  id: string;
  name: string;
  /** The ED's own statistics page. */
  href?: string;
  entries: readonly EdWaitingEntry[];
  /** FLOW-1: accepted, bed not pulled: in the row's count, with no recorded wait to mark. */
  acceptedNotPulled?: number;
};

const rowCount = (row: EdSwarmRow) => row.entries.length + (row.acceptedNotPulled ?? 0);

type Mark = { x: number; y: number; isolated: boolean; entry: EdWaitingEntry };

/**
 * A beeswarm: each person keeps their exact place on the time line and takes the offset nearest the
 * row's centre line where no other mark sits within SPACING, measured centre to centre in both
 * directions, so a crowd of near-equal waits packs into a tight honeycomb rather than one tall
 * column (H-0462). Longest wait first, so the marks that matter most hold the centre line.
 */
function pack(entries: readonly EdWaitingEntry[], toX: (minutes: number) => number): Mark[] {
  const marks: Mark[] = [];
  for (const entry of [...entries].sort((a, b) => b.waitMinutes - a.waitMinutes)) {
    const x = toX(entry.waitMinutes);
    const near = marks.filter((other) => Math.abs(other.x - x) < SPACING);
    // Touching each near mark from above or below, or on the centre line itself.
    const candidates = [0];
    for (const other of near) {
      const rise = Math.sqrt(SPACING * SPACING - (other.x - x) ** 2);
      candidates.push(other.y + rise, other.y - rise);
    }
    candidates.sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
    const y =
      candidates.find((cy) => near.every((other) => Math.hypot(other.x - x, other.y - cy) >= SPACING - 0.01)) ?? 0;
    for (const other of near) other.isolated = false;
    marks.push({ x, y, isolated: near.length === 0, entry });
  }
  return marks;
}

function median(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Shortens a name to its label column (about 7px a character at 13px), so it never runs into the marks. */
function fitName(name: string, width: number): string {
  const most = Math.max(4, Math.floor((width - 8) / 7));
  return name.length <= most ? name : `${name.slice(0, most - 1).trimEnd()}…`;
}

/**
 * Names wrap rather than cut short (phone audit, 1 Nov 2026): up to two lines at word breaks, and
 * only a name too long for two lines is shortened on its second line.
 */
function wrapName(name: string, width: number): string[] {
  const most = Math.max(4, Math.floor((width - 8) / 7));
  if (name.length <= most) return [name];
  const words = name.split(" ");
  let first = "";
  while (words.length > 0 && `${first} ${words[0]}`.trim().length <= most) first = `${first} ${words.shift()}`.trim();
  if (!first) return [fitName(name, width)];
  return [first, fitName(words.join(" "), width)];
}

/** The names that share the "None waiting" row, on as many lines as they need. */
function wrapNames(names: readonly string[], width: number): string[] {
  const most = Math.max(12, Math.floor(width / 7));
  const lines: string[] = [];
  names.forEach((name, index) => {
    const piece = index < names.length - 1 ? `${name},` : name;
    const last = lines.at(-1);
    if (last !== undefined && `${last} ${piece}`.length <= most) lines[lines.length - 1] = `${last} ${piece}`;
    else lines.push(piece);
  });
  return lines;
}

function hoursLabel(minutes: number): string {
  // Rounded first, so a median of 179.5 minutes reads 3h, never 2h 60m.
  const whole = Math.round(minutes);
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** How many ED rows a one-ED page draws before "Show all" (visual review, 13 Dec 2026). */
const ED_SWARM_FOLDED_ROWS = 5;

/**
 * V4-21: a one-ED page draws its own ED first. Folded, it shows that row and the next four, so the
 * card reads as a comparison, not one lonely row; open, every row with the page's ED first.
 */
export function edSwarmShownRows<T extends { id: string }>(rows: readonly T[], subjectId: string, all: boolean): T[] {
  const subject = rows.filter((row) => row.id === subjectId);
  const ordered = [...subject, ...rows.filter((row) => row.id !== subjectId)];
  return all ? ordered : ordered.slice(0, ED_SWARM_FOLDED_ROWS);
}

/**
 * Open ED movements, one row per department and one mark per person along a 0 to 72 hour line,
 * with the 24 and 48 hour lines drawn and named at the top. Every mark is plain and shows one thing:
 * a filled dot has a ward, a ring has none yet (clinical sitting 26 Dec 2026, Q15: a wait is never
 * coloured). EDs with nobody waiting share one "None waiting" row. A row grows to fit its marks, so
 * they never overlap. Sized to its card, so the marks keep their size at every width.
 */
export function StatisticsEdSwarm({
  rows: allRows,
  labelWidth = 168,
  label = "Each person waiting in ED, by time since opening",
  testId = "ward-statistics-ed-swarm",
  subjectId,
}: {
  rows: readonly EdSwarmRow[];
  labelWidth?: number;
  label?: string;
  testId?: string;
  /** V4-21: the page's own ED, drawn with a row tint and an accent name. */
  subjectId?: string;
}) {
  // The page's own ED keeps its row even with nobody waiting; every other empty one is named once below.
  const rows = useMemo(() => allRows.filter((row) => row.id === subjectId || rowCount(row) > 0), [allRows, subjectId]);
  const none = allRows.filter((row) => row.id !== subjectId && rowCount(row) === 0).map((row) => row.name);
  const accepted = allRows.reduce((sum, row) => sum + (row.acceptedNotPulled ?? 0), 0);
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  // Measured before paint, so the first frame on a phone is already its own width.
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const first = Math.round(box.getBoundingClientRect().width);
    if (first > 0) setWidth(Math.max(MIN_WIDTH, first));
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(MIN_WIDTH, Math.round(entry.contentRect.width))),
    );
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const compact = width < 560;
  const nameW = compact ? Math.min(labelWidth, 112) : labelWidth;
  const countW = 56;
  const plotLeft = nameW + RADIUS + 4;
  const plotRoom = width - plotLeft - countW - RADIUS;
  const plotW = Math.max(120, plotRoom);
  const toX = (minutes: number) => plotLeft + (Math.min(minutes, AXIS_MAX_MINUTES) / AXIS_MAX_MINUTES) * plotW;

  const laid = useMemo(() => {
    const toX = (minutes: number) => plotLeft + (Math.min(minutes, AXIS_MAX_MINUTES) / AXIS_MAX_MINUTES) * plotW;
    const sized = rows.map((row) => {
      const marks = pack(row.entries, toX);
      const reach = marks.reduce((most, mark) => Math.max(most, Math.abs(mark.y)), 0);
      // A crowded row squeezes its offsets (and the crowded marks with them) to fit seven lanes.
      const most = ((MAX_LANES - 1) * LANE) / 2;
      const scale = reach > most ? most / reach : 1;
      const radius = scale < 1 ? Math.max(2, RADIUS * scale) : RADIUS;
      const span = Math.ceil(Math.min(reach, most) * 2 + LANE);
      return { row, marks, scale, radius, height: Math.max(MIN_ROW, span + ROW_PAD * 2) };
    });
    return sized.map((item, index) => {
      const top = sized.slice(0, index).reduce((sum, above) => sum + above.height, 0);
      return {
        ...item,
        top,
        mid: top + item.height / 2,
        median: median(item.row.entries.map((e) => e.waitMinutes)),
      };
    });
  }, [rows, plotLeft, plotW]);

  const plotH = laid.reduce((sum, item) => sum + item.height, 0);
  const noneLines = none.length === 0 ? [] : wrapNames(none, width - plotLeft);
  const noneH = none.length === 0 ? 0 : noneLines.length * NONE_LINE + ROW_PAD * 2;
  const axisY = plotH + noneH + 16;
  const totalH = HEAD_H + plotH + noneH + AXIS_H;
  const shortHeads = toX(VERY_LONG_WAIT_MINUTES) - toX(LONG_WAIT_MINUTES) < 64;

  return (
    <div className={styles.swarm} data-testid={testId}>
      <div ref={boxRef} className={styles.box}>
        <svg width={width} height={totalH} viewBox={`0 0 ${width} ${totalH}`} role="img" aria-label={label}>
          <g transform={`translate(0 ${HEAD_H})`}>
            {TICKS_HOURS.map((hours) => {
              const x = toX(hours * 60);
              const line = hours === LONG_WAIT_HOURS || hours === VERY_LONG_WAIT_HOURS;
              return (
                <g key={hours}>
                  <line x1={x} x2={x} y1={0} y2={plotH} className={line ? styles.threshold : styles.grid} />
                  {line ? (
                    <text x={x} y={-9} className={styles.lineName} textAnchor="middle">
                      {shortHeads ? `${hours} h` : `${hours} hours`}
                    </text>
                  ) : null}
                  <text x={x} y={axisY} className={styles.axis} textAnchor="middle">
                    {hours * 60 === AXIS_MAX_MINUTES ? `${hours}h+` : `${hours}h`}
                  </text>
                </g>
              );
            })}
            {/* V4-19: the right-hand count column has a header. On a chart too narrow for the plot's own
              minimum, the plot runs into that column, so the header steps out rather than overlap "72h+". */}
            {plotRoom >= plotW ? (
              <text x={width} y={axisY} className={styles.axis} textAnchor="end">
                Waiting
              </text>
            ) : null}
            {laid.map(({ row, marks, scale, radius: crowded, top, mid, median: middle }, index) => (
              <g key={row.id} data-subject={row.id === subjectId || undefined}>
                {row.id === subjectId ? (
                  <rect x={0} y={top} width={width} height={laid[index]!.height} className={styles.subjectRow} />
                ) : null}
                {index > 0 ? <line x1={0} x2={width} y1={top} y2={top} className={styles.rowLine} /> : null}
                <text
                  x={0}
                  y={mid + 4}
                  className={row.id === subjectId ? `${styles.name} ${styles.subjectName}` : styles.name}
                >
                  {wrapName(row.name, nameW).map((line, lineIndex, lines) => (
                    <tspan key={line} x={0} dy={lineIndex === 0 ? (lines.length - 1) * -8 : 16}>
                      {line}
                    </tspan>
                  ))}
                  <title>{row.name}</title>
                </text>
                {middle !== undefined ? (
                  <line x1={toX(middle)} x2={toX(middle)} y1={mid - 12} y2={mid + 12} className={styles.median} />
                ) : null}
                {marks.map(({ x, y, isolated, entry }) => {
                  const cy = mid + y * scale;
                  // A mark with no neighbour keeps its full size, so a lone long wait stays easy to see.
                  const radius = isolated ? RADIUS : crowded;
                  const placed = entry.movement.acceptedUnitId !== undefined;
                  return (
                    <circle
                      key={entry.movement.id}
                      cx={x}
                      cy={cy}
                      r={radius}
                      className={placed ? styles.placed : styles.unplaced}
                    />
                  );
                })}
                <text x={width} y={mid + 4} className={styles.count} textAnchor="end">
                  {rowCount(row)}
                </text>
              </g>
            ))}
            {none.length > 0 ? (
              <g data-testid={`${testId}-none`}>
                {rows.length > 0 ? <line x1={0} x2={width} y1={plotH} y2={plotH} className={styles.rowLine} /> : null}
                <text x={0} y={plotH + ROW_PAD + 12} className={styles.noneName}>
                  None waiting
                </text>
                <text x={plotLeft} y={plotH + ROW_PAD + 12} className={styles.noneList}>
                  {noneLines.map((line, index) => (
                    <tspan key={line} x={plotLeft} dy={index === 0 ? 0 : NONE_LINE}>
                      {line}
                    </tspan>
                  ))}
                </text>
              </g>
            ) : null}
          </g>
        </svg>
        {/* The figures as text, for a screen reader and for the links. */}
        <ul className={styles.rowLinks}>
          {laid.map(({ row, top, height, median: middle }) => {
            const noWard = row.entries.filter((e) => e.movement.acceptedUnitId === undefined).length;
            const past24 = row.entries.filter((e) => e.waitMinutes >= LONG_WAIT_MINUTES).length;
            const past48 = row.entries.filter((e) => e.waitMinutes >= VERY_LONG_WAIT_MINUTES).length;
            const summary = `${row.name}: ${rowCount(row)} waiting${
              middle !== undefined ? `, median ${hoursLabel(middle)}` : ""
            }, ${noWard} with no ward yet, ${past24} over ${LONG_WAIT_HOURS} hours, ${past48} over ${VERY_LONG_WAIT_HOURS} hours`;
            return (
              <li key={row.id} style={{ top: top + HEAD_H, height }}>
                {row.href ? (
                  <Link href={row.href} className={styles.rowLink} aria-label={`${summary}. Open ${row.name}`} />
                ) : (
                  <span className={styles.srOnly}>{summary}</span>
                )}
              </li>
            );
          })}
          {none.length > 0 ? <li className={styles.srOnly}>{`None waiting: ${none.join(", ")}`}</li> : null}
        </ul>
      </div>
      <p className={styles.legend}>
        <span>
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <circle cx="5" cy="5" r="4" className={styles.placed} />
          </svg>
          Ward accepted
        </span>
        <span>
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <circle cx="5" cy="5" r="3.4" className={styles.unplaced} />
          </svg>
          No ward yet
        </span>
        <span className={styles.medianKey}>Median line</span>
        {accepted > 0 ? <span>{acceptedNotPulledLead(accepted)}</span> : null}
      </p>
    </div>
  );
}
