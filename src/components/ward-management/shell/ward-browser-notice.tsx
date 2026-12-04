"use client";

import { useSyncExternalStore } from "react";
import { BROWSER_TOO_OLD_NOTICE, currentBrowserBelowFloor } from "./ward-browser-floor";
import styles from "./ward-offline-banner.module.css";

const subscribe = () => () => {};

/** A quiet note under the header on a browser below the supported floor. Nothing on any other. */
export function WardBrowserNotice() {
  const tooOld = useSyncExternalStore(subscribe, currentBrowserBelowFloor, () => false);
  if (!tooOld) return null;
  return (
    <p className={styles.quiet} role="status" data-testid="ward-browser-too-old" data-print-hide>
      {BROWSER_TOO_OLD_NOTICE}
    </p>
  );
}
