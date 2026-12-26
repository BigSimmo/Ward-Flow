import { dayOf, MINUTES_PER_DAY, type Instant } from "../ward-clock";
import { currentShiftStartInstant, shiftEndInstant } from "../ward-board-time-features";

/**
 * REG-89 (D-702): which shift a decision belongs to, on the one shift pattern (`SHIFT_PATTERN`).
 * Decisions shows this shift's own; one still outstanding from before it began stays listed and says so.
 */
export const FROM_EARLIER_SHIFT = "From the earlier shift";

/** True when a decision fell due, or arrived, before this shift began. False with no time recorded. */
export function fromEarlierShift(at: Instant | undefined, now: Instant): boolean {
  return at !== undefined && Number.isFinite(at) && at < currentShiftStartInstant(now);
}

/**
 * The morning bed numbers, as this shift should read them:
 * - `confirmed`: confirmed today.
 * - `due`, `overdue`: this shift's own job, before and after its time.
 * - `earlier`: today's, missed by a shift that has ended. Still to do, never this shift's overdue job.
 * - `missed`: yesterday's, read by the night shift after midnight. Shown, but no longer confirmable:
 *   confirming now would be filed as the new day's numbers.
 * - `later`: the next shift's job, so not shown.
 */
export type MorningNumbersState = "confirmed" | "due" | "overdue" | "earlier" | "missed" | "later";

export function morningNumbersState(
  confirmedAt: Instant | undefined,
  deadlineMinutes: number,
  now: Instant,
): MorningNumbersState {
  const today = dayOf(now);
  const confirmedDay = confirmedAt === undefined ? undefined : dayOf(confirmedAt);
  if (confirmedDay === today) return "confirmed";
  const dueAt = today * MINUTES_PER_DAY + deadlineMinutes;
  if (now >= dueAt) return fromEarlierShift(dueAt, now) ? "earlier" : "overdue";
  if (dueAt < shiftEndInstant(now)) return "due";
  return confirmedDay === today - 1 ? "later" : "missed";
}

/** True when a decision window's hours fall, even in part, within the shift now running. */
export function windowInShift(startMinute: number, endMinute: number, now: Instant): boolean {
  const shiftStart = currentShiftStartInstant(now);
  const shiftEnd = shiftEndInstant(now);
  // The night shift spans two days, so the window is read on both.
  return [dayOf(shiftStart), dayOf(shiftEnd)].some((day) => {
    const midnight = day * MINUTES_PER_DAY;
    return midnight + startMinute < shiftEnd && midnight + endMinute > shiftStart;
  });
}
