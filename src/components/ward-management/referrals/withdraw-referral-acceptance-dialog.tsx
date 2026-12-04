"use client";

import { useState } from "react";
import { Dialog, Radio } from "@/components/wf";
import { useWardFormSave } from "@/components/ward-management/use-ward-form-save";
import type { WardCommandDispatch } from "@/components/ward-management/ward-shared-client";
import { STEP_BACK_REASONS, stepBackReasonLabels, type StepBackReason } from "@/components/ward-management/ward-model";
import styles from "./withdraw-referral-acceptance.module.css";

const REASON_UNCHOSEN = "Choose why the acceptance is being withdrawn.";

/** D-334: the reason dialog, loaded only when the coordinator opens it (phone script budget). */
export function WithdrawReferralAcceptanceDialog({
  wardName,
  heldBedNumber,
  onWithdraw,
  onClose,
  testId,
}: {
  wardName: string;
  heldBedNumber: number | undefined;
  /** Returns the save's result, so the dialog closes only once it is accepted and shows a refusal. */
  onWithdraw: (reason: StepBackReason) => ReturnType<WardCommandDispatch> | undefined;
  onClose: () => void;
  testId: string;
}) {
  const [reason, setReason] = useState<StepBackReason | undefined>(undefined);
  // 5 Dec 2026 audit: a refused save (a bed journey started meanwhile) is shown, never a silent close.
  const save = useWardFormSave(`${testId}-withdraw`);
  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={`Withdraw ${wardName}'s acceptance?`}
      description={
        heldBedNumber === undefined
          ? `${wardName} is told the patient is not coming. The referral waits for an answer again.`
          : `${wardName} is told the patient is not coming, and bed ${heldBedNumber} held for them is released. The referral waits for an answer again.`
      }
      data-testid={`${testId}-dialog`}
      secondary={[{ label: "Cancel", onAction: onClose, autoFocus: true }]}
      primary={{
        label: "Withdraw acceptance",
        tone: "danger",
        testId: `${testId}-confirm`,
        disabledReason: reason === undefined ? REASON_UNCHOSEN : undefined,
        onAction: () => {
          if (reason === undefined || save.pending) return;
          save.submit(() => onWithdraw(reason), onClose);
        },
      }}
    >
      <fieldset className={styles.options} data-testid={`${testId}-reason`}>
        <legend className={styles.legend}>Why is the acceptance being withdrawn?</legend>
        {STEP_BACK_REASONS.map((option) => (
          <Radio
            key={option}
            className={styles.option}
            name={`${testId}-reason`}
            value={option}
            checked={reason === option}
            onChange={() => setReason(option)}
            label={stepBackReasonLabels[option]}
          />
        ))}
      </fieldset>
      {save.error ? (
        <p className={styles.error} role="alert" data-testid={`${testId}-failure`}>
          {save.error}
        </p>
      ) : null}
    </Dialog>
  );
}
