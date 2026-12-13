"use client";

// V1-1 (D-436 item 2, Josh 13 Dec 2026): Home groups the "Accepted, bed not pulled" rows under one
// header that carries the tag and the count once, oldest first, five rows then "Show all". Rows keep
// the name, UMRN, ward line, time and button; only the repeated tag moves up to the header.

import { useId, useState } from "react";

import { Badge, Count, StatusGlyph } from "@/components/wf";

import { AcceptedPullRows } from "./coordinator/accepted-pull-rows";
import { ACCEPTED_PULL_TONE } from "./accepted-pull-tone";
import styles from "./coordinator/home-list.module.css";

/** How many accepted rows show before "Show all" (D-436 item 2). */
const ACCEPTED_PULL_SHOWN = 5;

/** The rows shown: the first five, oldest first as the list arrives, or every row once opened. */
export function acceptedPullShown<T>(rows: readonly T[], all: boolean): readonly T[] {
  return all ? rows : rows.slice(0, ACCEPTED_PULL_SHOWN);
}

export function AcceptedPullGroup({
  capped = true,
  ...props
}: Parameters<typeof AcceptedPullRows>[0] & {
  /** Home shows five then "Show all"; Alerts, the full list, passes false and shows every row. */
  capped?: boolean;
}) {
  const { toPull, phone } = props;
  const [opened, setAll] = useState(false);
  const all = opened || !capped;
  const headId = useId();
  const hidden = capped ? toPull.length - ACCEPTED_PULL_SHOWN : 0;
  return (
    <div role="group" aria-labelledby={toPull.length > 0 ? headId : undefined} data-testid="home-accepted-group">
      {toPull.length > 0 ? (
        <h3 className={styles.pullHead} id={headId} data-phone={phone ? "true" : undefined}>
          <span className={styles.pullHeadGlyph}>
            <StatusGlyph tone={ACCEPTED_PULL_TONE} />
          </span>
          <Badge size="sm">Accepted, bed not pulled</Badge>
          <Count n={toPull.length} />
          <span className={styles.pullHeadAside}>oldest first</span>
        </h3>
      ) : null}
      <AcceptedPullRows {...props} toPull={acceptedPullShown(toPull, all)} grouped />
      {hidden > 0 ? (
        <button
          type="button"
          className={styles.showMore}
          aria-expanded={all}
          onClick={() => setAll((open) => !open)}
          data-testid="home-accepted-show-all"
        >
          {all ? "Show fewer" : `Show all ${toPull.length}`}
        </button>
      ) : null}
    </div>
  );
}
