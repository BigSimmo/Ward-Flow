"use client";

import { REFERRED_BY_KINDS, REFERRED_BY_LABELS, type Movement } from "@/components/ward-management/ward-model";

import styles from "./referred-by-counts.module.css";

/**
 * Item 116 (Josh, 14 Dec 2026 review): where the people now waiting in an emergency department were
 * referred from, counted without names. Reads only `Movement.referredBy`, which a ward desk's copy
 * never carries, so a ward sees nothing here. Shows nothing until at least one is recorded.
 */
export function referredByCounts(
  movements: readonly Movement[],
): { kind: (typeof REFERRED_BY_KINDS)[number]; count: number }[] {
  const waiting = movements.filter(
    (movement) => movement.referredBy !== undefined && movement.closure === undefined && movement.stage !== "arrived",
  );
  return REFERRED_BY_KINDS.map((kind) => ({
    kind,
    count: waiting.filter((movement) => movement.referredBy === kind).length,
  })).filter((entry) => entry.count > 0);
}

export function ReferredByCountLine({ movements }: { movements: readonly Movement[] }) {
  const counts = referredByCounts(movements);
  if (counts.length === 0) return null;
  return (
    <p className={styles.line} data-testid="ward-referral-referred-by-counts">
      <span className={styles.label}>Referred by, waiting in ED now</span>{" "}
      {counts.map((entry, index) => (
        <span key={entry.kind}>
          {index > 0 ? " · " : null}
          {REFERRED_BY_LABELS[entry.kind]} <b className={styles.count}>{entry.count}</b>
        </span>
      ))}
    </p>
  );
}
