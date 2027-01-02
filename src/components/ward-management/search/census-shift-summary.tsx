"use client";

import type { ReactNode } from "react";
import { Clock } from "lucide-react";

import { Icon } from "@/components/wf";
import { isClockBreached, type Instant } from "@/components/ward-management/ward-clock";
import { typedClock } from "@/components/ward-management/ward-legal-time-as-typed";
import { CensusGlyphMark } from "./patient-census-view";
import type { CensusGlyph, CensusHighlight, CensusRow, ClosedTodayRow } from "./patient-census";
import styles from "./census.module.css";

export type ShiftSummaryProps = {
  rows: readonly CensusRow[];
  closedToday: readonly ClosedTodayRow[];
  now: Instant;
  /** The board's day 0, so the next typed form time on another day prints its date (D1, D-93). */
  dayZero: Date;
  highlight: CensusHighlight | null;
  highlightCounts: Record<CensusHighlight, number>;
  onSelect: (row: CensusRow) => void;
  onHighlight: (chip: CensusHighlight) => void;
  onHistory: () => void;
};

/** What the panel shows while nobody is selected: the few things worth a look this shift. */
export function ShiftSummary(props: ShiftSummaryProps) {
  const { rows, now } = props;
  const reserved = rows.filter((row) => row.reservedTimePassed);
  const longest = rows
    .filter((row) => row.waitMinutes !== null)
    .reduce<CensusRow | null>(
      (best, row) => (best && (best.waitMinutes ?? 0) >= (row.waitMinutes ?? 0) ? best : row),
      null,
    );
  const dues = rows.filter((row) => row.formDueAt !== null).sort((a, b) => (a.formDueAt ?? 0) - (b.formDueAt ?? 0));
  // REG-138: a form whose typed end has gone by has ended, so it is never the "Next" one.
  const nextDue = dues.find((row) => row.formDueAt !== null && !isClockBreached(row.formDueAt, now));
  const noEnd = rows.filter((row) => row.formEndMissing).length;
  // F39: one row, each figure beside its words (it was three tiles, #86, audit two). Over 24h, Past expected date and
  // Away at an ED repeat the Highlight chips (their words are the chips' hover text); Arrived today is
  // the hero's Today band, which opens History; the foot line goes.
  type Item = {
    id: string;
    glyph: CensusGlyph | null;
    title: string;
    sub?: string;
    note?: string;
    value: ReactNode;
    onPress?: () => void;
    chip?: CensusHighlight;
  };
  const items: Item[] = [
    {
      id: "reserved",
      glyph: reserved.length > 0 ? "act" : null,
      title: "pull expired",
      sub: reserved[0]?.name,
      value: reserved.length,
      onPress: reserved[0] ? () => props.onSelect(reserved[0]!) : undefined,
    },
    {
      id: "longest",
      // Q15 (26 Dec 2026): a wait has no colour or mark, however long.
      glyph: null,
      title: "longest wait",
      sub: longest ? longest.name : "Nobody waiting",
      value: longest ? longest.timeText : "No",
      onPress: longest ? () => props.onSelect(longest) : undefined,
    },
    {
      id: "form",
      // P-251: amber, and counted in words, while any current form has no end time typed.
      glyph: noEnd > 0 ? "risk" : null,
      title: dues.length === 1 ? "form with an end time" : "forms with an end time",
      sub: nextDue
        ? `Next ${typedClock(nextDue.formDueAt ?? now, now, props.dayZero)}`
        : dues.length > 0
          ? "All ended"
          : undefined,
      note: noEnd > 0 ? `, ${noEnd} with no end time recorded` : undefined,
      value: dues.length,
      chip: "form",
    },
  ];
  return (
    <div className={styles.shiftRow}>
      <h2 className={styles.panelTitle}>
        <Icon icon={Clock} size={16} />
        This shift
      </h2>
      <ul className={styles.shiftList}>
        {items.map((item) => {
          const chip = item.chip;
          const press = chip ? () => props.onHighlight(chip) : item.onPress;
          return (
            <li key={item.id}>
              <button
                type="button"
                className={styles.summaryItem}
                onClick={press}
                disabled={!press}
                aria-pressed={chip ? props.highlight === chip : undefined}
              >
                {item.glyph ? <CensusGlyphMark glyph={item.glyph} /> : null}
                <b>{item.value}</b>{" "}
                <i>
                  {item.title}
                  {item.note}
                </i>
                {item.sub ? <span> {item.sub}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
