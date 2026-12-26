"use client";

/**
 * The shared pieces of the statistics pages (redesign approved by Josh, 1 Nov 2026, Q135), built
 * from the app's own kit (Card, CardHead, Segmented, FilterChip, BarList, Meter, StackBar,
 * StatusGlyph, the table class) and the Capacity page's tile strip and card foot. Nothing here
 * calculates: every figure is handed in by the page that owns it.
 */
import { browseMeta, useBrowseLead } from "../statistics-browse-slot";
import browseStyles from "../statistics-browse.module.css";
import { type ComponentPropsWithoutRef, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import {
  BarList,
  Card,
  CardHead,
  Meter,
  SrOnly,
  StackBar,
  StatusGlyph,
  cx,
  tableClasses,
  type BarListRow,
  type StackSegment,
  type WfTone,
} from "@/components/wf";
import { HowWorkedOut } from "@/components/ward-management/capacity/capacity-how-worked-out";
import cap from "@/components/ward-management/capacity/capacity-page.module.css";
import hero from "../statistics-hero.module.css";

import s from "./statistics-redesign.module.css";

export { s as redesignStyles };

export function Glyph({ tone }: { tone: WfTone }) {
  return <StatusGlyph tone={tone} size={9} />;
}

export function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={s.link}>
      {children}
      <ChevronRight size={14} aria-hidden="true" />
    </Link>
  );
}

/** The Capacity card foot: one short line, the method folded away, one link. */
export function Foot({ children, how, link }: { children?: ReactNode; how?: ReactNode[]; link?: ReactNode }) {
  return (
    <div className={cx(cap.cardFoot, s.foot)}>
      <span className={s.footLead}>{children}</span>
      {how ? (
        <div className={s.how}>
          <HowWorkedOut label="How this is counted">
            {how.map((line, index) => (
              <p key={index}>{line}</p>
            ))}
          </HowWorkedOut>
        </div>
      ) : null}
      {link}
    </div>
  );
}

