"use client";

// V1-1 (D-436 item 2, Josh 13 Dec 2026): Home groups the "Accepted, bed not pulled" rows under one
// header that carries the tag and the count once, oldest first, five rows then "Show all". Rows keep
// the name, UMRN, ward line, time and button; only the repeated tag moves up to the header.

import { useId, useState } from "react";

import { InfoTip, Badge, Count, ShowMoreRow, StatusGlyph, foldHidden, foldLimit } from "@/components/wf";

import { AcceptedPullRows } from "./coordinator/accepted-pull-rows";
import { ACCEPTED_PULL_TONE } from "./accepted-pull-tone";
import styles from "./coordinator/home-list.module.css";

/** How many accepted rows show before "Show all" (D-436 item 2). */
const ACCEPTED_PULL_SHOWN = 5;

/**
 * The rows shown: the first five, oldest first as the list arrives, or every row once opened. The
 * kit's fold rule applies: when folding would hide only one row, every row shows.
 */
export function acceptedPullShown<T>(rows: readonly T[], all: boolean): readonly T[] {
  return all ? rows : rows.slice(0, foldLimit(rows.length, ACCEPTED_PULL_SHOWN));
}

export function AcceptedPullGroup({
  capped = true,
  ...props
}: Parameters<typeof AcceptedPullRows>[0] & {
  /** Home shows five then "Show all"; Alerts, the full list, passes false and shows every row. */
  capped?: boolean;
}) {
  const { toPull, phone, kept = [], testId } = props;
  // D-446 (Josh, 14 Dec 2026): a bed just pulled is no longer "Accepted, bed not pulled", so with
  // unpulled rows present its kept row (with Undo) is drawn after the group, not inside it. With no
  // unpulled rows it renders as before, in the group's body, where there is no header to mislead.
  const keptAfter = toPull.length > 0 && kept.length > 0;
  const [opened, setAll] = useState(false);
  const all = opened || !capped;
  const headId = useId();
  const rowsId = `${headId}-rows`;
  const hidden = capped ? foldHidden(toPull.length, ACCEPTED_PULL_SHOWN) : 0;
  return (
    <>
      <div role="group" aria-labelledby={toPull.length > 0 ? headId : undefined} data-testid="home-accepted-group">
        {toPull.length > 0 ? (
          <h3 className={styles.pullHead} id={headId} data-phone={phone ? "true" : undefined}>
            <span className={styles.pullHeadGlyph}>
              <StatusGlyph tone={ACCEPTED_PULL_TONE} />
            </span>
            <Badge size="sm">Accepted, bed not pulled</Badge>
            <Count n={toPull.length} />
            <span className={styles.pullHeadAside}>
              <InfoTip about="this order">Order: oldest first.</InfoTip>
            </span>
          </h3>
        ) : null}
        <div id={rowsId}>
          <AcceptedPullRows
            {...props}
            toPull={acceptedPullShown(toPull, all)}
            {...(keptAfter ? { kept: [] } : {})}
            grouped
          />
        </div>
        {hidden > 0 ? (
          <ShowMoreRow expanded={all} controls={rowsId} total={toPull.length} onClick={() => setAll((open) => !open)} />
        ) : null}
      </div>
      {keptAfter ? <AcceptedPullRows {...props} toPull={[]} testId={`${testId}-kept`} /> : null}
    </>
  );
}
