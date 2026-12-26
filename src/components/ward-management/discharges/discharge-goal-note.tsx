import { usePrintClock } from "@/components/ward-management/use-print-clock";
import type { Instant } from "@/components/ward-management/ward-clock";
import { dischargeGoalCounts, dischargeGoalText, type DischargeGoalRecord } from "./discharge-goal-counts";
import pageStyles from "./discharges-third-edition.module.css";

/**
 * C13-2 and C13-4 (D-339 smalls): counts of recorded times only, from the Recorded list's own rows.
 * Shown above the list, and only when there is something recorded to count.
 */
export function DischargeGoalNote({
  recorded,
  now,
  days,
}: {
  recorded: readonly DischargeGoalRecord[];
  now: Instant;
  days: number;
}) {
  const { clock } = usePrintClock();
  if (recorded.length === 0) return null;
  const text = dischargeGoalText(dischargeGoalCounts(recorded, now), clock);
  return (
    <p className={pageStyles.goalNote} data-testid="ward-discharge-goals">
      <span>{text.today}</span>
      <span className={pageStyles.goalDates}>
        {text.dates}
        <span className={pageStyles.goalScope}> last {days} days</span>
      </span>
    </p>
  );
}
