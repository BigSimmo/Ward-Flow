import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from "react";

import { Quiet, Card, CardHead, cx } from "@/components/wf";

import s from "./figure-tile-parts.module.css";

/** A row of figure tiles. `cols` sets the column count on a wide page. */
export function Strip({
  cols,
  label,
  id,
  testId,
  children,
}: {
  cols?: number;
  label: string;
  id?: string;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <ul
      id={id}
      data-testid={testId}
      className={cx(s.mmStrip, s.strip)}
      aria-label={label}
      style={cols ? ({ "--cols": cols } as CSSProperties) : undefined}
    >
      {children}
    </ul>
  );
}

/** One figure tile: a title, an optional large figure and unit, and a short sentence. */
export function Tile({
  title,
  fig,
  unit,
  sub,
  muted = false,
  testId,
  children,
}: {
  title: ReactNode;
  fig?: ReactNode;
  unit?: ReactNode;
  sub?: ReactNode;
  muted?: boolean;
  testId?: string;
  children?: ReactNode;
}) {
  return (
    <li className={cx(s.mmTile, s.tile, muted && s.muted)} data-testid={testId}>
      <div className={s.mmTileHead}>
        <h3 className={cx(s.mmTileTitle, s.tileTitle)}>{title}</h3>
      </div>
      {fig != null ? (
        <p className={s.fig}>
          <b>
            <Quiet>{fig}</Quiet>
          </b>
          {unit ? <span>{unit}</span> : null}
        </p>
      ) : null}
      {children}
      {sub ? <p className={s.mmSub}>{sub}</p> : null}
    </li>
  );
}

/** A titled card for a panel of a report page. */
export function FigureCard({
  id,
  title,
  meta,
  className,
  children,
  ...rest
}: Omit<ComponentPropsWithoutRef<"section">, "title" | "id"> & {
  id: string;
  title: string;
  meta?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={cx(s.card, className)} aria-labelledby={id} data-ward-primitive="panel" {...rest}>
      <CardHead id={id} title={title} meta={meta} />
      {children}
    </Card>
  );
}
