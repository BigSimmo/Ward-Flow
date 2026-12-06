"use client";

import { useWardFlowSelect } from "@/components/ward-management/ward-flow-provider";

import styles from "./referral-board.module.css";

/** D-338: what History says when the server's archive holds more rows than one read gives. */
export const HISTORY_CUT_SHORT_NOTE = "Showing the newest entries only. Older entries are in the archive.";

/**
 * One plain line at the top of History, only when the archive read was cut short. A fact, not a
 * warning: nothing here asks anyone to act.
 */
export function HistoryCutShortNote() {
  const { shared } = useWardFlowSelect("shared");
  if (shared?.archiveCutShort !== true) return null;
  return (
    <p className={styles.historyNote} data-testid="ward-history-cut-short">
      {HISTORY_CUT_SHORT_NOTE}
    </p>
  );
}
