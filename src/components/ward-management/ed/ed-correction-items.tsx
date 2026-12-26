"use client";

import { useState } from "react";
import { CorrectEndTimeButton, CorrectExaminationButton } from "../corrections/correct-buttons";
import { LateStepDialog } from "../corrections/correction-dialogs-lazy";
import { useRecordedDeskRole } from "../use-recorded-desk-role";
import type { LateEntryReason } from "@/components/ward-management/ward-clinical-reasons";
import type { Movement } from "@/components/ward-management/ward-model";

/** Clinical sitting 26 Dec 2026, Q11: the row menu's corrections. */
export function EdCorrectionItems({
  movement,
  who,
  className,
}: {
  movement: Movement;
  who: string;
  className: string;
}) {
  // A correction made at the coordinator's desk is recorded as the coordinator's.
  const role = useRecordedDeskRole("ed");
  return (
    <>
      <CorrectExaminationButton movement={movement} role={role} who={who} className={className} />
      <CorrectEndTimeButton movement={movement} role={role} who={who} className={className} />
    </>
  );
}

type Received = { receivedAt: number; lateReason?: LateEntryReason };

/** R2-14-2 and Q12: marks the form received at the day and time on the paper, not at this moment. */
export function EdReceivedEarlierItem({
  movementId,
  who,
  onSave,
  className,
}: {
  movementId: string;
  who: string;
  onSave: (typed: Received) => void;
  className: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => setOpen(true)}
        data-testid={`ed-form-received-earlier-${movementId}`}
      >
        Form 1A received earlier
      </button>
      {open ? (
        <LateStepDialog
          testId="ed-form-received"
          title="Form 1A received"
          description={who}
          confirmLabel="Mark received"
          timeLabel="Time received"
          required
          onSave={({ happenedAt, lateReason }) => {
            if (happenedAt !== undefined)
              onSave({ receivedAt: happenedAt, ...(lateReason === undefined ? {} : { lateReason }) });
          }}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
