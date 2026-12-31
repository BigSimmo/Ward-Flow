import { StatusGlyph } from "@/components/wf";
import type { Instant } from "@/components/ward-management/ward-clock";
import { CHECK_THE_DATE, endTimeAlreadyPassed } from "@/components/ward-management/ward-legal-end-time";
import { typedClock } from "@/components/ward-management/ward-legal-time-as-typed";

import styles from "./ward-legal-end-missing.module.css";

/**
 * "Check the date 2:00 pm yesterday has already passed." (clinical sitting 26 Dec 2026, Q10, REG-6.)
 * Shown under an end time typed from a form that is already past, on every desk that types one. A
 * warning only: saving confirms it, because a form may be entered after it ended.
 */
export function CheckTheDate({
  typedEnd,
  now,
  dayZero,
}: {
  typedEnd: Instant | undefined;
  now: Instant;
  dayZero: Date | undefined;
}) {
  if (typedEnd === undefined || !endTimeAlreadyPassed(typedEnd, now)) return null;
  return (
    <p role="status" className={styles.checkDate} data-testid="ward-check-the-date">
      <StatusGlyph tone="warning" size={9} />
      <span>
        <strong>{CHECK_THE_DATE}</strong> {typedClock(typedEnd, now, dayZero)} has already passed.
      </span>
    </p>
  );
}
