"use client";

import { useEffect, useState } from "react";
import styles from "./ward-offline-banner.module.css";

/**
 * A quiet note under the header on a browser below the supported floor. Nothing on any other. The
 * check and its wording load after first paint (a browser that old still runs this much), so the
 * shell every desk loads does not carry them.
 */
export function WardBrowserNotice() {
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    void import("./ward-browser-floor")
      .then((floor) => {
        if (current && floor.currentBrowserBelowFloor()) setNote(floor.BROWSER_TOO_OLD_NOTICE);
      })
      .catch(() => {
        // The note is a courtesy: if it cannot load, the screens carry on without it.
      });
    return () => {
      current = false;
    };
  }, []);
  if (note === null) return null;
  return (
    <p className={styles.quiet} role="status" data-testid="ward-browser-too-old" data-print-hide>
      {note}
    </p>
  );
}
