"use client";

import { useState } from "react";

import { Badge, Button, ListPicker, StateLine } from "@/components/wf";
import { clockState, type DueSoonThresholds, type Instant } from "@/components/ward-management/ward-clock";
import {
  openEarlierForms,
  RECORDED_END_TIME_PASSED,
  type OpenEarlierForm,
} from "@/components/ward-management/ward-legal-end-time";
import { typedTimePhrase, type LegalClockFace } from "@/components/ward-management/ward-legal-time-as-typed";
import type { LegalFormEnding, Movement } from "@/components/ward-management/ward-model";
import { useHoldOpenForm } from "@/components/ward-management/use-hold-open-form";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";

import styles from "./ward-legal-end-missing.module.css";

/** How a replaced form ended. A Form 3E is recorded as a new form, never here (D-210, ruling 6). */
export const FORM_ENDING_CHOICES: { value: Exclude<LegalFormEnding, "form_3e">; label: string }[] = [
  { value: "replaced", label: "Replaced by a new form" },
  { value: "ended_as_typed", label: "Ended at the typed time" },
  { value: "revoked", label: "Revoked" },
];

export type SaveEarlierFormEnd = (
  form: OpenEarlierForm,
  endedBy: LegalFormEnding,
) => ReturnType<WardCommandDispatch> | undefined;

/**
 * AN EARLIER FORM KEEPS ITS OWN LINE (clinical sitting 26 Dec 2026, Q10, REG-8): "Earlier Form 1A,
 * ends 3:42 pm", amber or red as any typed end is, until someone records how it ended. Nothing when
 * no replaced form is still open. With `onSave` the line offers the short list that closes it.
 */
export function EarlierFormLines({
  movement,
  now,
  dayZero,
  thresholds,
  face,
  who,
  onSave,
  unavailable,
}: {
  movement: Movement;
  now: Instant;
  dayZero: Date | undefined;
  thresholds: DueSoonThresholds;
  face?: LegalClockFace;
  /** The person's name, for the button's spoken label. */
  who: string;
  onSave?: SaveEarlierFormEnd;
  /** Why this desk may not record it, if it may not. */
  unavailable?: string;
}) {
  const open = openEarlierForms(movement);
  if (open.length === 0) return null;
  return (
    <ul className={styles.earlier} data-testid={`ward-earlier-forms-${movement.id}`}>
      {open.map((form) => {
        const state = clockState(form.dueAt, now, thresholds);
        const tone = state === "breached" || state === "critical" ? "danger" : state === "due" ? "warning" : "neutral";
        return (
          <li key={form.index} className={styles.earlierLine}>
            <Badge tone={tone} variant="plain" size="sm" className={styles.missing}>
              {`${form.formWords} ${typedTimePhrase(form.dueAt, now, dayZero, face)}`}
            </Badge>
            {state === "breached" ? <span>{RECORDED_END_TIME_PASSED}</span> : null}
            {onSave ? (
              <EarlierFormEnd
                form={form}
                who={who}
                movementId={movement.id}
                onSave={onSave}
                unavailable={unavailable}
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function EarlierFormEnd({
  form,
  who,
  movementId,
  onSave,
  unavailable,
}: {
  form: OpenEarlierForm;
  who: string;
  movementId: string;
  onSave: SaveEarlierFormEnd;
  unavailable?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [endedBy, setEndedBy] = useState<string | null>(null);
  const command = useWardFormSave(`legal-earlier:${movementId}:${form.index}`);
  const scope = `earlier-form:${movementId}:${form.index}`;
  useHoldOpenForm(editing, scope);
  if (!editing)
    return (
      <Button
        variant="sec"
        size="sm"
        disabledReason={unavailable}
        onClick={() => setEditing(true)}
        aria-label={`Record how it ended, Form ${form.formCode} for ${who}`}
      >
        Record how it ended
      </Button>
    );
  return (
    <div className={styles.earlierPick} data-held-form={scope}>
      <ListPicker
        label="How it ended"
        placeholder="Choose from the list"
        value={endedBy}
        onChange={setEndedBy}
        options={FORM_ENDING_CHOICES}
        testId={`ward-earlier-form-ended-${form.index}`}
      />
      <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
        Cancel
      </Button>
      <Button
        variant="pri"
        size="sm"
        disabledReason={command.pending ? "Saving" : endedBy === null ? "Choose how it ended" : unavailable}
        onClick={() =>
          command.submit(
            () => onSave(form, endedBy as LegalFormEnding),
            () => setEditing(false),
          )
        }
      >
        Save
      </Button>
      {command.error ? <StateLine kind="error" compact title={command.error} /> : null}
    </div>
  );
}
