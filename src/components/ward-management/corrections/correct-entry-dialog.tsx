"use client";

import { useState } from "react";
import { Dialog, ListPicker } from "@/components/wf";
import { useWardFormSave } from "../use-ward-form-save";
import type { useWardRaise } from "../ward-flow-raise";
import { ENTRY_CORRECTION_REASONS, type EntryCorrectionReason } from "../ward-clinical-reasons";
import styles from "../ward-real-time-field.module.css";

export type CorrectionRaised = ReturnType<ReturnType<typeof useWardRaise>>;

/**
 * "CORRECT THIS ENTRY" (clinical sitting 26 Dec 2026, Q11): what is recorded now, a listed reason, the
 * new values, and the promise that the old entry stays on view. One dialog for every correction. It
 * closes only once its own save is accepted, so a refused correction keeps what was typed.
 */
export function CorrectEntryDialog({
  testId,
  saveKey,
  who,
  recordedNow,
  block,
  note,
  children,
  onSave,
  onClose,
}: {
  testId: string;
  saveKey: string;
  who?: string;
  recordedNow: string;
  /** Why the new values cannot be saved yet. */
  block?: string;
  /** One more line, when the correction leaves something for staff to start again. */
  note?: string;
  children: React.ReactNode;
  onSave: (reason: EntryCorrectionReason) => CorrectionRaised;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const save = useWardFormSave(saveKey);
  const reason = ENTRY_CORRECTION_REASONS.find((entry) => entry === chosen);
  const refusal = reason === undefined ? "Choose a reason first" : block;
  return (
    <Dialog
      open
      onClose={onClose}
      title="Correct this entry"
      description={who}
      size="md"
      secondary={[{ label: "Cancel", onAction: onClose }]}
      primary={{
        label: "Save correction",
        loading: save.pending,
        disabledReason: refusal,
        onAction: () => {
          if (reason === undefined || refusal !== undefined) return;
          save.submit(() => onSave(reason), onClose);
        },
      }}
      data-testid={testId}
    >
      <fieldset
        className={styles.form}
        disabled={save.pending}
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
      >
        <dl className={styles.was} style={{ margin: 0 }}>
          <dt>Recorded now</dt>
          <dd>{recordedNow}</dd>
        </dl>
        <ListPicker
          label="Reason"
          placeholder="Choose a reason"
          value={chosen}
          onChange={setChosen}
          options={ENTRY_CORRECTION_REASONS.map((entry) => ({ value: entry, label: entry }))}
          disabled={save.pending}
          required
          testId={`${testId}-reason`}
        />
        {children}
        {note ? <p className={styles.note}>{note}</p> : null}
        <p className={styles.note}>The old entry stays on view, marked Corrected.</p>
        {save.error ? (
          <p className={styles.note} role="alert" data-testid={`${testId}-failure`}>
            {save.error}
          </p>
        ) : null}
      </fieldset>
    </Dialog>
  );
}
