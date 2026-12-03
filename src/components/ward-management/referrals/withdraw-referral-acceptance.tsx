"use client";

import { useState } from "react";
import { CircleX } from "lucide-react";
import { Button, Dialog, Radio } from "@/components/wf";
import { STEP_BACK_REASONS, stepBackReasonLabels, type StepBackReason } from "@/components/ward-management/ward-model";
import styles from "./withdraw-referral-acceptance.module.css";

const REASON_UNCHOSEN = "Choose why the acceptance is being withdrawn.";

/**
 * D-334 (Josh, 2 Dec 2026): the coordinator takes back a ward's "yes" on a referral with no bed
 * journey, after the 5-minute Undo has run out. The same act and reason list as the journey's
 * "Withdraw acceptance" (`movement-workspace-cockpit.tsx`), asked in a short dialog because a
 * referral row has no room for the reason.
 */
export function WithdrawReferralAcceptance({
  wardName,
  heldBedNumber,
  onWithdraw,
  testId,
}: {
  wardName: string;
  heldBedNumber: number | undefined;
  onWithdraw: (reason: StepBackReason) => void;
  testId: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<StepBackReason | undefined>(undefined);
  const close = () => {
    setOpen(false);
    setReason(undefined);
  };
  return (
    <>
      {/* Icon only: the decided row's action column holds Pull bed beside it, as the bed-board link does. */}
      <Button
        variant="ghost"
        size="sm"
        iconOnly
        icon={CircleX}
        aria-label={`Withdraw ${wardName}'s acceptance`}
        title="Withdraw acceptance"
        data-testid={testId}
        onClick={() => setOpen(true)}
      />
      <Dialog
        open={open}
        onClose={close}
        size="sm"
        title={`Withdraw ${wardName}'s acceptance?`}
        description={
          heldBedNumber === undefined
            ? `${wardName} is told the patient is not coming. The referral waits for an answer again.`
            : `${wardName} is told the patient is not coming, and bed ${heldBedNumber} held for them is released. The referral waits for an answer again.`
        }
        data-testid={`${testId}-dialog`}
        secondary={[{ label: "Cancel", onAction: close, autoFocus: true }]}
        primary={{
          label: "Withdraw acceptance",
          tone: "danger",
          testId: `${testId}-confirm`,
          disabledReason: reason === undefined ? REASON_UNCHOSEN : undefined,
          onAction: () => {
            if (reason === undefined) return;
            onWithdraw(reason);
            close();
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
      </Dialog>
    </>
  );
}
