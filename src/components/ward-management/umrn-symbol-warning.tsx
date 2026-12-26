import { StatusGlyph } from "@/components/wf";

import styles from "./umrn-symbol-warning.module.css";

/** Anything but a letter or a number. The health service has not confirmed a format, so this never blocks a save. */
const SYMBOL = /[^\p{L}\p{N}\s]/u;

/** A small note under a UMRN box (P2, Josh, 26 Dec 2026). It never repeats what was typed. */
export function UmrnSymbolWarning({ umrn }: { umrn: string }) {
  return (
    <span role="status" className={styles.live}>
      {SYMBOL.test(umrn) ? (
        <span className={styles.warning} data-testid="ward-umrn-symbol-warning">
          <StatusGlyph tone="warning" size={9} className={styles.glyph} />
          <span>There is a symbol in this UMRN. Check it. You can still save.</span>
        </span>
      ) : null}
    </span>
  );
}
