import type { Movement } from "@/components/ward-management/ward-model";
import type { Instant } from "@/components/ward-management/ward-clock";
import { WAIT_BANDS, waitBand } from "@/components/ward-management/delays/delays-board-model";
import { minutesInEdToDeparture } from "@/components/ward-management/ward-shared-figures";
import { stageGroupLabel } from "@/components/ward-management/ward-stage-copy";
import { cx, SrOnly } from "@/components/wf";
import type { MovementPeopleList } from "./movement-people-sheet";
import styles from "./stage-wait-counts.module.css";

/**
 * SA-02: how many people at a stage are in each waiting time, on the Stages cards (tablet and laptop)
 * and in the phone's Stages band. It replaced the "Where they wait" grid and keeps its bands and its
 * one rule: a person with no ED arrival recorded goes in no band. They are counted apart (`untimed`),
 * so the bands and `untimed` always add up to the stage's own total. Each count opens its people; on a
 * phone, where four counts side by side are too narrow to tap (40px), the row opens them together.
 */
export type StageWaits = { cells: readonly Movement[][]; untimed: readonly Movement[] };

export function stageWaitCells(movements: readonly Movement[], now: Instant): StageWaits {
  const cells: Movement[][] = WAIT_BANDS.map(() => []);
  const untimed: Movement[] = [];
  for (const movement of movements) {
    const waited = minutesInEdToDeparture(movement, now);
    if (waited === undefined) untimed.push(movement);
    else cells[waitBand(waited)].push(movement);
  }
  return { cells, untimed };
}

export const untimedText = (count: number) => `${count} with no ED arrival time`;

/** What each colour means. Plain steps, never amber or red. */
export function StageWaitKey({ label, onHero }: { label?: string; onHero?: boolean }) {
  return (
    <span className={styles.key} data-hero={onHero ? "" : undefined} role="group" aria-label="Waiting times">
      {label ? <span className={styles.keyLabel}>{label}</span> : null}
      {WAIT_BANDS.map((band, index) => (
        <span key={band} className={styles.keyItem}>
          <i data-band={index} aria-hidden="true" />
          {band}
        </span>
      ))}
    </span>
  );
}

export function StageWaitCounts({
  stageId,
  waits,
  onShowPeople,
  onHero,
  className,
}: {
  stageId: Movement["stage"];
  waits: StageWaits;
  onShowPeople: (list: MovementPeopleList) => void;
  /** On the phone's dark band. */
  onHero?: boolean;
  className?: string;
}) {
  const stage = stageGroupLabel(stageId);
  if (onHero) {
    const everyone = waits.cells.flat();
    const row = (
      <>
        <SrOnly>{`${stage}, by waiting time: `}</SrOnly>
        {waits.cells.map((people, band) => (
          <span key={WAIT_BANDS[band]} className={styles.count} data-empty={people.length === 0 ? "" : undefined}>
            <i data-band={band} aria-hidden="true" />
            <SrOnly>{`${WAIT_BANDS[band].toLowerCase()}, `}</SrOnly>
            {people.length}
          </span>
        ))}
      </>
    );
    // With nobody to list there is nothing to open, so the row is plain figures, not a dead button.
    if (everyone.length === 0)
      return (
        <div className={cx(styles.counts, className)} data-hero="">
          {row}
        </div>
      );
    return (
      <button
        type="button"
        className={cx(styles.counts, className)}
        data-hero=""
        aria-haspopup="dialog"
        onClick={() =>
          onShowPeople({
            title: `${stage}, by waiting time`,
            caption: "Open movements at this stage with an ED arrival time.",
            movements: everyone,
          })
        }
      >
        {row}
      </button>
    );
  }
  return (
    <div className={cx(styles.counts, className)} role="group" aria-label={`${stage}, by waiting time`}>
      {waits.cells.map((people, band) => {
        const words = `${stage}, ${WAIT_BANDS[band].toLowerCase()}`;
        const name = `${words}: ${people.length}`;
        if (people.length === 0)
          return (
            <span key={WAIT_BANDS[band]} className={styles.count} data-band={band} data-empty="" title={name}>
              <i data-band={band} aria-hidden="true" />
              <SrOnly>{`${words}: `}</SrOnly>0
            </span>
          );
        return (
          <button
            key={WAIT_BANDS[band]}
            type="button"
            className={styles.count}
            data-band={band}
            aria-haspopup="dialog"
            aria-label={name}
            title={name}
            onClick={() =>
              onShowPeople({
                title: words,
                caption: `Open movements at this stage that have waited ${WAIT_BANDS[band].toLowerCase()}.`,
                movements: people,
              })
            }
          >
            <i data-band={band} aria-hidden="true" />
            {people.length}
          </button>
        );
      })}
    </div>
  );
}
