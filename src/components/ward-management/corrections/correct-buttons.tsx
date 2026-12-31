"use client";

import { useState } from "react";
import { Button } from "@/components/wf";
import { useEffectiveWardAccess } from "../shell/ward-access-store";
import { canDispatch } from "../ward-role-permissions";
import { expiryRecorder } from "../ward-expiry-recorder";
import type { WardFlowRole } from "../ward-flow-roles";
import { currentLegalPosition } from "../ward-legal-form-progression";
import type { Movement } from "../ward-model";
import { correctingDeskFor, correctionDeskRefusal } from "../ward-record-corrections";
import { CorrectEndTimeDialog, CorrectExaminationDialog } from "./correction-dialogs-lazy";

type Props = {
  movement: Movement;
  /** The desk this page acts as. */
  role: WardFlowRole;
  who?: string;
  /** The row menu's own button look. Without it, the small "Correct" beside a History line. */
  className?: string;
};

function Opener({
  label,
  menuLabel,
  className,
  onClick,
  testId,
}: {
  label: string;
  menuLabel: string;
  className?: string;
  onClick: () => void;
  testId: string;
}) {
  return className ? (
    <button type="button" className={className} onClick={onClick} data-testid={testId}>
      {menuLabel}
    </button>
  ) : (
    <Button variant="ghost" size="sm" onClick={onClick} data-testid={testId} aria-label={label}>
      Correct
    </Button>
  );
}

/** Q11: shown only to the desk that recorded the outcome, or the coordinator. */
export function CorrectExaminationButton({ movement, role, who, className }: Props) {
  const [open, setOpen] = useState(false);
  const access = useEffectiveWardAccess();
  const { examination } = movement;
  if (
    !examination ||
    !canDispatch(role, "CORRECT_EXAMINATION") ||
    correctionDeskRefusal(correctingDeskFor(role, access), examination.enteredBy) !== null
  )
    return null;
  return (
    <>
      <Opener
        label="Correct the psychiatric examination"
        menuLabel="Correct examination"
        className={className}
        onClick={() => setOpen(true)}
        testId={`ward-correct-examination-open-${movement.id}`}
      />
      {open ? (
        <CorrectExaminationDialog
          movement={movement}
          examination={examination}
          role={role}
          who={who}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

/** MR-09 and Q11: the typed end time of the current form. */
export function CorrectEndTimeButton({ movement, role, who, className }: Props) {
  const [open, setOpen] = useState(false);
  const access = useEffectiveWardAccess();
  const dueAt = currentLegalPosition(movement).typedEndAt;
  // An end time worked out by an older build was never on a paper form, so it is not one to correct.
  const calculated = movement.legalClock !== undefined && dueAt === movement.legalClock.expiresAt;
  if (
    dueAt === undefined ||
    calculated ||
    !movement.legalForm ||
    !canDispatch(role, "RECORD_LEGAL_FORM_EXPIRY") ||
    correctionDeskRefusal(correctingDeskFor(role, access), expiryRecorder(movement.legalFormExpiryHistory, dueAt)) !==
      null
  )
    return null;
  return (
    <>
      <Opener
        label="Correct the form end time"
        menuLabel="Correct end time"
        className={className}
        onClick={() => setOpen(true)}
        testId={`ward-correct-end-time-open-${movement.id}`}
      />
      {open ? (
        <CorrectEndTimeDialog movement={movement} dueAt={dueAt} role={role} who={who} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
