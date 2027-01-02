"use client";

import { useState } from "react";
import { Radio, SrOnly } from "@/components/wf";
import { formatInstantWithDay } from "../ward-clock";
import { useRealTimeField } from "../ward-entered-late-field";
import { examinedRefusal, type ExaminerRole } from "../ward-examination-record";
import { useWardFlowClock } from "../ward-flow-provider";
import { useWardRaise } from "../ward-flow-raise";
import type { WardFlowRole } from "../ward-flow-roles";
import { EXAMINATION_OUTCOME_LABEL, examinationOutcomeInSentence } from "../ward-legal-forms";
import { EXAMINATION_OUTCOMES, type ExaminationOutcome, type Movement } from "../ward-model";
import { CorrectEntryDialog } from "./correct-entry-dialog";
import { examinedFrom, WhoExaminedField } from "./examination-fields";
import styles from "../ward-real-time-field.module.css";

/** Q11: corrects a recorded examination outcome once its Undo has closed. */
export function CorrectExaminationDialog({
  movement,
  examination,
  role,
  who,
  onClose,
}: {
  movement: Movement;
  examination: NonNullable<Movement["examination"]>;
  role: WardFlowRole;
  who?: string;
  onClose: () => void;
}) {
  const now = useWardFlowClock(0);
  const raise = useWardRaise(role);
  // What the form opened on, so another desk's change is refused and never overwritten.
  const [opened] = useState(examination);
  const [outcome, setOutcome] = useState<ExaminationOutcome>(opened.outcome);
  const [by, setBy] = useState<ExaminerRole | "">(opened.examined?.by ?? "");
  const testId = "ward-correct-examination";
  const happened = useRealTimeField({
    testId: `${testId}-happened`,
    label: "Real time",
    initial: opened.at,
    required: true,
    asksReason: false,
  });
  const examinedAt = useRealTimeField({
    testId: `${testId}-examined-at`,
    label: "Time of the examination",
    initial: opened.examined?.at,
    asksReason: false,
    help: "Leave blank if it is not known.",
  });
  const same =
    outcome === opened.outcome &&
    happened.at === opened.at &&
    by === (opened.examined?.by ?? "") &&
    examinedAt.at === opened.examined?.at;
  return (
    <CorrectEntryDialog
      testId={testId}
      saveKey={`${movement.id}-correct-examination`}
      who={who}
      recordedNow={`Psychiatric examination, ${examinationOutcomeInSentence(opened.outcome)}, ${formatInstantWithDay(opened.at, now)}`}
      block={
        happened.block ??
        examinedAt.block ??
        (same ? "Change something first" : undefined) ??
        examinedRefusal(examinedFrom(by, examinedAt.at).examined, now, happened.at) ??
        undefined
      }
      note={
        movement.closure || movement.edOutcome
          ? "The bed search stays ended. If a bed is still needed, start a new referral."
          : undefined
      }
      onClose={onClose}
      onSave={(reason) =>
        raise("CORRECT_EXAMINATION", {
          movementId: movement.id,
          expectedAt: opened.at,
          expectedOutcome: opened.outcome,
          outcome,
          at: happened.at ?? opened.at,
          ...examinedFrom(by, examinedAt.at),
          reason,
        })
      }
    >
      <fieldset className={styles.group} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <legend>
          <SrOnly>Examination outcome</SrOnly>
        </legend>
        {EXAMINATION_OUTCOMES.map((option) => (
          <Radio
            key={option}
            name="correct-examination-outcome"
            value={option}
            checked={outcome === option}
            onChange={() => setOutcome(option)}
            label={EXAMINATION_OUTCOME_LABEL[option]}
          />
        ))}
      </fieldset>
      {happened.field}
      <WhoExaminedField value={by} onChange={setBy} testId={`${testId}-by`} />
      {examinedAt.field}
    </CorrectEntryDialog>
  );
}
