"use client";

import { useId, useState } from "react";

import { useWardFlowClock } from "@/components/ward-management/ward-flow-provider";
import { formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import { crewArrivalDiffers, crewArrivalWords } from "@/components/ward-management/ward-crew-arrival-time";
import styles from "./arrival-identity-dialog.module.css";

/**
 * R2-7-17: when the crew recorded reaching the ward some minutes ago, the check-in asks which time
 * is right. One choice for every arrival dialog. A time typed for a recorded outage settles it, so
 * pass `settled` and nothing is asked.
 */
export function useArrivalTimeChoice(open: boolean, crewArrivedAt: Instant | undefined, settled: boolean) {
  const now = useWardFlowClock(0);
  const group = useId();
  const [picked, setPicked] = useState<"crew" | "now" | null>(null);
  // A choice never carries to the next person or the next opening.
  const key = `${open}:${crewArrivedAt}`;
  const [lastKey, setLastKey] = useState(key);
  if (key !== lastKey) {
    setLastKey(key);
    setPicked(null);
  }
  const ask = !settled && crewArrivalDiffers(crewArrivedAt, now);
  return {
    arrivalTime: ask && picked !== null ? picked : undefined,
    block: ask && picked === null ? "Choose the arrival time." : undefined,
    field:
      ask && crewArrivedAt !== undefined ? (
        <fieldset className={styles.times}>
          <legend>Which arrival time is right?</legend>
          {(
            [
              ["crew", crewArrivalWords(crewArrivedAt, now)],
              ["now", `Checking in now ${formatInstantWithDay(now, now)}`],
            ] as const
          ).map(([value, words]) => (
            <label key={value}>
              <input
                type="radio"
                name={group}
                value={value}
                checked={picked === value}
                onChange={() => setPicked(value)}
              />
              {words}
            </label>
          ))}
        </fieldset>
      ) : null,
  };
}
