import type { ReactNode } from "react";

import styles from "./ward-record-row.module.css";

export type WardRecordTone = "danger" | "warning" | "good" | "neutral";

/**
 * ⚠️ **`people`, NEVER a row count.** A patient carries several delays at once and appears under the
 * longest-running one; counting rows double-counts the sickest people on the page. The prop is
 * named for its unit so a caller passing `items.length` has to notice it is doing so.
 *
 * A count of nought throws. A heading over an empty group is the "absence is stated, never blank"
 * rule's failure case: it reads as a category that exists and is fine, when nothing was measured.
 */
export function WardGroupHeading({
  title,
  people,
  note,
  tone = "neutral",
}: {
  title: string;
  people: number;
  note?: string;
  tone?: WardRecordTone;
}) {
  if (people <= 0) {
    throw new Error(
      `WardGroupHeading "${title}" was given a count of nought. An empty group is stated in words ("nobody is waiting on transport today"), never headed — a heading over nothing reads as a category that exists and is fine.`,
    );
  }
  return (
    <div className={styles.groupHeading} data-tone={tone} data-ward-primitive="group-heading">
      <h3 className={styles.groupTitle}>{title}</h3>
      <span className={styles.groupCount}>{people === 1 ? "1 person" : `${people} people`}</span>
      {note ? <span className={styles.groupNote}>{note}</span> : null}
    </div>
  );
}

export function WardRecordList({ children }: { children: ReactNode }) {
  return (
    <ul className={styles.list} data-ward-primitive="record-list">
      {children}
    </ul>
  );
}
