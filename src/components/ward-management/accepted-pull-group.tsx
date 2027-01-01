"use client";

// V1-1 (D-436 item 2, Josh 13 Dec 2026): Home groups the "Accepted, bed not pulled" rows under one
// header that carries the tag and the count once, oldest first, five rows then "Show all". Rows keep
// the name, UMRN, ward line, time and button; only the repeated tag moves up to the header.

import { useId, useState } from "react";

import { InfoTip, Badge, Count, ShowMoreRow, StatusGlyph, foldHidden, foldLimit } from "@/components/wf";

import { AcceptedPullRows } from "./coordinator/accepted-pull-rows";
import { ACCEPTED_PULL_TONE } from "./accepted-pull-tone";
import { ACCEPTED_NO_BED_TITLE, ACCEPTED_PULL_TITLE } from "./ward-accepted-awaiting-pull";
import styles from "./coordinator/home-list.module.css";

/** The group's order, behind its ⓘ on Home and Alerts alike. */
export const ACCEPTED_ORDER_LINE = "Order: longest first.";

/** How many accepted rows show before "Show all" (D-436 item 2). */
const ACCEPTED_PULL_SHOWN = 5;

/**
 * The rows shown: the first five, oldest first as the list arrives, or every row once opened. The
 * kit's fold rule applies: when folding would hide only one row, every row shows.
 */
export function acceptedPullShown<T>(rows: readonly T[], all: boolean): readonly T[] {
  return all ? rows : rows.slice(0, foldLimit(rows.length, ACCEPTED_PULL_SHOWN));
}

/** D-809: who has a bed to pull, and who waits for one on a ward with none ready. Each keeps its order. */
export function splitByBedReady<T extends { noBedReady?: boolean }>(rows: readonly T[]): { jobs: T[]; waiting: T[] } {
  return { jobs: rows.filter((row) => !row.noBedReady), waiting: rows.filter((row) => row.noBedReady) };
}

/** The section's spoken name: the waiting list's own when nobody in it has a bed to pull. */
export function acceptedSectionLabel(rows: readonly { noBedReady?: boolean }[]): string {
  return rows.length > 0 && rows.every((row) => row.noBedReady) ? ACCEPTED_NO_BED_TITLE : ACCEPTED_PULL_TITLE;
}

type GroupProps = Parameters<typeof AcceptedPullRows>[0];

/** The group header, the same on Home and Alerts, on the desk and a phone. */
export function AcceptedHead({
  id,
  title,
  count,
  phone,
}: {
  id: string;
  title: string;
  count: number;
  phone: boolean;
}) {
  return (
    <h3 className={styles.pullHead} id={id} data-phone={phone ? "true" : undefined}>
      <span className={styles.pullHeadGlyph}>
        <StatusGlyph tone={ACCEPTED_PULL_TONE} />
      </span>
      <Badge size="sm">{title}</Badge>
      <Count n={count} />
      <span className={styles.pullHeadAside}>
        <InfoTip about="this order">{ACCEPTED_ORDER_LINE}</InfoTip>
      </span>
    </h3>
  );
}

function AcceptedGroup({ title, groupTestId, ...props }: GroupProps & { title: string; groupTestId: string }) {
  const { toPull, phone, kept = [], extra = [] } = props;
  const total = toPull.length + extra.length;
  const [all, setAll] = useState(false);
  const headId = useId();
  const rowsId = `${headId}-rows`;
  const hidden = foldHidden(total, ACCEPTED_PULL_SHOWN);
  return (
    <div role="group" aria-labelledby={total > 0 ? headId : undefined} data-testid={groupTestId}>
      {total > 0 ? <AcceptedHead id={headId} title={title} count={total} phone={phone} /> : null}
      <div id={rowsId}>
        <AcceptedPullRows
          {...props}
          limit={acceptedPullShown([...toPull, ...extra], all).length}
          {...(total > 0 && kept.length > 0 ? { kept: [] } : {})}
          grouped
        />
      </div>
      {hidden > 0 ? (
        <ShowMoreRow expanded={all} controls={rowsId} total={total} onClick={() => setAll((open) => !open)} />
      ) : null}
    </div>
  );
}

export function AcceptedPullGroup(props: GroupProps) {
  const { toPull, kept = [], testId, extra = [] } = props;
  const referrals = splitByBedReady(toPull);
  const agreed = splitByBedReady(extra);
  const jobs = referrals.jobs.length + agreed.jobs.length;
  const waiting = referrals.waiting.length + agreed.waiting.length;
  // D-446 (Josh, 14 Dec 2026): a bed just pulled is no longer "Accepted, bed not pulled", so with
  // unpulled rows present its kept row (with Undo) is drawn after the group, not inside it. With no
  // unpulled rows it renders as before, in the group's body, where there is no header to mislead.
  return (
    <>
      {jobs + kept.length > 0 ? (
        <AcceptedGroup
          {...props}
          toPull={referrals.jobs}
          extra={agreed.jobs}
          title={ACCEPTED_PULL_TITLE}
          groupTestId="home-accepted-group"
        />
      ) : null}
      {jobs > 0 && kept.length > 0 ? (
        <AcceptedPullRows {...props} toPull={[]} extra={[]} testId={`${testId}-kept`} />
      ) : null}
      {waiting > 0 ? (
        <AcceptedGroup
          {...props}
          toPull={referrals.waiting}
          extra={agreed.waiting}
          kept={[]}
          testId={`${testId}-no-bed`}
          title={ACCEPTED_NO_BED_TITLE}
          groupTestId="home-accepted-no-bed-group"
        />
      ) : null}
    </>
  );
}
