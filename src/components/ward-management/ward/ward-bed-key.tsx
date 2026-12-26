/** The key under the ward's beds, in two labelled groups: what a square means, then what a mark means. */
import { BedSquaresKey } from "@/components/ward-management/bed-squares";
import { StatusGlyph } from "@/components/wf";
import styles from "./ward-home-tab.module.css";

export function WardBedKey() {
  return (
    <div className={styles.bedKey}>
      <span className={styles.keyTitle} aria-hidden="true">
        Bed squares
      </span>
      <BedSquaresKey className={styles.squaresKey} />
      <span className={styles.keyTitle} aria-hidden="true">
        Bed marks
      </span>
      <span className={styles.keyItems} role="group" aria-label="Symbol key">
        <span>
          <StatusGlyph tone="danger" size={9} />
          Act now
        </span>
        <span>
          <StatusGlyph tone="warning" size={9} />
          At risk
        </span>
        <span>
          <StatusGlyph tone="info" size={9} />
          Moving
        </span>
        <span>
          <StatusGlyph tone="neutral" size={9} />
          Waiting
        </span>
      </span>
    </div>
  );
}
