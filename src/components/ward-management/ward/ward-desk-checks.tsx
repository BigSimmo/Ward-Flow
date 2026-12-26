"use client";

import type { ReactNode } from "react";
import styles from "./ward-home-tab.module.css";

/**
 * Ward home's "Checks and ward details" card (UX review D-270, pattern D; placement D-276; item 103,
 * 19 Dec 2026). Open beside or under the beds; folded, with its counts on one line, once the page is
 * one column; the caller keys it on `folded` so the open state resets. Moved out of `ward-home-tab.tsx` unchanged so that file stays inside its line cap.
 */
export function WardDeskChecks({
  folded,
  line,
  foot,
  refreshMark,
}: {
  folded: boolean;
  line: ReactNode;
  foot: ReactNode;
  refreshMark: ReactNode;
}) {
  return (
    <details open={!folded} className={`${styles.phoneFigures} ${styles.deskChecks}`} data-testid="ward-desk-checks">
      <summary>
        <span className={styles.phoneFiguresTitle}>Checks and ward details</span>
        {line ? <span className={styles.phoneFiguresLine}>{line}</span> : null}
      </summary>
      <div className={styles.phoneFiguresBody}>
        <div className={styles.phoneFiguresFoot}>{foot}</div>
        {refreshMark}
      </div>
    </details>
  );
}

/**
 * The same card at the foot of a phone's Ward home. The bed counts repeated the hero and the group
 * headings, so the fold keeps only the ward's details and what is not checked (audit, 11 Oct 2026).
 */
export function WardPhoneChecks({ line, foot }: { line: ReactNode; foot: ReactNode }) {
  return (
    <details className={styles.phoneFigures} data-testid="ward-phone-figures">
      <summary>
        <span className={styles.phoneFiguresTitle}>Checks and ward details</span>
        {line ? <span className={styles.phoneFiguresLine}>{line}</span> : null}
      </summary>
      <div className={styles.phoneFiguresBody}>
        {foot ? <div className={styles.phoneFiguresFoot}>{foot}</div> : null}
      </div>
    </details>
  );
}
