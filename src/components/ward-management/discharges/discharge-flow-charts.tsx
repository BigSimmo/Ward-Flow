"use client";
import { Fragment, useId, useState, useSyncExternalStore } from "react";
import { ChartColumn, ChevronDown, ChevronUp } from "lucide-react";
import { Button, Card } from "@/components/wf";
import styles from "./discharge-flow-charts.module.css";

/**
 * The two charts (Discharges direction A, 9 Oct 2026): bed releases per day and held-up releases by
 * barrier. Both HIGHLIGHT: a click marks the matching people in the list and moves them to the top of
 * their group, it never hides anyone. Redesign (Josh, 30 Oct): both count bed releases, the list's own
 * rows, and say "Held up" for a release with a recorded blocker. The day chart can also draw its days
 * as rows, for the narrow column beside the list.
 */

export type DischargeDayKey = number | "past";

export type DischargeDay = {
  key: DischargeDayKey;
  /** Short column label: "Past", "Today", "Sat 10". */
  label: string;
  /** Full spoken name for the button: "Saturday 10 October". */
  name: string;
  expected: number;
  blocked: number;
  weekend: boolean;
  /** The heading drawn above this day where a new week starts (rows only): "Week of 28 December". */
  week?: string;
};

const GRID_LINES = 4;

/** From 80rem (1280px) the side column has room, so the folded chart opens by default there. */
const WIDE_QUERY = "(min-width: 80rem)";
function subscribeWide(notify: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => undefined;
  const list = window.matchMedia(WIDE_QUERY);
  list.addEventListener("change", notify);
  return () => list.removeEventListener("change", notify);
}
function wideSnapshot() {
  return (
    typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(WIDE_QUERY).matches
  );
}

