"use client";

/**
 * TAP A NUMBER TO SEE WHO IS IN IT (feature plan item 5). The figure stays where it is and becomes a
 * button named by its own visible words (WCAG 2.5.3), with `aria-haspopup` saying it opens a list. On a wider screen it opens a small pop-up beside the
 * figure (the kit's `Popover`); on a phone, a bottom sheet (the kit's `Sheet`). The list inside is
 * fetched on first use, so phone first loads carry only this button.
 *
 * The caller hands over the list the figure was counted from (`rows`), never a second list; the
 * panel checks the rows add up to the figure before it shows any (`breakdownView`). See
 * `count-breakdown-model.ts` for the scope and small-number rules. Not for the wall TV.
 */
import dynamic from "next/dynamic";
import Link from "next/link";
import { withLoadRetry } from "@/components/ward-management/load-retry";
import { useId, useRef, useState, type ReactNode } from "react";

import { Popover, SrOnly, StateLine, useIsPhone } from "@/components/wf";
import type { Instant } from "@/components/ward-management/ward-clock";

import { breakdownTotal, type BreakdownKind, type BreakdownRow, type BreakdownScope } from "./count-breakdown-model";
import type { BreakdownFact } from "./count-breakdown-rows";
import styles from "./count-breakdown.module.css";

const loadPanel = () => import("./count-breakdown-panel");
const CountBreakdownPanel = dynamic(
  withLoadRetry(() => loadPanel().then((m) => m.CountBreakdownPanel)),
  {
    loading: () => <StateLine kind="loading" compact title="Loading the list" />,
  },
);
const CountBreakdownSheet = dynamic(
  withLoadRetry(() => loadPanel().then((m) => m.CountBreakdownSheet)),
  { loading: () => null },
);

export type CountBreakdownProps = {
  /** The figure, exactly as shown. */
  value: number;
  /** What it counts, after the number: "open ED movements", "beds ready". */
  noun: string;
  kind?: BreakdownKind;
  scope?: BreakdownScope;
  /** The minute the figure was counted, from the same `now` the figure used. */
  countedAt: Instant;
  /** The figure's own list, built on opening. */
  rows: () => readonly BreakdownRow[];
  /** Optional fact lines above the list: parts of the figure (audit two #91). */
  facts?: () => readonly BreakdownFact[];
  /** The panel's own first line and name, for a figure that is not "N things, counted at". */
  sentence?: string;
  panelTitle?: string;
  /** `end` for a figure at the right of its row, so the pop-up stays on the page. */
  align?: "start" | "end";
  /** The button's look: the figure's own label or cell class, so the figure looks as before. */
  className?: string;
  anchorClassName?: string;
  testId?: string;
  /** The trigger's id and `aria-labelledby` (a hero figure passes its value and label ids). */
  id?: string;
  labelledBy?: string;
  children: ReactNode;
};

export function CountBreakdown({
  value,
  noun,
  kind = "people",
  scope = "own",
  countedAt,
  rows,
  facts,
  sentence,
  panelTitle,
  align,
  className,
  anchorClassName,
  testId,
  id,
  labelledBy,
  children,
}: CountBreakdownProps) {
  const isPhone = useIsPhone();
  const [sheetOpen, setSheetOpen] = useState(false);
  const phoneTriggerRef = useRef<HTMLButtonElement>(null);
  const panelProps = { value, noun, kind, scope, countedAt, rows, facts, sentence };
  const title = panelTitle ?? (kind === "beds" ? `Where the ${value} ${noun} are` : `Who is in ${value} ${noun}`);
  // D12 (friction challenge): beds that are all in one place need no list to say where; the figure
  // links straight to that place. Only a bed count whose one row holds the whole figure and opens.
  // Worked out on every render, so the link always names the ward that holds the beds counted now
  // (a move of the same number of ready beds between wards changes neither the figure nor the minute).
  const only = kind === "beds" ? rows() : [];
  const single =
    only.length === 1 && only[0]!.href !== undefined && breakdownTotal(only) === value ? only[0] : undefined;
  const whereId = useId();
  // NEW-4, NEW-22: a hero figure's label is a button only on screen; on paper it names the figure.
  const printShow = labelledBy ? "" : undefined;

  if (single?.href) {
    return (
      <Link
        href={single.href}
        className={className}
        id={id}
        aria-labelledby={labelledBy ? `${labelledBy} ${whereId}` : undefined}
        data-testid={testId}
        data-count-breakdown=""
      >
        {children}
        <SrOnly id={whereId}>{`, opens ${single.label}`}</SrOnly>
      </Link>
    );
  }

  if (isPhone) {
    return (
      <>
        <button
          ref={phoneTriggerRef}
          type="button"
          className={className}
          id={id}
          aria-labelledby={labelledBy}
          aria-haspopup="dialog"
          aria-expanded={sheetOpen}
          data-testid={testId}
          data-count-breakdown=""
          data-print-show={printShow}
          onClick={() => setSheetOpen(true)}
          onPointerEnter={() => void loadPanel().catch(() => undefined)}
        >
          {children}
        </button>
        {sheetOpen ? (
          <CountBreakdownSheet
            {...panelProps}
            title={title}
            returnFocusRef={phoneTriggerRef}
            onClose={() => setSheetOpen(false)}
          />
        ) : null}
      </>
    );
  }

  return (
    <Popover
      label={title}
      align={align}
      className={anchorClassName}
      panelClassName={styles.popover}
      trigger={({ ref, onKeyDown, ...props }) => (
        <button
          ref={ref}
          type="button"
          {...props}
          onKeyDown={onKeyDown}
          className={className}
          id={id}
          aria-labelledby={labelledBy}
          data-testid={testId}
          data-count-breakdown=""
          data-print-show={printShow}
          onPointerEnter={() => void loadPanel().catch(() => undefined)}
          onFocus={() => void loadPanel().catch(() => undefined)}
        >
          {children}
        </button>
      )}
    >
      {() => <CountBreakdownPanel {...panelProps} />}
    </Popover>
  );
}
