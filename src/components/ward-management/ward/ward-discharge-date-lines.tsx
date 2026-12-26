import type { ReactNode } from "react";
import type { Admission } from "@/components/ward-management/ward-admissions";
import { formatDatedMoment, formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import styles from "./ward-discharge-checklist-card.module.css";

/** The expected date with its time, then how far off it is: "Mon 4 Jan, 3:30 pm · in 9 days". */
export function expectedDischargeWords(at: Instant, dayZero: Date | undefined, dayWords: string): string {
  if (!dayZero) return dayWords;
  return `${formatDatedMoment(at, dayZero)} · ${dayWords.charAt(0).toLowerCase()}${dayWords.slice(1)}`;
}

/** F44: how often the date moved, then who set it last, when, and why. */
export function DischargeDateMoves({
  count,
  admission,
  now,
}: {
  /** "Moved 1 time"; null when the Expected line already carries the count. */
  count: string | null;
  admission: Admission;
  now: Instant;
}): ReactNode {
  const setAt = admission.dischargeDateSetAt;
  const setBy = admission.dischargeDateSetBy;
  const reason = admission.dischargeDateTrail?.revisions.at(-1)?.reason;
  return (
    <>
      {count}
      {setAt === null ? null : (
        <span className={styles.dateLine}>
          Set {formatInstantWithDay(setAt, now)}
          {setBy ? ` by ${setBy}` : ""}
        </span>
      )}
      {admission.dischargeDateMoves > 0 ? (
        <span className={styles.dateLine}>{reason ?? "Reason not recorded"}</span>
      ) : null}
    </>
  );
}