export function StatCardR({
  id,
  title,
  meta,
  aside,
  foot,
  className,
  children,
  ...rest
}: Omit<ComponentPropsWithoutRef<"section">, "title" | "id"> & {
  id: string;
  title: string;
  meta?: ReactNode;
  aside?: ReactNode;
  foot?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  // Network's Browse card: the segment's first card carries the Browse head, its own control below.
  const browse = useBrowseLead();
  if (browse) {
    return (
      <Card className={cx(s.card, className)} aria-labelledby={id} data-ward-primitive="panel" {...rest}>
        <CardHead id={id} className={hero.cardHead} title="Browse" meta={browseMeta(title, meta)} action={browse} />
        {aside ? <div className={browseStyles.tools}>{aside}</div> : null}
        {children}
        {foot}
      </Card>
    );
  }
  return (
    <Card className={cx(s.card, className)} aria-labelledby={id} data-ward-primitive="panel" {...rest}>
      <CardHead id={id} className={hero.cardHead} title={title} meta={meta} action={aside} />
      {children}
      {foot}
    </Card>
  );
}

export function Strip({
  cols,
  even = false,
  label,
  id,
  testId,
  children,
}: {
  cols?: number;
  /** Every tile the same height, together filling the card, so the card ends level with its row. */
  even?: boolean;
  label: string;
  id?: string;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <ul
      id={id}
      data-testid={testId}
      className={cx(cap.mmStrip, s.strip, even && s.even)}
      aria-label={label}
      style={cols ? ({ "--cols": cols } as CSSProperties) : undefined}
    >
      {children}
    </ul>
  );
}

export function Now({ tone, children }: { tone?: "warning" | "danger" | "success"; children: ReactNode }) {
  const ink =
    tone === "warning" ? cap.warnInk : tone === "danger" ? s.dangerInk : tone === "success" ? s.okInk : s.nowMuted;
  return (
    <span className={cx(cap.mmTileNow, ink)}>
      {tone ? <Glyph tone={tone} /> : null}
      {children}
    </span>
  );
}

export function Tile({
  title,
  now,
  fig,
  unit,
  sub,
  muted = false,
  slimFig = false,
  row = false,
  testId,
  children,
}: {
  title: ReactNode;
  now?: ReactNode;
  fig?: ReactNode;
  unit?: ReactNode;
  sub?: ReactNode;
  muted?: boolean;
  /** The page-top redesign (Josh, 9 Nov 2026): the figure at strip size, so it never outweighs the hero's. */
  slimFig?: boolean;
  /** One short fact and no figure: the title and the fact on one line. */
  row?: boolean;
  testId?: string;
  children?: ReactNode;
}) {
  return (
    <li className={cx(cap.mmTile, s.tile, muted && s.muted, row && s.rowTile)} data-testid={testId}>
      <div className={cap.mmTileHead}>
        <h3 className={cx(cap.mmTileTitle, s.tileTitle)}>{title}</h3>
        {now}
      </div>
      {fig != null ? (
        <p className={cx(s.fig, slimFig && s.slimFig)}>
          <b>{fig}</b>
          {unit ? <span>{unit}</span> : null}
        </p>
      ) : null}
      {children}
      {sub ? <p className={cap.mmSub}>{sub}</p> : null}
    </li>
  );
}

export function Facts({ items }: { items: { value: ReactNode; label: string; tone?: WfTone; warn?: boolean }[] }) {
  return (
    <span className={s.facts}>
      {items.map((item) => (
        <span key={item.label} className={item.warn ? s.warnInk : undefined}>
          {item.tone ? <Glyph tone={item.tone} /> : null}
          <b>{item.value}</b> {item.label}
        </span>
      ))}
    </span>
  );
}

/** Beds in use, pulled, closed and ready, as one stacked bar (the kit's StackBar). */
export function BedStack({
  label,
  used,
  pulled,
  closed = 0,
  ready,
  beds,
}: {
  label: string;
  used: number;
  pulled: number;
  closed?: number;
  ready: number;
  beds: number;
}) {
  const segments: StackSegment[] = [
    { id: "used", value: used - pulled, fill: "data-1", label: "Occupied" },
    { id: "pulled", value: pulled, fill: "data-1", hatch: true, label: "Pulled" },
    { id: "closed", value: closed, fill: "closed", label: "Closed" },
    { id: "ready", value: ready, fill: "ready", label: "Ready" },
    { id: "rest", value: Math.max(0, beds - used - closed - ready), fill: "track", label: "Other" },
  ];
  return <StackBar segments={segments} label={label} className={s.stackGap} />;
}

type BarRow = { name: string; label?: ReactNode; value: number; display?: ReactNode; sub?: string; flag?: WfTone };

/** One series, value at the tip, recessive track (the kit's BarList). */
export function Bars({
  rows,
  label,
  max,
  mean,
  meanLabel,
}: {
  rows: BarRow[];
  label: string;
  max?: number;
  mean?: number;
  meanLabel?: string;
}) {
  const list: BarListRow[] = rows.map((row) => ({
    id: row.name,
    label: row.label ?? row.name,
    labelText: row.name,
    sub: row.sub,
    value: row.value,
    display: row.display ?? String(row.value),
    valueText: typeof row.display === "string" ? row.display : undefined,
    flag: row.flag,
  }));
  return (
    <div className={s.bars}>
      <BarList rows={list} label={label} max={max} mean={mean} meanLabel={meanLabel} />
    </div>
  );
}

/** A nought, a dash or "none" reads quieter than a figure. */
export function Z({ v }: { v: ReactNode }) {
  // Table polish (Nov 2026): an empty cell's word ("None", "Too few") reads in quiet body type, not mono figures.
  if (v === "None" || v === "Too few") return <span className={`${s.zero} ${s.zeroWord}`}>{v}</span>;
  return v === 0 || v === "0" || v === "none" || v === "–" || v === "—" ? (
    <span className={s.zero}>{v}</span>
  ) : (
    <>{v}</>
  );
}

export function Name({ name, sub }: { name: ReactNode; sub?: string }) {
  return (
    <span className={s.name}>
      {name}
      {sub ? <small>{sub}</small> : null}
    </span>
  );
}

/**
 * Occupancy with the kit's Meter; at or over `threshold` takes the warning fill and glyph. The tick
 * sits at `marker` when given (D-438: the 85% marker tick, amber from 95%).
 */
export function Occ({
  pct,
  threshold,
  marker,
  min,
  label,
}: {
  pct: number;
  threshold: number;
  marker?: number;
  /** V4-6: start the drawn track here (a 60 to 100 window) so near-full rows differ in length. */
  min?: number;
  label: string;
}) {
  const hot = pct >= threshold;
  return (
    <span className={s.occ} data-window={min ? "true" : undefined}>
      <Meter
        value={pct}
        max={100}
        min={min}
        threshold={marker ?? threshold}
        fill={hot ? "warning" : "data-1"}
        label={label}
        valueText={null}
      />
      <b className={s.gv}>
        {hot ? <Glyph tone="warning" /> : null}
        {pct}%
      </b>
    </span>
  );
}

type Cell = ReactNode;
type Row = { cells: Cell[]; kind?: "total" | "group"; key?: string };

/** A plain table with the kit's table class: first cell is the row header, ">" marks a number column. */
export function DataTable({
  cols,
  rows,
  caption,
  className,
}: {
  cols: string[];
  rows: Row[];
  caption: string;
  className?: string;
}) {
  const right = cols.map((col) => col.startsWith(">"));
  return (
    // A table can scroll sideways, so its wrapper takes focus and a name (axe scrollable-region-focusable).
    <div className={s.tableWrap} tabIndex={0} role="region" aria-label={`${caption}, scrollable table`}>
      <table className={cx(tableClasses.table, s.table, className)}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {cols.map((col, index) => (
              <th key={col} scope="col" className={right[index] ? s.r : undefined}>
                {col.replace(/^>/, "")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) =>
            row.kind === "group" ? (
              <tr key={row.key ?? rowIndex} className={s.group}>
                <th scope="rowgroup" colSpan={cols.length}>
                  {row.cells[0]}
                </th>
              </tr>
            ) : (
              <tr key={row.key ?? rowIndex} className={row.kind === "total" ? s.total : undefined}>
                {row.cells.map((cell, index) =>
                  index === 0 ? (
                    <th key={index} scope="row">
                      {cell}
                    </th>
                  ) : (
                    <td key={index} className={right[index] ? cx(s.r, tableClasses.num) : undefined}>
                      {cell}
                    </td>
                  ),
                )}
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Grid({
  layout = "halves",
  top = false,
  children,
}: {
  layout?: "halves" | "thirds" | "wide";
  top?: boolean;
  children: ReactNode;
}) {
  return <div className={cx(s.grid, s[layout], top && s.top)}>{children}</div>;
}

/**
 * A phone strip label kept to about 14 characters so the strip never wraps (phone audit, approved
 * by Josh 1 Nov 2026); a screen reader still hears the full words.
 */
export function ShortLabel({ short, full }: { short: string; full: string }) {
  return (
    <>
      <span aria-hidden="true">{short}</span>
      <SrOnly>{full}</SrOnly>
    </>
  );
}
