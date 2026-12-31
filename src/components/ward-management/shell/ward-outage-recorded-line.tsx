"use client";

import { useState } from "react";
import { X } from "lucide-react";

import { enteredLateOutage } from "@/components/ward-management/ward-entered-late";
import { formatInstantWithDay } from "@/components/ward-management/ward-clock";
import { useOptionalWardFlowSelect, useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import type { WardFlowRole } from "@/components/ward-management/ward-flow-roles";
import { useRouteRole } from "@/components/ward-management/ward-role-gate";
import styles from "./ward-offline-banner.module.css";

/** The desks with no catch-up card of their own. Wards and the coordinator have one; executives enter nothing. */
const DESKS: readonly WardFlowRole[] = ["ed", "bed_manager", "community", "officer"];

/**
 * R2-50-07 (Card 19, Josh, 26 Dec 2026): after a recorded outage every other desk sees its times and
 * is asked to enter what it did on paper, for the 24 hours a late time may still be typed. A prompt
 * only: it guesses nothing and blocks nothing. Closing it lasts until this page reloads; nothing is kept.
 */
export function WardOutageRecordedLine() {
  const role = useRouteRole();
  const now = useWardFlowClock(0);
  const [closedId, setClosedId] = useState<string | null>(null);
  const outage = enteredLateOutage(useOptionalWardFlowSelect("outageWindows")?.outageWindows, now);
  if (outage === null || outage.id === closedId || !(DESKS as readonly string[]).includes(role)) return null;
  return (
    <p
      className={`${styles.quiet} ${styles.recovery} ${styles.packToast}`}
      role="status"
      data-testid="ward-outage-recorded-line"
      data-print-hide
    >
      <span className={styles.packText}>
        <span className={styles.packTitle}>
          BedChart was down {formatInstantWithDay(outage.from, now)} to {formatInstantWithDay(outage.to, now)}.
        </span>{" "}
        <span className={styles.packBody}>Enter anything your desk did on paper.</span>
      </span>
      <button
        type="button"
        className={styles.recoveryClose}
        aria-label="Close the outage note"
        onClick={() => setClosedId(outage.id)}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </p>
  );
}
