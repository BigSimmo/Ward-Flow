"use client";

import { useState } from "react";
import { DateField, Field, isoDateAsTyped, TimeField } from "@/components/wf";
import { boxesFor, onPerthDate } from "../ward-entered-late-field";
import { CheckTheDate } from "../ward-check-the-date";
import { useWardFlowClock, useWardFlowSelect } from "../ward-flow-provider";
import { useWardRaise } from "../ward-flow-raise";
import type { WardFlowRole } from "../ward-flow-roles";
import { typedClock } from "@/components/ward-management/ward-legal-time-as-typed";
import { currentLegalPosition } from "../ward-legal-form-progression";
import type { Movement } from "../ward-model";
import { CorrectEntryDialog } from "./correct-entry-dialog";
import styles from "../ward-real-time-field.module.css";

/** MR-09 and Q11: corrects the end time typed from the current form, once its Undo has closed. */
export function CorrectEndTimeDialog({
  movement,
  dueAt,
  role,
  who,
  onClose,
}: {
  movement: Movement;
  dueAt: number;
  role: WardFlowRole;
  who?: string;
  onClose: () => void;
}) {
  const now = useWardFlowClock(0);
  const { dayZero } = useWardFlowSelect("dayZero");
  const raise = useWardRaise(role);
  const [opened] = useState({
    dueAt,
    code: currentLegalPosition(movement).form?.code ?? "",
    writtenAt: movement.formedAt ?? null,
  });
  const [typed, setTyped] = useState(() => {
    const boxes = boxesFor(opened.dueAt, dayZero);
    return { ...boxes, dateText: isoDateAsTyped(boxes.date) };
  });
  const at = typed.date === "" || typed.time === "" ? undefined : onPerthDate(typed.date, typed.time, dayZero);
  const testId = "ward-correct-end-time";
  return (
    <CorrectEntryDialog
      testId={testId}
      saveKey={`${movement.id}-correct-end-time`}
      who={who}
      recordedNow={`Form ${opened.code} end time, ${typedClock(opened.dueAt, now, dayZero)}`}
      block={
        at === undefined
          ? "Type the date and time written on the form."
          : at === opened.dueAt
            ? "Change something first"
            : undefined
      }
      onClose={onClose}
      onSave={(reason) =>
        raise("RECORD_LEGAL_FORM_EXPIRY", {
          movementId: movement.id,
          dueAt: at ?? opened.dueAt,
          correction: {
            expectedFormCode: opened.code,
            expectedFormWrittenAt: opened.writtenAt,
            expectedDueAt: opened.dueAt,
            reason,
          },
        })
      }
    >
      <div className={styles.group}>
        <div className={styles.boxes}>
          <Field label="End time on the form">
            <TimeField
              value={typed.time}
              onValueChange={(time) => setTyped((current) => ({ ...current, time }))}
              data-testid={`${testId}-time`}
            />
          </Field>
          <Field label="Date">
            <DateField
              aria-label="End time on the form, date"
              value={typed.date}
              onValueChange={(date) => setTyped((current) => ({ ...current, date }))}
              rawText={typed.dateText}
              onRawTextChange={(dateText) => setTyped((current) => ({ ...current, dateText }))}
              data-testid={`${testId}-date`}
            />
          </Field>
        </div>
        {/* REG-6: a typed end already past asks for a check; saving confirms it. */}
        <CheckTheDate typedEnd={at} now={now} dayZero={dayZero} />
        {at === undefined ? null : (
          <p className={styles.note} role="status">
            Will show as {typedClock(at, now, dayZero)}.
          </p>
        )}
      </div>
    </CorrectEntryDialog>
  );
}
