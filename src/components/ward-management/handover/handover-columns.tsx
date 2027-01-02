/**
 * The handover table's columns, shared by the screen table and the printed sheet so the two never
 * disagree. `cell` renders the screen cell; `paper` is the plain text the printed copy carries.
 */
import type { ReactNode } from "react";
import { durMinutes, StatusGlyph, TierTile, type WfTone, Units } from "@/components/wf";
import { formatInstantWithDay, type DueSoonThresholds, type Instant } from "@/components/ward-management/ward-clock";
import { SpelledCodes } from "@/components/ward-management/ward-abbreviations";
import { edWaitStart, edWaitWords } from "@/components/ward-management/ward-shared-figures";
import type { LegalClockFace } from "@/components/ward-management/ward-legal-time-as-typed";
import { LEGAL_MISMATCH_WARNING } from "@/components/ward-management/ward-stay-legal";
import {
  dueParts,
  destinationText,
  dueShort,
  groupOf,
  isMoving,
  legalShort,
  nextStep,
  obsLong,
  obsShort,
  handoverEscortWords,
  handoverStatusLabel,
  type HandoverRow,
} from "./handover-model";
import styles from "./handover-refined.module.css";

export type ColumnContext = {
  now: Instant;
  cutoff: Instant;
  readyBeds: (unitId: string) => number;
  /** The board's day 0, so a typed form time on another day prints its date (D1, D-93). */
  dayZero?: Date;
  /** The Settings warnings, for a pull's running-out mark (audit L3, D-210 (Josh, 14 Nov 2026)). */
  thresholds?: DueSoonThresholds;
  /**
   * D-254: the clock face for a legal form time. "sheet" (24-hour) while the browser prints the
   * screen, so paper never carries am/pm legal times; "screen" (am/pm) otherwise.
   */
  face?: LegalClockFace;
};

export type HandoverColumnId = "pt" | "st" | "wait" | "route" | "lo" | "legal" | "obs" | "due" | "next" | "dec" | "tr";

export type HandoverColumn = {
  id: HandoverColumnId;
  header: string;
  /** Screen width in pixels. */
  width: number;
  /** Always shown (the patient). */
  locked?: boolean;
  mono?: boolean;
  /** Duration columns read against the right edge (Josh, 5 Dec 2026). */
  end?: boolean;
  cell: (row: HandoverRow, ctx: ColumnContext) => ReactNode;
  paper: (row: HandoverRow, ctx: ColumnContext) => string;
};

export type HandoverDensity = "min" | "std" | "full";

export const DENSITY_LABEL: Record<HandoverDensity, string> = { min: "Compact", std: "Standard", full: "Full" };

/** Status shape for a row: act now, due, moving, or waiting. Shape and colour, never colour alone. */
export function rowTone(row: HandoverRow, ctx: ColumnContext): WfTone {
  const group = groupOf(row, ctx.now, ctx.cutoff);
  if (group === "act" || group === "urg") return "danger";
  if (group === "due") return "warning";
  if (isMoving(row)) return "info";
  return "neutral";
}

const off = <span className={styles.off}>None</span>;

