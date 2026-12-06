"use client";

import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";

import styles from "./referral-board.module.css";

/** D-338: what History says when the server's archive holds more rows than one read gives. */
export const HISTORY_CUT_SHORT_NOTE = "Showing the newest entries only. Older entries are in the archive.";

/** LIVE-4: what History says when the archive could not be read; the next poll asks again. */
export const HISTORY_BEHIND_NOTE = "History could not be brought up to date. It will try again; reload if this stays.";

/**
 * One plain line at the top of History, only when the archive read was cut short. A fact, not a
 * warning: nothing here asks anyone to act.
 */
export function HistoryCutShortNote() {
  const { shared } = useWardFlowSelect("shared");
  if (shared?.archiveFailed === true)
    return (
      <p className={styles.historyNote} data-testid="ward-history-behind" role="status">
        {HISTORY_BEHIND_NOTE}
      </p>
    );
  if (shared?.archiveCutShort !== true) return null;
  return (
    <p className={styles.historyNote} data-testid="ward-history-cut-short">
      {HISTORY_CUT_SHORT_NOTE}
    </p>
  );
}
