import styles from "./ward-loading-chrome.module.css";

/**
 * D-442 (SPEED-2): while a held first load waits to know the desk, the page shows the app's own
 * frame instead of a bare "Loading page" screen. Everything here is static markup and CSS: no data
 * hooks, no lazy imports, no counts, badges or desk-specific labels (D-137 holds: nothing shows a
 * figure before the desk is known). Decoration only, so it is hidden from assistive technology; the
 * page's own "Loading page" status still speaks.
 */
const ROWS = ["a", "b", "c", "d", "e", "f"] as const;

/** The sidebar's inside: the BedChart mark and grey rows where the places go. */
export function WardRailPlaceholderBody() {
  return (
    <>
      <div className={styles.railBrand}>
        <span>BedChart</span>
        <span className={styles.railChip}>WA</span>
      </div>
      <ul className={styles.railList}>
        {ROWS.map((key) => (
          <li key={key} className={styles.railRow}>
            <span className={styles.icon} />
            <span className={styles.bar} />
          </li>
        ))}
      </ul>
    </>
  );
}

/** The top bar's shape, and on a phone the bottom tab bar, with no figures or desk names. */
export function WardBarPlaceholder() {
  return (
    <div aria-hidden="true" data-wf-bar-placeholder="">
      <div className={styles.top}>
        <span className={styles.menu} />
        <span className={styles.topTitle}>BedChart</span>
        <span className={styles.chip} />
        <span className={styles.search} />
        <span className={styles.spacer} />
        <span className={styles.round} />
        <span className={styles.round} />
      </div>
      <div className={styles.dock}>
        <span className={styles.tab} />
        <span className={styles.tab} />
        <span className={`${styles.tab} ${styles.plus}`} />
        <span className={styles.tab} />
        <span className={styles.tab} />
      </div>
    </div>
  );
}