export const HANDOVER_COLUMNS: HandoverColumn[] = [
  {
    id: "pt",
    header: "Patient",
    width: 176,
    locked: true,
    cell: (row) => (
      <span className={styles.two}>
        <b className={styles.trunc}>{row.name}</b>
        <span className={styles.sub}>
          <span className={styles.mono}>{row.umrn}</span>
          <TierTile tier={row.tier} size="sm" />
          {row.markNoReferralTime ? <span>Time not recorded</span> : null}
        </span>
      </span>
    ),
    paper: (row) => `${row.name} ${row.umrn} T${row.tier}${row.markNoReferralTime ? ", time not recorded" : ""}`,
  },
  {
    id: "st",
    header: "Status",
    width: 180,
    cell: (row, ctx) => (
      <span className={styles.two}>
        <span className={styles.glyphText}>
          <StatusGlyph tone={rowTone(row, ctx)} />
          <span className={styles.trunc}>{handoverStatusLabel(row)}</span>
        </span>
        <span className={styles.sub}>
          <SpelledCodes text={row.ownerShort} />
        </span>
      </span>
    ),
    paper: (row) => `${handoverStatusLabel(row)}, ${row.ownerShort}`,
  },
  {
    id: "wait",
    header: "Waiting",
    width: 110,
    mono: true,
    end: true,
    cell: (row, ctx) => {
      // Item 2c: no ED arrival recorded shows the words, and no raise time posing as the wait start.
      const start = edWaitStart(row);
      return (
        <span className={styles.two}>
          <b className={styles.mono}>
            <Units>{edWaitWords(row.movement, ctx.now, durMinutes)}</Units>
          </b>
          {start === undefined ? null : (
            <span
              className={`${styles.sub} ${styles.mono} ${styles.trunc}`}
              title={formatInstantWithDay(start, ctx.now)}
            >
              {formatInstantWithDay(start, ctx.now)}
            </span>
          )}
        </span>
      );
    },
    paper: (row, ctx) => edWaitWords(row.movement, ctx.now, durMinutes),
  },
  {
    id: "route",
    header: "From and to",
    width: 140,
    cell: (row) => (
      <span className={styles.two}>
        {/* DA-17: hospital codes carry their full name (`ward-abbreviations.tsx`). */}
        <span className={styles.trunc} title={row.edShort}>
          <SpelledCodes text={row.edShort} />
        </span>
        <span className={`${styles.sub} ${styles.trunc}`} title={destinationText(row)}>
          <SpelledCodes text={destinationText(row)} />
        </span>
      </span>
    ),
    paper: (row) => `${row.edShort} to ${destinationText(row)}`,
  },
  {
    id: "lo",
    header: "Legal and obs",
    width: 132,
    cell: (row) => (
      <span className={styles.two}>
        <span className={styles.trunc}>{legalShort(row)}</span>
        {row.obs === "Standard" ? (
          <span className={styles.sub}>{obsLong(row)}</span>
        ) : (
          <span className={`${styles.sub} ${styles.glyphText}`}>
            <StatusGlyph tone={row.obs === "Urgent" ? "danger" : "warning"} size={8} />
            {obsLong(row)}
          </span>
        )}
      </span>
    ),
    paper: (row) => `${legalShort(row)}, ${obsLong(row).toLowerCase()}`,
  },
  {
    id: "legal",
    header: "Legal",
    width: 116,
    cell: (row) => <span className={styles.trunc}>{legalShort(row)}</span>,
    paper: (row) => legalShort(row),
  },
  {
    id: "obs",
    header: "Obs",
    width: 92,
    cell: (row) =>
      row.obs === "Standard" ? (
        <span className={styles.sub}>{obsShort(row)}</span>
      ) : (
        <span className={styles.glyphText}>
          <StatusGlyph tone={row.obs === "Urgent" ? "danger" : "warning"} size={8} />
          {obsShort(row)}
        </span>
      ),
    paper: (row) => obsShort(row),
  },
  {
    id: "due",
    header: "Due",
    width: 92,
    mono: true,
    cell: (row, ctx) => {
      const due = dueParts(row, ctx.now, ctx.dayZero, ctx.thresholds, ctx.face);
      return due ? (
        <span className={styles.two}>
          <b className={`${styles.mono} ${styles.nowrap}`}>
            {/* Audit A4-3: a hold ending within the hour carries the amber at-risk dot. */}
            {due.atRisk ? (
              <>
                <StatusGlyph tone="warning" size={8} />{" "}
              </>
            ) : null}
            {due.when}
          </b>
          <span className={`${styles.sub} ${styles.trunc}`}>{due.what}</span>
        </span>
      ) : (
        off
      );
    },
    // The printed sheet always reads the 24-hour face (D-254).
    paper: (row, ctx) => dueShort(row, ctx.now, ctx.dayZero, "sheet") ?? "",
  },
  {
    // U1 (site review, 12 Oct 2026): the action never truncates, so Next step takes the widest share
    // and Patient, Status and From and to give way (their words wrap in full; names never truncate).
    id: "next",
    header: "Next step",
    width: 270,
    cell: (row, ctx) => {
      const step = nextStep(row, ctx.now, ctx.cutoff, ctx.readyBeds, ctx.face);
      return (
        <span
          className={`${styles.next} ${styles[`next_${step.tone}`]}`}
          title={step.text}
          // H-39 (U15): the legal mismatch warning is read in full, so it is never cut to two lines.
          data-wrap-full={step.text.includes(LEGAL_MISMATCH_WARNING) ? "true" : undefined}
        >
          {step.tone === "act" || step.tone === "due" ? (
            <>
              <StatusGlyph tone={step.tone === "act" ? "danger" : "warning"} size={8} />{" "}
            </>
          ) : null}
          {step.text}
        </span>
      );
    },
    // Re-walk 20 Nov 2026: "Move by" reads the sheet's 24-hour face beside "Pull ends" (D-254).
    paper: (row, ctx) => nextStep(row, ctx.now, ctx.cutoff, ctx.readyBeds, "sheet").text,
  },
  {
    id: "dec",
    header: "Declined",
    width: 92,
    mono: true,
    cell: (row) => (row.declines.length ? <span className={styles.mono}>{row.declines.length}</span> : off),
    paper: (row) => String(row.declines.length),
  },
  {
    id: "tr",
    header: "Transport",
    width: 156,
    cell: (row) =>
      row.transport ? (
        <span className={styles.trunc}>
          {row.transport.leg ?? "Booked"}
          {/* ESC (5 Dec 2026): the escort, with its type, on its own smaller line, so a narrow column never
              wraps mid-phrase. Same words as the detail panel and the Movements cockpit. */}
          <span className={styles.escortLine}>{handoverEscortWords(row.transport)}</span>
        </span>
      ) : (
        <span className={styles.off}>Not booked</span>
      ),
    paper: (row) => (row.transport ? `${row.transport.leg ?? "Booked"}, ${handoverEscortWords(row.transport)}` : ""),
  },
];

export const DENSITY_COLUMNS: Record<HandoverDensity, HandoverColumnId[]> = {
  min: ["pt", "st", "wait", "route", "due", "next"],
  std: ["pt", "st", "wait", "route", "lo", "due", "next"],
  full: ["pt", "st", "wait", "route", "legal", "obs", "due", "next", "dec", "tr"],
};

/**
 * REG-293 (26 Dec 2026): the fitted Standard table drops the "Legal and obs" column, so the patient
 * cell carries both as one short line under the name.
 */
export function patientCellWithLegal(column: HandoverColumn): HandoverColumn {
  return {
    ...column,
    cell: (row, ctx) => (
      <>
        {column.cell(row, ctx)}
        <span className={`${styles.sub} ${styles.legalObs}`} data-testid="ward-handover-legal-obs">
          {legalShort(row)} · {obsLong(row)}
        </span>
      </>
    ),
  };
}

export function columnsFor(ids: HandoverColumnId[]): HandoverColumn[] {
  return HANDOVER_COLUMNS.filter((column) => ids.includes(column.id));
}
