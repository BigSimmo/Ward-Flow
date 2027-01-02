"use client";

import { Button } from "@/components/wf";
import { usePrintClock } from "@/components/ward-management/use-print-clock";
import type { Instant } from "@/components/ward-management/ward-clock";
import type { Movement } from "@/components/ward-management/ward-model";
import {
  formProgression,
  formProgressionPhrase,
  legalEndMissing,
  legalFormNowWords,
  NEXT_FORM_TO_RECORD,
} from "./legal-form-progression";
import { FormEndMark, NoEndTimeRecorded } from "@/components/ward-management/ward-legal-end-missing";
import { EarlierFormLines, type SaveEarlierFormEnd } from "@/components/ward-management/ward-earlier-form-lines";
import { useDueSoonThresholds, useOptionalWardFlowSelect } from "@/components/ward-management/ward-flow-provider";
import { typedEndMark } from "./legal-form-time-left";
import styles from "./legal-forms.module.css";

// The list lives at the ward root so the ward desk and the coordinator's alerts read it too.
export { admittedOnAForm } from "@/components/ward-management/ward-legal-admitted";

export const WARD_RECORDS_ADMITTED =
  "The ward records the next form for a person admitted to its bed, under Admitted on a form.";

/**
 * Everyone on a form on the list (D-157): the open-movement table rows, then the same
 * admitted-on-a-form journeys the screen shows, with no duplicates.
 */
export function legalFormsListPopulation<M extends { id: string }>(rows: readonly M[], admitted: readonly M[]): M[] {
  const seen = new Set(rows.map((row) => row.id));
  return [...rows, ...admitted.filter((movement) => !seen.has(movement.id))];
}

/** What the record holds now: the form still to record, or the form recorded since arrival. */
export function admittedFormLine(movement: Movement): string {
  const progression = formProgression(movement);
  if (progression) return `${NEXT_FORM_TO_RECORD} (${formProgressionPhrase(progression)})`;
  // Audit H4 (14 Nov 2026): "Form 3B ended" once a person recorded its end, never "recorded" as live.
  const words = legalFormNowWords(movement);
  return words?.endsWith(" ended") ? words : `${words ?? "Form"} recorded`;
}

export function LegalFormsAdmitted({
  rows,
  now,
  nameOf,
  umrnOf,
  wardNameOf,
  recordUnavailable,
  onRecord,
  onAddEndTime,
  onSaveEarlierEnd,
  dimmed,
}: {
  rows: readonly Movement[];
  now: Instant;
  nameOf: (movement: Movement) => string;
  umrnOf: (movement: Movement) => string;
  wardNameOf: (movement: Movement) => string | null;
  recordUnavailable?: string;
  onRecord: (movementId: string) => void;
  /** Opens the end time sheet, on the ward's own page only: the ward records it once admitted (#219). */
  onAddEndTime?: (movement: Movement) => void;
  /** Q10: records how a form a later one replaced ended. */
  onSaveEarlierEnd?: (movement: Movement, ...ending: Parameters<SaveEarlierFormEnd>) => ReturnType<SaveEarlierFormEnd>;
  /** A highlight is on and this row does not match it: it recedes and is never hidden. */
  dimmed?: (movement: Movement) => boolean;
}) {
  const { clockWithDay } = usePrintClock();
  const thresholds = useDueSoonThresholds();
  const dayZero = useOptionalWardFlowSelect("dayZero")?.dayZero;
  if (rows.length === 0) return null;
  return (
    <section aria-label="Admitted on a form" data-testid="ward-legal-forms-admitted">
      <div className={styles.groupHead}>
        <span>Admitted on a form</span>
        <span className={styles.groupCount}>{rows.length}</span>
        <span className={styles.groupOrder}>the ward records the next form</span>
      </div>
      <ul className={styles.historyList}>
        {rows.map((movement) => (
          <li key={movement.id} className={styles.admittedRow}>
            <span className={styles.cellStack}>
              <span className={styles.name} style={dimmed?.(movement) ? { color: "var(--wf-dim)" } : undefined}>
                {nameOf(movement)}
              </span>
              <span className={`${styles.sub} ${styles.mono}`}>{umrnOf(movement)}</span>
            </span>
            <span className={styles.cellStack}>
              <span>{admittedFormLine(movement)}</span>
              <span className={styles.sub}>
                {wardNameOf(movement) ?? "Receiving ward"}
                {movement.closure ? `, arrived ${clockWithDay(movement.closure.at, now)}` : ""}
              </span>
              {/* D-544: the typed end keeps showing once admitted, until a person records how the form ended. */}
              <FormEndMark end={typedEndMark(movement, now, thresholds, dayZero)} />
              {legalEndMissing(movement) ? <NoEndTimeRecorded /> : null}
              <EarlierFormLines
                movement={movement}
                now={now}
                dayZero={dayZero}
                thresholds={thresholds}
                who={nameOf(movement)}
                onSave={onSaveEarlierEnd ? (form, endedBy) => onSaveEarlierEnd(movement, form, endedBy) : undefined}
                unavailable={recordUnavailable}
              />
              {onAddEndTime && legalEndMissing(movement) ? (
                <button
                  type="button"
                  className={styles.rowLink}
                  onClick={() => onAddEndTime(movement)}
                  aria-label={`Add the end time for ${nameOf(movement)}`}
                >
                  Add the end time
                </button>
              ) : null}
            </span>
            <Button
              variant="sec"
              size="sm"
              disabledReason={recordUnavailable}
              onClick={() => onRecord(movement.id)}
              aria-label={`Record a form for ${nameOf(movement)}`}
            >
              Record a form
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
