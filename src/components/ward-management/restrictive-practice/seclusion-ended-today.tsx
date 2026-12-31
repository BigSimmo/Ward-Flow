"use client";

import { Button, Card, CardHead } from "@/components/wf";

import { formatInstantWithDay, splitDuration, type Instant } from "../ward-clock";
import { undoWindowUntil } from "../ward-undo-until";
import { undoWindowRefusal } from "../ward-undo";
import { restrictivePracticeLabel } from "./restrictive-practice-view";
import { EarlierEpisodes } from "./seclusion-corrected";
import styles from "./seclusion-forms-view.module.css";
import type { SeclusionLiveRow } from "./seclusion-summary";

/**
 * Clinical sitting 26 Dec 2026, Q8: seclusion and restraint that ended today, with Undo for the five
 * minutes after the end was recorded. The minutes are between the two typed times, nothing more.
 */
export function SeclusionEndedToday({
  rows,
  now,
  mayRecord,
  mayCorrect,
  onCorrect,
  onUndo,
}: {
  rows: readonly SeclusionLiveRow[];
  now: Instant;
  mayRecord: boolean;
  /** Q11: whether this desk recorded the entry, or is the coordinator. */
  mayCorrect: (row: SeclusionLiveRow) => boolean;
  onCorrect: (row: SeclusionLiveRow) => void;
  onUndo: (row: SeclusionLiveRow) => void;
}) {
  if (rows.length === 0) return null;
  return (
    <Card data-testid="seclusion-ended-today">
      <CardHead title="Ended today" meta={`${rows.length} ${rows.length === 1 ? "episode" : "episodes"}`} level={2} />
      <ul className={styles.rows}>
        {rows.map((row) => {
          const { startedAt, endedAt, endRecordedAt } = row.episode;
          const ended = endedAt ?? startedAt;
          const undoOpen = mayRecord && endRecordedAt !== undefined && undoWindowRefusal(endRecordedAt, now) === null;
          return (
            <li key={row.episode.id} className={styles.row} data-testid="seclusion-ended-row">
              <span className={styles.rowMain}>
                <span className={styles.name}>{row.name}</span>
                <span className={styles.detail}>{row.unit.name}</span>
              </span>
              <span className={styles.rowWhat}>
                <span>{restrictivePracticeLabel(row.episode.practice)}</span>
                <span className={styles.detail}>
                  {formatInstantWithDay(startedAt, now)} to {formatInstantWithDay(ended, now)} ·{" "}
                  {splitDuration(ended - startedAt)} · {row.episode.endRecordedBy ?? row.episode.recordedBy}
                </span>
                <EarlierEpisodes episode={row.episode} now={now} />
              </span>
              {mayCorrect(row) ? (
                <Button variant="ghost" size="sm" onClick={() => onCorrect(row)} data-testid="seclusion-correct">
                  Correct
                </Button>
              ) : null}
              {undoOpen ? (
                <Button variant="ghost" size="sm" onClick={() => onUndo(row)} data-testid="seclusion-end-undo">
                  Undo until {undoWindowUntil(endRecordedAt)}
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