export function DischargeDayChart({
  days,
  selected,
  onSelect,
  onClear,
  layout = "columns",
  fold = false,
  note,
}: {
  days: DischargeDay[];
  selected: DischargeDayKey | null;
  onSelect: (key: DischargeDayKey) => void;
  onClear: () => void;
  /** "rows": one row a day, as the barrier panel draws its barriers, for the side column. */
  layout?: "columns" | "rows";
  /**
   * R5 (5 Dec 2026): on the page, not in the phone sheet, the chart starts folded to its title and
   * one line (Overdue and Today), except the side column from 1280px, which starts open. A chosen day keeps it open, so the highlight is never hidden.
   */
  fold?: boolean;
  /** What the chart leaves out or counts differently from the page's top, when it does. */
  note?: string;
}) {
  // null: no choice made yet, so the screen width decides (side column open from 1280px, folded below).
  const [chosen, setChosen] = useState<boolean | null>(null);
  const wide = useSyncExternalStore(subscribeWide, wideSnapshot, () => false);
  const open = !fold || selected !== null || (chosen ?? (layout === "rows" && wide));
  const bodyId = useId();
  const totals = days.map((day) => day.expected + day.blocked);
  const headingId = useId();
  const ahead = days.filter((day) => day.key !== "past");
  const mean = ahead.length ? ahead.reduce((sum, day) => sum + day.expected + day.blocked, 0) / ahead.length : 0;
  // Headroom above the tallest column leaves space for its value label.
  const step = Math.max(1, Math.ceil((Math.max(4, ...totals) * 1.15) / GRID_LINES));
  const top = step * GRID_LINES;
  const pct = (value: number) => `${(value / top) * 100}%`;
  const rowMax = Math.max(1, ...totals);
  const overdueTotal = totals[days.findIndex((day) => day.key === "past")] ?? 0;
  const todayTotal = totals[days.findIndex((day) => day.key === 0)] ?? 0;
  // axe 4.14: a day's name starts with the words it shows in their order ("Fri 6", then its total),
  // then the full date and the split. A column keeps its label first in the DOM for this, and CSS
  // draws it under the bar.
  const dayLabel = (day: DischargeDay, total: number) => {
    const date = day.name.startsWith(`${day.label}, `) ? day.name.slice(day.label.length + 2) : day.name;
    return `${day.label}: ${total} due, ${date}, ${day.expected} not held up${day.blocked ? `, ${day.blocked} held up` : ""}`;
  };
  return (
    <Card className={styles.card} aria-labelledby={headingId} data-testid="ward-discharge-day-chart">
      <header className={styles.head} data-folded={!open || undefined} data-layout={layout}>
        <h2 id={headingId} className={styles.title}>
          <ChartColumn size={16} aria-hidden="true" />
          Expected discharges per day
        </h2>
        {fold ? (
          <>
            {open ? null : (
              <span className={styles.foldSummary} data-testid="ward-discharge-day-chart-summary">
                {overdueTotal} overdue · {todayTotal} today
              </span>
            )}
          </>
        ) : null}
        {open ? (
          <ul className={styles.legend} aria-label="Chart key">
            <li>
              <i className={`${styles.swatch} ${styles.swatchExpected}`} aria-hidden="true" />
              Due
            </li>
            <li>
              <i className={`${styles.swatch} ${styles.swatchBlocked}`} aria-hidden="true" />
              Held up
            </li>
            {layout === "columns" ? (
              <>
                <li>
                  <i className={`${styles.swatch} ${styles.swatchWeekend}`} aria-hidden="true" />
                  Weekend
                </li>
                <li>
                  <i className={styles.meanKey} aria-hidden="true" />
                  Mean <b>{mean.toFixed(1)}</b> a day
                </li>
              </>
            ) : null}
          </ul>
        ) : null}
        {fold ? (
          <Button
            size="sm"
            variant="sec"
            icon={open ? ChevronUp : ChevronDown}
            aria-expanded={open}
            aria-controls={bodyId}
            data-testid="ward-discharge-day-chart-fold"
            className={styles.foldButton}
            onClick={() => {
              // Hiding with a day picked clears the pick, so the highlight never outlives the chart.
              if (open && selected !== null) onClear();
              setChosen(!open);
            }}
          >
            {open ? "Hide" : "Show"}
          </Button>
        ) : null}
      </header>
      {note ? (
        <p className={styles.note} data-testid="ward-discharge-day-chart-note">
          {note}
        </p>
      ) : null}
      <div id={bodyId} hidden={!open}>
        {!open ? null : layout === "rows" ? (
          <ul className={styles.bars} aria-label={`Discharges, past dates and next ${ahead.length} days`}>
            {days.map((day, index) => {
              const total = totals[index] ?? 0;
              const pressed = selected === day.key;
              return (
                <Fragment key={String(day.key)}>
                  {day.week ? <li className={styles.week}>{day.week}</li> : null}
                  <li>
                    <button
                      type="button"
                      className={`${styles.barRow} ${styles.dayRow}`}
                      data-empty={total === 0 || undefined}
                      aria-pressed={pressed}
                      aria-label={dayLabel(day, total)}
                      onClick={() => (pressed ? onClear() : onSelect(day.key))}
                    >
                      <span className={styles.barLabel}>{day.label}</span>{" "}
                      <span className={`${styles.track} ${styles.dayTrack}`} aria-hidden="true">
                        {day.expected > 0 ? (
                          <span
                            className={styles.dayFillDue}
                            style={{ width: `${Math.max(2, (day.expected / rowMax) * 100)}%` }}
                          />
                        ) : null}
                        {day.blocked > 0 ? (
                          <span
                            className={styles.dayFillHeld}
                            style={{ width: `${Math.max(2, (day.blocked / rowMax) * 100)}%` }}
                          />
                        ) : null}
                      </span>{" "}
                      <b className={styles.barValue} aria-hidden="true">
                        {total}
                      </b>
                    </button>
                  </li>
                </Fragment>
              );
            })}
          </ul>
        ) : (
          <div className={styles.scroller}>
            <div
              className={styles.plot}
              role="group"
              aria-label={`Discharges, past dates and next ${ahead.length} days`}
            >
              <div className={styles.grid} aria-hidden="true">
                {Array.from({ length: GRID_LINES }, (_, index) => {
                  const value = step * (index + 1);
                  return (
                    <span key={value} className={styles.gridLine} style={{ bottom: pct(value) }}>
                      <span className={styles.gridValue}>{value}</span>
                    </span>
                  );
                })}
                <span className={styles.meanLine} style={{ bottom: pct(mean) }} />
              </div>
              {days.map((day, index) => {
                const total = totals[index] ?? 0;
                const pressed = selected === day.key;
                return (
                  <button
                    key={String(day.key)}
                    type="button"
                    className={styles.day}
                    data-weekend={day.weekend || undefined}
                    data-past={day.key === "past" || undefined}
                    aria-pressed={pressed}
                    aria-label={dayLabel(day, total)}
                    onClick={() => (pressed ? onClear() : onSelect(day.key))}
                  >
                    <span className={styles.dayLabel} aria-hidden="true">
                      {day.label}
                    </span>{" "}
                    <span className={styles.stack} aria-hidden="true">
                      <span className={styles.total}>{total}</span>
                      {day.expected > 0 ? (
                        <span className={styles.barExpected} style={{ height: pct(day.expected) }} />
                      ) : null}
                      {day.blocked > 0 ? (
                        <span className={styles.barBlocked} style={{ height: pct(day.blocked) }} />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {open ? (
          <footer className={styles.foot}>
            <span>Choose a day to highlight its people in the list.</span>
            {selected !== null ? (
              <Button size="sm" variant="ghost" onClick={onClear}>
                Clear day
              </Button>
            ) : null}
          </footer>
        ) : null}
      </div>
    </Card>
  );
}
