import type { ReactNode } from "react";
import { ArrowDown, ArrowRight, ArrowUp } from "lucide-react";

import { ColumnChart, FactGrid, SyntheticMark } from "@/components/wf";
import { FigureCard, Strip, Tile } from "@/components/ward-management/figure-tile-parts";
import styles from "./weekly-report.module.css";

/** Week on week: the direction, and the words that say it, so the change never rests on an arrow. */
export type WeekChange = {
  readonly direction: "up" | "down" | "same" | "none";
  /** "Up 3", "Down 15 points", "No change", "No earlier week". */
  readonly words: string;
  /** "from 0 last week", or undefined when there is nothing to compare. */
  readonly from?: string;
};

/** One headline figure of the one-page print: the figure, its unit, the change and what it counts. */
export type OnePageFigure = {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  /** "days" beside the figure, or undefined. */
  readonly unit?: string;
  /** Last week's figure, or undefined when there is no earlier week to show. */
  readonly last?: string;
  readonly change: WeekChange;
  /** One plain sentence: what the figure counts, or why it is held back. */
  readonly sentence: string;
};

const count = (value: number | string): string => String(value);

/** A printed figure as a number: "79%" is 79, "54.6" is 54.6; a dash or a held-back count is null. */
function asNumber(value: string): number | null {
  const parsed = Number(value.replace(/%$/, ""));
  return value.trim() === "" || !Number.isFinite(parsed) ? null : parsed;
}

/**
 * The change from last week to this week, in words. A percent changes by points. A held-back or
 * unknown figure on either side is never compared: it says last week's figure instead.
 */
export function weekChange(value: string, last: string | undefined, unit?: string): WeekChange {
  if (last === undefined) return { direction: "none", words: "No earlier week" };
  const now = asNumber(value);
  const before = asNumber(last);
  if (now === null || before === null) return { direction: "none", words: `Last week ${last}` };
  const difference = Math.round((now - before) * 10) / 10;
  // A unit in days is said on both sides ("Up 52.6 days from 2 days"); a bare count says none.
  const unitOf = (amount: number) => (unit === "days" ? ` ${amount === 1 ? "day" : "days"}` : "");
  const from = `from ${last}${unitOf(before)} last week`;
  if (difference === 0) return { direction: "same", words: "No change", from };
  const size = Math.abs(difference);
  const points = value.endsWith("%") ? (size === 1 ? " point" : " points") : unitOf(size);
  return {
    direction: difference > 0 ? "up" : "down",
    words: `${difference > 0 ? "Up" : "Down"} ${size}${points}`,
    from,
  };
}

/**
 * N-40: while this week is still running, last week's figure stands alone as a full week. Part of a
 * week is never compared with seven days, so there is no direction and no change word.
 */
export function fullLastWeek(last: string | undefined, unit?: string): WeekChange {
  if (last === undefined) return { direction: "none", words: "No earlier week" };
  const amount = asNumber(last);
  const suffix = unit === "days" && amount !== null ? ` ${amount === 1 ? "day" : "days"}` : "";
  return { direction: "none", words: `Last full week ${last}${suffix}` };
}

/** The five printed figures. A held-back or unknown count prints as a dash, never a guess. */
export function onePageFigures(input: {
  /** N-40: this week has not ended, so last week's figure is shown without a comparison. */
  readonly unfinished?: boolean;
  readonly hoursText: string;
  readonly edWaits: number | string;
  /** `null` when nobody's travel time is recorded (R2-40-04). */
  readonly outOfAreaDays: number | null;
  /** "3 people", or undefined when every travel time is recorded or the count is held back. */
  readonly outOfAreaNotRecorded?: string;
  readonly delayedDays: number | string;
  readonly delayedUnknown: boolean;
  readonly occupancy: string;
  readonly declined: number | string;
  /** The placement and referral parts of the declined figure, said in its sentence. */
  readonly declinedSplit?: { readonly placement: number | string; readonly referral: number | string };
  readonly last?: {
    readonly edWaits: number | string;
    readonly outOfAreaDays: number | string;
    readonly delayedDays: number | string;
    readonly occupancy: string;
    readonly declined?: number | string;
  };
  /** REG-299: "3 waiting over 24 h now", so a week with no new long wait never hides the ones still going. */
  readonly waitingNow?: string;
}): readonly OnePageFigure[] {
  const { last } = input;
  const figure = (entry: Omit<OnePageFigure, "change">): OnePageFigure => ({
    ...entry,
    // "days" is said even when this week's own figure is held back, as last week's was counted in days.
    change: input.unfinished
      ? fullLastWeek(entry.last, entry.id === "delayed" ? "days" : entry.unit)
      : weekChange(entry.value, entry.last, entry.unit),
  });
  return [
    figure({
      id: "ed-waits",
      label: "New ED waits",
      value: count(input.edWaits),
      last: last && count(last.edWaits),
      sentence: `People whose wait in ED passed ${input.hoursText} this week${input.waitingNow ? `, ${input.waitingNow}` : ""}.`,
    }),
    figure({
      id: "out-of-area",
      label: "Out of area",
      value: input.outOfAreaDays === null ? "Not recorded" : count(input.outOfAreaDays),
      unit: input.outOfAreaDays === null ? undefined : "days",
      last: last && count(last.outOfAreaDays),
      sentence:
        input.outOfAreaDays === null
          ? `Travel time not recorded${input.outOfAreaNotRecorded ? ` for ${input.outOfAreaNotRecorded}` : ""}.`
          : `Bed days used by people placed outside their area${input.outOfAreaNotRecorded ? `, ${input.outOfAreaNotRecorded} not recorded` : ""}.`,
    }),
    figure({
      id: "delayed",
      label: "Delayed discharge",
      value: input.delayedUnknown ? "—" : count(input.delayedDays),
      unit: input.delayedUnknown ? undefined : "days",
      last: last && count(last.delayedDays),
      sentence: input.delayedUnknown
        ? "Not enough history to count delayed discharges this week."
        : "Bed days stayed past the expected discharge date.",
    }),
    figure({
      id: "occupancy",
      label: "Occupied bed time",
      value: input.occupancy,
      last: last?.occupancy,
      sentence: "Share of the counted bed time that beds were in use.",
    }),
    figure({
      id: "declined",
      label: "Declined requests",
      value: count(input.declined),
      last: last?.declined === undefined ? undefined : count(last.declined),
      sentence:
        input.declined === "—"
          ? "Held back to protect small numbers."
          : input.declinedSplit
            ? `${input.declinedSplit.placement} placement and ${input.declinedSplit.referral} referral requests that wards declined.`
            : "Placement and referral requests that wards declined.",
    }),
  ];
}

