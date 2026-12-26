"use client";

import { useEffect, useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { Button, requestConfirm } from "@/components/wf";
import styles from "./ward-offline-banner.module.css";

/**
 * SD-03 and F5 (audit, 5 Nov 2026): two demonstration tabs that have both acted keep separate days
 * (a tab that owns its day never takes a peer's, `ward-flow-provider.tsx`). That used to happen
 * silently. When this tab owns its day and another open tab saves a different one, this note says so.
 * A reload alone would not help: each tab reloads its own saved copy. REG-173: so the note offers to take
 * the other tab's saved day here (`useOpenTabsDay` hands over how), after saying what is lost.
 */
export const OTHER_TAB_DAY_NOTICE =
  "Another open tab has changed this demonstration day too, so each tab now keeps its own version. Work in one tab only, or use the other tab's day here.";
export const USE_OTHER_TAB_DAY = "Use the other tab's day";

let state: "none" | "shown" | "closed" = "none";
/** MECH-12: stays true once another tab has split the day, even after the note is closed. */
let stale = false;
/** Replaces this tab's day with the other tab's last saved one, then reloads. */
let takeOtherDay: (() => void) | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** Called once this tab owns its day and an open tab saves a different one. Shows once per page. */
export function markOtherTabChangedDay(take?: () => void) {
  takeOtherDay = take;
  const changed = !stale;
  stale = true;
  if (state === "none") state = "shown";
  else if (!changed) return;
  notify();
}

/** MECH-12: true while this tab's copy of the day is known to be behind another open tab's. */
export function useOtherTabDayIsStale(): boolean {
  const isStale = useSyncExternalStore(
    subscribe,
    () => stale,
    () => false,
  );
  // The step this holds up needs the note's button, so a closed note comes back.
  useEffect(() => {
    if (!isStale || state === "shown") return;
    state = "shown";
    notify();
  }, [isStale]);
  return isStale;
}

function askToUseOtherDay() {
  void requestConfirm({
    title: `${USE_OTHER_TAB_DAY}?`,
    message: "This page reloads with the other tab's changes. Changes made only in this tab are lost.",
    confirmLabel: "Use the other day",
    cancelLabel: "Keep this one",
  }).then((confirmed) => {
    if (confirmed) takeOtherDay?.();
  });
}

/** Test-only reset. */
export function resetOtherTabDayForTests() {
  state = "none";
  stale = false;
  takeOtherDay = undefined;
  notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** A quiet note under the header, with a close button, while the two tabs disagree. */
export function WardOtherTabDayNote() {
  const shown = useSyncExternalStore(
    subscribe,
    () => state === "shown",
    () => false,
  );
  if (!shown) return null;
  return (
    <p className={`${styles.quiet} ${styles.recovery}`} role="status" data-testid="ward-other-tab-day" data-print-hide>
      {OTHER_TAB_DAY_NOTICE}
      {takeOtherDay ? (
        <Button size="sm" variant="sec" onClick={askToUseOtherDay}>
          {USE_OTHER_TAB_DAY}
        </Button>
      ) : null}
      <button
        type="button"
        className={styles.recoveryClose}
        aria-label="Close notice"
        onClick={() => {
          state = "closed";
          notify();
        }}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </p>
  );
}
