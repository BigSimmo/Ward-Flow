import type { CensusRow } from "./patient-census";
import styles from "./census.module.css";

/** Item 109: action labels (never recorded facts) that may be said once down a column. */
const REPEATABLE_STEPS = new Set(["Find a bed", "Arrange the move"]);

/** The row above already shows the same action, owner and glyph, so this row need not repeat it on screen. */
export function repeatsStepAbove(row: CensusRow, above: CensusRow): boolean {
  return (
    REPEATABLE_STEPS.has(row.next) &&
    row.next === above.next &&
    row.nextWho === above.nextWho &&
    row.glyph === above.glyph &&
    row.nextWho.trim().length > 0
  );
}

/** The Next cell's words: said once down a column, kept whole for screen readers. */
export function CensusNextLabel({ row, sameStepAsAbove }: { row: CensusRow; sameStepAsAbove: boolean }) {
  if (sameStepAsAbove) {
    return (
      <span className="sr-only">
        {row.next}, {row.nextWho}
      </span>
    );
  }
  return (
    <span className={styles.two}>
      <b>{row.next}</b>
      <span>{row.nextWho || (row.group === "ward" ? "Nothing open" : "No open record")}</span>
    </span>
  );
}
