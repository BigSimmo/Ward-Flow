import type { ReactNode } from "react";
import { Map as MapIcon } from "lucide-react";

import { Icon } from "@/components/wf";
import { formatInstant, formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";

import { currentShiftStart } from "./out-of-area-model";
import styles from "./out-of-area-empty.module.css";

/**
 * Away now with nobody listed. The people with no travel time come first, because they are why the
 * list is empty; "nobody" only ever covers people with a travel time (A16-04, D-193).
 */
export function OutOfAreaEmpty({
  notBanded,
  returnTimes,
  now,
  checkedAt = false,
  countTestId,
  action,
}: {
  notBanded: number;
  /** When each return on record was recorded. */
  returnTimes: readonly Instant[];
  now: Instant;
  checkedAt?: boolean;
  countTestId: string;
  action?: ReactNode;
}) {
  const shiftStart = currentShiftStart(now);
  const returns = returnTimes.filter((at) => at >= shiftStart).length;
  return (
    <>
      <div className={styles.lead}>
        <span className={styles.mark} aria-hidden="true">
          <Icon icon={MapIcon} size={18} />
        </span>
        <div className={styles.text}>
          <h2 className={styles.title} data-testid={notBanded > 0 ? countTestId : undefined}>
            {notBanded > 0
              ? `${notBanded} ${notBanded === 1 ? "person has" : "people have"} no travel time recorded`
              : "Nobody is in a bed far from home"}
          </h2>
          <p data-testid={notBanded > 0 ? undefined : countTestId}>
            {notBanded > 0
              ? "Nobody is shown as far from home. That only covers people with a travel time."
              : "Every record has a travel time."}
          </p>
        </div>
        {action}
      </div>
      <div className={styles.foot}>
        <span>
          {`${returns === 0 ? "No returns" : returns === 1 ? "1 return" : `${returns} returns`} recorded since ${formatInstantWithDay(shiftStart, now)}`}
        </span>
        {checkedAt ? <span>{`Checked at ${formatInstant(now)}`}</span> : null}
      </div>
    </>
  );
}