/** One week of the trend: its short label and its occupied bed time, or null when none was counted. */
export type TrendWeek = {
  readonly id: string;
  readonly label: string;
  readonly percent: number | null;
  /** A week still running, counted only to the report date. */
  readonly partial?: boolean;
};

/**
 * The weeks the trend can honestly draw, oldest first: weeks before the first counted one are left
 * out, and fewer than two counted weeks draw no trend at all.
 */
export function occupancyTrend(weeks: readonly TrendWeek[]): readonly TrendWeek[] {
  const first = weeks.findIndex((week) => week.percent !== null);
  if (first === -1) return [];
  const shown = weeks.slice(first);
  return shown.filter((week) => week.percent !== null).length < 2 ? [] : shown;
}

const ARROWS = { up: ArrowUp, down: ArrowDown, same: ArrowRight } as const;

function Change({ change }: { change: WeekChange }) {
  const Arrow = change.direction === "none" ? null : ARROWS[change.direction];
  return (
    <p className={styles.opChange} data-direction={change.direction}>
      {Arrow ? <Arrow size={14} strokeWidth={1.75} aria-hidden="true" /> : null}
      <span>
        <b>{change.words}</b>
        {change.from ? <> {change.from}</> : null}
      </span>
    </p>
  );
}

export type OnePageFact = { readonly id: string; readonly label: string; readonly value: string };

/**
 * Item 48 (mock-up, round 2): the existing Print on the weekly report prints this one page only (the
 * full report stays on screen). A title band with the week and scope, five figure tiles with the
 * change on last week in words, the occupied bed time trend, and the facts behind the figures.
 */
export function WeeklyOnePage({
  title,
  eyebrow,
  week,
  figures,
  trend,
  trendNote,
  facts,
  stamp,
}: {
  /** The answer, as the screen's hero states it ("9 h 55 min from referral to arrival"). */
  title: string;
  /** "Weekly summary · Statewide". */
  eyebrow: string;
  /** "This week so far · Mon 14 Dec to Sun 20 Dec". */
  week: string;
  figures: readonly OnePageFigure[];
  trend: readonly TrendWeek[];
  /** Says how far the newest week is counted, when it is not a full week. */
  trendNote?: string;
  facts: readonly OnePageFact[];
  /** The exact period and when the report was made. */
  stamp: ReactNode;
}) {
  return (
    <section className={styles.onePage} aria-labelledby="ward-weekly-one-page-title" data-testid="ward-weekly-one-page">
      {/* A div, not a header: paper hides every header element as page chrome. */}
      <div className={styles.opBand}>
        <div className={styles.opBandTop}>
          <p className={styles.opEyebrow}>{eyebrow}</p>
          <SyntheticMark />
        </div>
        <h2 id="ward-weekly-one-page-title" className={styles.opTitle}>
          {title}
        </h2>
        <p className={styles.opWeek}>{week}</p>
      </div>

      <div className={styles.opFigures}>
        <Strip label="Headline figures">
          {figures.map((figure) => (
            <Tile
              key={figure.id}
              testId={`ward-weekly-one-page-${figure.id}`}
              title={figure.label}
              fig={figure.value}
              unit={figure.unit}
              sub={figure.sentence}
            >
              <Change change={figure.change} />
            </Tile>
          ))}
        </Strip>
      </div>

      <div className={styles.opPanels}>
        <FigureCard id="ward-weekly-one-page-trend" title="Occupied bed time" meta="by week" className={styles.opPanel}>
          <div className={styles.opPanelBody}>
            {trend.length ? (
              <>
                <ColumnChart
                  label="Occupied bed time by week"
                  max={100}
                  height={120}
                  columns={trend.map((week) => ({
                    id: week.id,
                    label: week.label,
                    value: week.percent ?? 0,
                    display: week.percent === null ? "—" : `${week.percent}%`,
                    valueText:
                      week.percent === null
                        ? "not counted"
                        : `${week.percent}%${week.partial ? " so far (week not finished)" : ""}`,
                    partial: week.partial,
                  }))}
                />
                <p className={styles.opQuiet}>Percent of bed time occupied, week starting on the date shown.</p>
              </>
            ) : (
              <p className={styles.opQuiet}>Not enough weeks counted yet to show a trend.</p>
            )}
            {trend.length && trendNote ? <p className={styles.opQuiet}>{trendNote}</p> : null}
          </div>
        </FigureCard>
        <FigureCard id="ward-weekly-one-page-facts" title="Behind the figures" className={styles.opPanel}>
          <div className={styles.opPanelBody}>
            <FactGrid className={styles.opFacts} facts={[...facts]} />
          </div>
        </FigureCard>
      </div>

      <div className={styles.opStamp}>{stamp}</div>
    </section>
  );
}
