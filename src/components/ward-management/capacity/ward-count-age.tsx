"use client";

import { Button } from "@/components/wf";
import { bedCountAgeWords, formatInstantWithDay, type Instant } from "@/components/ward-management/ward-clock";
import type { Unit } from "@/components/ward-management/ward-model";

import { isConfirmationFresh } from "./capacity-gap-words";
import styles from "./ward-count-age.module.css";

/** BL-32 (D-721): how old one ward's bed count is. An old count offers Ask to a desk that may ask. */
export function WardCountAge({
  unit,
  now,
  onAsk,
  askedAt,
  ageSaid = false,
}: {
  unit: Unit;
  now: Instant;
  onAsk?: (unitId: string) => void;
  askedAt?: Instant;
  /** True where the ward's note line already says how old the count is. */
  ageSaid?: boolean;
}) {
  const old = !isConfirmationFresh(unit, now);
  const age = bedCountAgeWords(Math.max(0, now - unit.allocatable.confirmedAt));
  return (
    <span className={styles.age} data-old={old ? "" : undefined}>
      {old && askedAt !== undefined ? (
        `Asked ${formatInstantWithDay(askedAt, now)}`
      ) : (
        <>
          {ageSaid ? null : <span>{`${age} old`}</span>}
          {old && onAsk ? (
            <Button
              size="sm"
              variant="sec"
              onClick={() => onAsk(unit.id)}
              aria-label={`Ask ${unit.name} to confirm its beds`}
            >
              Ask
            </Button>
          ) : null}
        </>
      )}
    </span>
  );
}
