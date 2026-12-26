import type { ReactNode } from "react";
import styles from "./ward-home-tab.module.css";

/**
 * The ward's details at the foot of a phone. Audit 11 Oct 2026: no bed counts here; the hero and the
 * group headings have them.
 */
export function WardPhoneFigures({ summary, foot }: { summary?: ReactNode; foot?: ReactNode }) {
  return (
    <details className={styles.phoneFigures} data-testid="ward-phone-figures">
      <summary>
        <span className={styles.phoneFiguresTitle}>Checks and ward details</span>
        {summary ? <span className={styles.phoneFiguresLine}>{summary}</span> : null}
      </summary>
      <div className={styles.phoneFiguresBody}>
        {foot ? <div className={styles.phoneFiguresFoot}>{foot}</div> : null}
      </div>
    </details>
  );
}
