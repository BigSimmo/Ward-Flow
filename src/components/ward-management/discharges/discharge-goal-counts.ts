import { dayOf, formatInstant, minuteOfDay, workingDayOf, type Instant } from "@/components/ward-management/ward-clock";

/** Midday is the usual release goal; "left by 11:00" is the count the flow guidance asks for. */
const LEFT_BY_MINUTE = 11 * 60;

export type DischargeGoalRecord = { leftAt: Instant | null; expectedDischargeAt: Instant | null };

export type DischargeGoalCounts = {
  /** Discharged since 7:00 am, the working day every "left today" reads (D-338 item 3). */
  leftToday: number;
  /** Of those, who left at or before 11:00. */
  leftByEleven: number;
  /** Recorded discharges that had an expected date, and how many left on or before it. */
  datesConsidered: number;
  datesMet: number;
};

/**
 * C13-2 and C13-4 (D-339 smalls): the "left by 11:00" and "dates met" counts, beside the Recorded
 * list that already holds the discharges. Counts of recorded times only; no target is set here.
 */
export function dischargeGoalCounts(records: readonly DischargeGoalRecord[], now: Instant): DischargeGoalCounts {
  const left = records.filter((r) => r.leftAt !== null && Number.isFinite(r.leftAt) && r.leftAt <= now);
  const today = left.filter((r) => workingDayOf(r.leftAt as Instant) === workingDayOf(now));
  const judged = left.filter((r) => r.expectedDischargeAt !== null && Number.isFinite(r.expectedDischargeAt));
  return {
    leftToday: today.length,
    // Someone who left after midnight is in this working day but did not leave by 11:00 that morning.
    leftByEleven: today.filter(
      ({ leftAt }) =>
        minuteOfDay(leftAt as Instant) <= LEFT_BY_MINUTE && dayOf(leftAt as Instant) === workingDayOf(now),
    ).length,
    datesConsidered: judged.length,
    // An expected date is a day, not an instant: leaving any time that day meets it.
    datesMet: judged.filter((r) => dayOf(r.leftAt as Instant) <= dayOf(r.expectedDischargeAt as Instant)).length,
  };
}

/** `clock` is the reader's face: am/pm on screen, 24-hour on paper (`usePrintClock`, D-254). */
export function dischargeGoalText(
  counts: DischargeGoalCounts,
  clock: (instant: Instant) => string = formatInstant,
): { today: string; dates: string } {
  return {
    today:
      counts.leftToday === 0
        ? "Left today: none yet"
        : `Left by ${clock(LEFT_BY_MINUTE)} today: ${counts.leftByEleven} of ${counts.leftToday}`,
    dates:
      counts.datesConsidered === 0
        ? "Dates met: no discharge with a date yet"
        : `Dates met: ${counts.datesMet} of ${counts.datesConsidered}`,
  };
}
